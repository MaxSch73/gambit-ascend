// Reine, lesende Helfer für die Oberfläche. Kein DOM, damit sie testbar bleiben.
import { EVOS, evolved, isFrozen, isShielded, type Color, type Piece, type State } from '../core/chess.ts';

/** Anzahl eigener Züge von c, die ab Halbzug `ply` noch vor Halbzug `until` liegen. */
export function ownTurnsUntil(ply: number, until: number, c: Color): number {
  const parity = c === 'w' ? 0 : 1;
  let n = 0;
  for (let p = ply; p < until; p++) if (p % 2 === parity) n++;
  return n;
}

export interface PieceStatus {
  /** Evolution dieser Figurenart: Ladung und Schwelle. */
  evo?: { need: number; charge: number; full: boolean };
  /** Held-Fähigkeit dieser Figurenart, noch nicht verbraucht. */
  hero?: true;
  /** Champion: bereit (spätestens im nächsten eigenen Zug) oder noch so viele eigene Züge warten. */
  champ?: { ready: boolean; wait: number };
  /** Kaiserin nach ihrem Sprung: noch so viele eigene Züge nur wie ein König. */
  kingOnly?: number;
  shield: boolean;
  frozen: boolean;
}

export function pieceStatus(s: State, p: Piece): PieceStatus {
  const lo = s.loadout[p.c];
  const out: PieceStatus = { shield: isShielded(s, p), frozen: isFrozen(s, p) };
  const e = lo.evo === p.k ? EVOS[p.k] : undefined;
  if (e) out.evo = { need: e.need, charge: Math.min(p.charge, e.need), full: evolved(s, p) };
  if (lo.hero === p.k && !s.heroUsed[p.c]) out.hero = true;
  if (lo.champ === p.k) {
    const wait = ownTurnsUntil(s.ply, s.champReady[p.c], p.c);
    out.champ = { ready: wait === 0, wait };
  }
  if (p.k === 'q' && s.ply < s.queenLimit[p.c]) out.kingOnly = ownTurnsUntil(s.ply, s.queenLimit[p.c], p.c);
  return out;
}

export type MoveIcon = 'hero' | 'champ' | null;
/** Zerlegt einen Eintrag aus `history` für die Anzeige: Symbole aus der Notation werden zu Icons. */
export function parseNotation(h: string): { icon: MoveIcon; text: string; evo: boolean } {
  let icon: MoveIcon = null, text = h;
  if (text.startsWith('★ ')) { icon = 'hero'; text = text.slice(2); }
  else if (text.startsWith('♚ ') || text.startsWith('♛ ')) { icon = 'champ'; text = text.slice(2); }
  const evo = text.includes(' ⚡');
  return { icon, text: text.replace(' ⚡', ''), evo };
}

export type GameEvent = 'move' | 'capture' | 'hero' | 'champ' | 'evo' | 'check' | 'end';
/** Was ist zwischen zwei aufeinanderfolgenden Zuständen passiert? Leer bei Sprüngen (neue Partie, Nachladen). */
export function gameEvents(prev: State, next: State): GameEvent[] {
  if (next.result && !prev.result && next.ply === prev.ply) return ['end']; // Aufgabe
  if (next.ply !== prev.ply + 1 || next.history.length !== prev.history.length + 1) return [];
  const last = next.history[next.history.length - 1];
  const n = parseNotation(last);
  const out: GameEvent[] = [];
  if (n.icon) out.push(n.icon);
  else {
    const count = (s: State) => s.board.filter((p) => p && p.c === next.turn).length;
    out.push(count(next) < count(prev) ? 'capture' : 'move');
  }
  if (n.evo) out.push('evo');
  if (next.result) out.push('end');
  else if (last.endsWith('+')) out.push('check');
  return out;
}
