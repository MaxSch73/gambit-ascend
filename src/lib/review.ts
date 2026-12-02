// Partieanalyse nach dem Spiel: Bewertung jeder Stellung, bester Zug, Fehlerstufen und Schlüsselmomente.
// Läuft im Bot-Worker (botWorker.ts), rechnet mit derselben Suche wie der Bot.
import type { Action, Color, State } from '../core/chess.ts';
import { findKeyMoments, pickBotMove, type KeyMoment } from './bot.ts';

export type Mark = 'inaccuracy' | 'mistake' | 'blunder';

export interface GameReview {
  /** Bewertung jeder Stellung `states[i]` in Centipawns aus Sicht von Weiß (Matt = ±MATE_CP). */
  evals: number[];
  /** Bester Zug in `states[i]`, null nach Partieende. */
  best: (Action | null)[];
  /** Einstufung der Aktion `states[i] → states[i + 1]`. */
  marks: (Mark | null)[];
  moments: KeyMoment[];
}

export const MATE_CP = 10000;

/** Gewinnchance in [-1, 1] aus Sicht von Weiß (gleiche Kurve wie lichess, Idee übernommen). */
export function winChance(cp: number): number {
  const c = Math.max(-2000, Math.min(2000, cp));
  return 2 / (1 + Math.exp(-0.00368208 * c)) - 1;
}

/** Fehlerstufe nach Verlust an Gewinnchance für den Ziehenden. */
export function classify(before: number, after: number, mover: Color): Mark | null {
  const sign = mover === 'w' ? 1 : -1;
  const loss = sign * (winChance(before) - winChance(after));
  return loss >= 0.3 ? 'blunder' : loss >= 0.2 ? 'mistake' : loss >= 0.1 ? 'inaccuracy' : null;
}

/** Am Brett entschieden: Matt oder Remis. Aufgabe, Zeit, Einigung: Bewertung der Stellung davor bleibt. */
function terminalEval(s: State, prev: number): number {
  const { winner, reason } = s.result!;
  if (reason === 'mate') return winner === 'w' ? MATE_CP : -MATE_CP;
  return ['stalemate', 'material', 'repetition', 'fifty'].includes(reason) ? 0 : prev;
}

/**
 * Bewertet jede Stellung mit fester Zeit pro Halbzug (Standard: insgesamt etwa 12 s).
 * ponytail: Bewertung schwankt etwas mit der Rechenzeit; feste Knotenzahl statt Zeit, falls reproduzierbare Ergebnisse nötig werden.
 */
type ReviewOpts = { msPerPly?: number; maxDepth?: number; maxMoments?: number };

function evalPly(s: State, prev: number, ms: number, maxDepth: number): [number, Action | null] {
  if (s.result) return [terminalEval(s, prev), null];
  const r = pickBotMove(s, 3, { timeBudgetMs: ms, maxDepth, varietyCp: 0, seed: 1 });
  return [r ? Math.max(-MATE_CP, Math.min(MATE_CP, r.score)) : 0, r?.action ?? null];
}

function finish(states: State[], evals: number[], best: (Action | null)[], maxMoments: number): GameReview {
  const marks: (Mark | null)[] = [];
  for (let i = 0; i + 1 < states.length; i++) marks.push(classify(evals[i], evals[i + 1], states[i].turn));
  return { evals, best, marks, moments: findKeyMoments(states, maxMoments, evals) };
}

const msFor = (states: State[], opts?: ReviewOpts) => opts?.msPerPly ?? Math.max(40, Math.min(250, Math.floor(12000 / Math.max(1, states.length))));

export function reviewGame(states: State[], opts?: ReviewOpts): GameReview {
  const ms = msFor(states, opts);
  const evals: number[] = [];
  const best: (Action | null)[] = [];
  for (const s of states) {
    const [e, a] = evalPly(s, evals[evals.length - 1] ?? 0, ms, opts?.maxDepth ?? 12);
    evals.push(e); best.push(a);
  }
  return finish(states, evals, best, opts?.maxMoments ?? 3);
}

/**
 * Wie reviewGame, aber für den Haupt-Thread (kein Worker): nach jedem Halbzug eine Pause, damit die Seite bedienbar bleibt.
 * Liefert null, sobald cancelled() wahr ist.
 */
export async function reviewGameAsync(states: State[], cancelled: () => boolean, opts?: ReviewOpts): Promise<GameReview | null> {
  const ms = Math.min(120, msFor(states, opts)); // ponytail: Häppchen bis 120 ms; feiner nur, wenn das noch ruckelt
  const evals: number[] = [];
  const best: (Action | null)[] = [];
  for (const s of states) {
    await new Promise((r) => setTimeout(r, 0));
    if (cancelled()) return null;
    const [e, a] = evalPly(s, evals[evals.length - 1] ?? 0, ms, opts?.maxDepth ?? 12);
    evals.push(e); best.push(a);
  }
  return cancelled() ? null : finish(states, evals, best, opts?.maxMoments ?? 3);
}
