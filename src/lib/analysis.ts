// Partieanalyse (GLOSSARY.md): Bot-freie Auswertung und Anzeige-Projektion.
// Kein Import aus bot.ts oder review.ts, damit der Bot-Worker nicht ins Hauptpaket gezogen wird.
import { play, sameAction, type Action, type Color, type State } from '../core/chess.ts';
import { t, type Lang } from './i18n.ts';
import { displaySan, type Notation } from './san.ts';
import { isEvoMove } from './ui.ts';

export const MATE_CP = 10000;
/** Mindestzahl an Halbzügen, ab der die Partieanalyse läuft. */
export const MIN_ANALYSIS_PLIES = 6;

export type Mark = 'inaccuracy' | 'mistake' | 'blunder';
/** Glyphen wie im PGN-Standard (NAG ?!, ?, ??). */
export const MARK_GLYPH: Record<Mark, string> = { inaccuracy: '?!', mistake: '?', blunder: '??' };

export interface KeyMoment {
  ply: number;
  mover: Color;
  swing: number;
  scoreBefore: number;
  scoreAfter: number;
  kind: 'blunder' | 'mistake' | 'brilliant' | 'turning';
}

export interface GameReview {
  /** Bewertung jeder Stellung `states[i]` in Centipawns aus Sicht von Weiß (Matt = ±MATE_CP). */
  evals: number[];
  /** Bester Zug in `states[i]`, null nach Partieende. */
  best: (Action | null)[];
  /** Einstufung der Aktion `states[i] → states[i + 1]`. */
  marks: (Mark | null)[];
  moments: KeyMoment[];
}

export type GameCard = 'hero' | 'champ' | 'evo';
export interface CardStats { evoMoves: number; heroPly: number | null; champUses: number }
export interface ResolvedMoment { idx: number; kind: KeyMoment['kind']; swing: number }
export interface HintArrow { from: number; to: number; color: 'blue' }
export interface PlyInsight { mark: Mark | null; altSan: string | null; hintArrow: HintArrow | null }

/** Gewinnchance in [-1, 1] aus Sicht von Weiß (gleiche Kurve wie lichess, Idee übernommen). */
export function winChance(cp: number): number {
  const c = Math.max(-2000, Math.min(2000, cp));
  return 2 / (1 + Math.exp(-0.00368208 * c)) - 1;
}

/** Bewertung als Text mit Seite vorn: „Weiß +0,4“, „Schwarz +1,2“, ausgeglichen „0,0“. */
export function evalLabel(cp: number, lang: Lang): string {
  const tr = t(lang);
  if (cp === 0) return lang === 'de' ? '0,0' : '0.0';
  const side = cp > 0 ? tr.white : tr.black;
  const v = Math.abs(cp) >= MATE_CP - 100 ? tr.anaMate : '+' + (Math.abs(cp) / 100).toFixed(1);
  return `${side} ${lang === 'de' ? v.replace('.', ',') : v}`;
}

/** Karteneinsatz je Aktion (`states[i]` ist die Stellung vor `actions[i]`): Held, Champion oder Evolutionszug. */
export function cardEvents(states: readonly State[], actions: readonly Action[]): (GameCard | null)[] {
  return actions.map((a, i) => (a.t === 'hero' ? 'hero' : a.t === 'champ' ? 'champ' : states[i] && isEvoMove(states[i], a) ? 'evo' : null));
}

/** Karten-Übersicht einer Partie: wie oft jede Seite ihre Karten genutzt hat. */
export function cardStats(states: readonly State[], actions: readonly Action[]): Record<Color, CardStats> {
  const out: Record<Color, CardStats> = {
    w: { evoMoves: 0, heroPly: null, champUses: 0 },
    b: { evoMoves: 0, heroPly: null, champUses: 0 },
  };
  const events = cardEvents(states, actions);
  events.forEach((ev, i) => {
    const st = states[i];
    if (!st || !ev) return;
    const o = out[st.turn];
    if (ev === 'hero') o.heroPly ??= st.ply;
    else if (ev === 'champ') o.champUses++;
    else o.evoMoves++;
  });
  return out;
}

/** Stellungsindex zum Halbzug `ply` einer Schlüsselstellung, sonst -1 (Index 0 ist die Ausgangsstellung). */
const stateIdx = (states: readonly State[], ply: number) => states.findIndex((s) => s.ply === ply);

/** Schlüsselmomente auf gültige Stellungsindizes (`1..states.length - 1`) abgebildet. */
export function resolvedMoments(rev: Pick<GameReview, 'moments'> | null, states: readonly State[]): ResolvedMoment[] {
  if (!rev) return [];
  const out: ResolvedMoment[] = [];
  for (const m of rev.moments) {
    const idx = stateIdx(states, m.ply);
    if (idx >= 1 && idx < states.length) out.push({ idx, kind: m.kind, swing: m.swing });
  }
  return out;
}

/** Stellungen, zu denen „Wendepunkt“ springt: Schlüsselmomente und markierte Fehler, aufsteigend ohne Doppelte. */
export function turningPlies(rev: Pick<GameReview, 'marks' | 'moments'>, states: readonly State[]): number[] {
  const all = new Set<number>();
  rev.marks.forEach((m, i) => { if (m && i + 1 < states.length) all.add(i + 1); });
  for (const m of resolvedMoments(rev, states)) all.add(m.idx);
  return [...all].sort((a, b) => a - b);
}

/** Nächster (+1) oder voriger (-1) Wendepunkt von `cur` aus, null am Ende der Liste. */
export function stepTurning(points: readonly number[], cur: number, dir: 1 | -1): number | null {
  return (dir === 1 ? points.find((p) => p > cur) : points.filter((p) => p < cur).pop()) ?? null;
}

/** Einmaliger Sprung nach fertiger Bewertung: größter Schlüsselmoment (bei Gleichstand der frühere), außer es wurde schon navigiert. */
export function analysisJump(rev: Pick<GameReview, 'moments'> | null, states: readonly State[], navigated: boolean): number | null {
  if (!rev || navigated) return null;
  let best: ResolvedMoment | null = null;
  for (const m of resolvedMoments(rev, states)) if (!best || m.swing > best.swing) best = m;
  return best ? best.idx : null;
}

/** Zugliste mit NAG-Glyphen (`?!`, `?`, `??`) für markierte Fehler. */
export function markedSans(sans: readonly string[], rev: Pick<GameReview, 'marks'> | null): string[] {
  return rev ? sans.map((x, i) => (rev.marks[i] ? x + MARK_GLYPH[rev.marks[i]!] : x)) : [...sans];
}

/** Einstufung, bessere Alternative in SAN und blauer Hinweis-Pfeil für den gezeigten Halbzug `ply` (1-basiert). */
export function plyInsight(
  rev: Pick<GameReview, 'marks' | 'best'> | null,
  states: readonly State[],
  actions: readonly Action[],
  ply: number,
  style: Notation,
  lang: Lang,
): PlyInsight | null {
  if (!rev || ply < 1 || ply > actions.length) return null;
  const i = ply - 1;
  const mark = rev.marks[i] ?? null;
  const best = rev.best[i];
  if (!mark || !best || best.t === 'resign' || sameAction(best, actions[i])) {
    return { mark, altSan: null, hintArrow: null };
  }
  const after = states[i] ? play(states[i], best) : null;
  const altSan = after ? displaySan(states[i], best, after, style, lang) : null;
  const to = best.t === 'hero' ? (best.target ?? best.from) : best.to;
  return { mark, altSan, hintArrow: { from: best.from, to, color: 'blue' } };
}
