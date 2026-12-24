// Partieanalyse nach dem Spiel: Bewertung jeder Stellung, bester Zug, Fehlerstufen und Schlüsselmomente.
// Läuft im Bot-Worker (botWorker.ts), rechnet mit derselben Suche wie der Bot.
import { legalActions, play, positionKey, type Action, type Color, type State } from '../core/chess.ts';
import { findKeyMoments, pickBotMove } from './bot.ts';
import { MATE_CP, winChance, type GameReview, type Mark } from './analysis.ts';

export { MATE_CP, winChance, type GameReview, type Mark };

/** Ab diesem Verlust an Gewinnchance rechnet die Analyse einen Zug tiefer nach. */
const RECHECK_LOSS = 0.3;
/** „??“ braucht in der tieferen Rechnung mindestens diesen Verlust; knapp darunter ist die Suche des Bots zu ungenau, das bleibt „?“. */
const BLUNDER_LOSS = 0.4;

/** Verlust an Gewinnchance für den Ziehenden. */
const lossOf = (before: number, after: number, mover: Color) => (mover === 'w' ? 1 : -1) * (winChance(before) - winChance(after));

/** Fehlerstufe nach Verlust an Gewinnchance für den Ziehenden. */
export function classify(before: number, after: number, mover: Color): Mark | null {
  const loss = lossOf(before, after, mover);
  return loss >= BLUNDER_LOSS ? 'blunder' : loss >= 0.2 ? 'mistake' : loss >= 0.1 ? 'inaccuracy' : null;
}

/** Am Brett entschieden: Matt oder Remis. Aufgabe, Zeit, Einigung: Bewertung der Stellung davor bleibt. */
function terminalEval(s: State, prev: number): number {
  const { winner, reason } = s.result!;
  if (reason === 'mate') return winner === 'w' ? MATE_CP : -MATE_CP;
  return ['stalemate', 'material', 'repetition', 'fifty'].includes(reason) ? 0 : prev;
}

/**
 * Feste Suchtiefe ohne Zeitgrenze: jedes Gerät kommt zu denselben Bewertungen und Marken.
 * Der Verlust eines Zugs ist bester gegen gespielten Zug aus derselben Suche, nicht der Vergleich zweier Stellungen.
 */
export const REVIEW_DEPTH = 3;
/** Feste Tiefe der Nachrechnung möglicher „??“: die flache Suche allein setzt zu viele davon. */
const DEEP_DEPTH = 5;

type ReviewOpts = { depth?: number; maxMoments?: number };

/** Bewertung der Stellung, bester Zug und Bewertung des gespielten Zugs (beide aus Sicht von Weiß). */
type Ply = [number, Action | null, number | null];

/** Die Aktion, die aus `s` zu `next` geführt hat; null, wenn kein Zug (Aufgabe, Zeit, Einigung). */
function playedAction(s: State, next: State | undefined): Action | null {
  if (!next) return null;
  const key = positionKey(next, false);
  const san = next.history[next.history.length - 1];
  return legalActions(s).find((a) => {
    const n = play(s, a)!;
    return n.history[n.history.length - 1] === san && positionKey(n, false) === key;
  }) ?? null;
}

function search(s: State, next: State | undefined, depth: number): Ply {
  const r = pickBotMove(s, 3, { timeBudgetMs: Infinity, maxDepth: depth, varietyCp: 0, played: playedAction(s, next) });
  const clamp = (v: number) => Math.max(-MATE_CP, Math.min(MATE_CP, v));
  if (!r) return [0, null, null];
  return [clamp(r.score), r.action, r.playedScore === undefined ? null : clamp(r.playedScore)];
}

function evalPly(s: State, next: State | undefined, prev: number, depth: number): Ply {
  if (s.result) return [terminalEval(s, prev), null, null];
  const ply = search(s, next, depth);
  const [best, , played] = ply;
  return lossOf(best, played ?? best, s.turn) >= RECHECK_LOSS ? search(s, next, Math.max(depth, DEEP_DEPTH)) : ply;
}

function finish(states: State[], plies: Ply[], maxMoments: number): GameReview {
  const evals = plies.map((p) => p[0]);
  const after = plies.map((p) => p[2] ?? p[0]);
  const marks: (Mark | null)[] = [];
  for (let i = 0; i + 1 < states.length; i++) marks.push(classify(evals[i], after[i], states[i].turn));
  return { evals, best: plies.map((p) => p[1]), marks, moments: findKeyMoments(states, maxMoments, evals, { after, marks }) };
}

export function reviewGame(states: State[], opts?: ReviewOpts): GameReview {
  const plies: Ply[] = [];
  for (let i = 0; i < states.length; i++) {
    plies.push(evalPly(states[i], states[i + 1], plies[i - 1]?.[0] ?? 0, opts?.depth ?? REVIEW_DEPTH));
  }
  return finish(states, plies, opts?.maxMoments ?? 3);
}

/**
 * Wie reviewGame, aber für den Haupt-Thread (kein Worker): nach jedem Halbzug eine Pause, damit die Seite bedienbar bleibt.
 * Liefert null, sobald cancelled() wahr ist.
 */
export async function reviewGameAsync(states: State[], cancelled: () => boolean, opts?: ReviewOpts): Promise<GameReview | null> {
  const plies: Ply[] = [];
  for (let i = 0; i < states.length; i++) {
    await new Promise((r) => setTimeout(r, 0));
    if (cancelled()) return null;
    plies.push(evalPly(states[i], states[i + 1], plies[i - 1]?.[0] ?? 0, opts?.depth ?? REVIEW_DEPTH));
  }
  return cancelled() ? null : finish(states, plies, opts?.maxMoments ?? 3);
}
