// Reine, lesende Helfer für die Oberfläche. Kein DOM, damit sie testbar bleiben.
import {
  EVOS, evolved, fileOf, heroTargets, inCheck, isFrozen, legalActions, other, rankOf, sqName,
  type Action, type Color, type Kind, type Piece, type State,
} from '../core/chess.ts';
import { champCopy, pieceWithColor, squareStateText, hintChampWaitText, hintKingOnlyText, t, type DictKey, type Lang } from './i18n.ts';
import type { PuzzleMode } from './route.ts';
import { LETTERS } from './san.ts';

/** Anzahl eigener Züge von c, die ab Halbzug `ply` noch vor Halbzug `until` liegen. */
export function ownTurnsUntil(ply: number, until: number, c: Color): number {
  const parity = c === 'w' ? 0 : 1;
  let n = 0;
  for (let p = ply; p < until; p++) if (p % 2 === parity) n++;
  return n;
}

/** Telegraph: Ist der Champion von `c` genau einen eigenen Zug vor der Freischaltung? */
export function champUnlockingSoon(s: State, c: Color): boolean {
  if (!s.loadout[c].champ) return false;
  return ownTurnsUntil(s.ply, s.champReady[c], c) === 1;
}

export interface PieceStatus {
  /** Evolution dieser Figurenart: Ladung und Schwelle. */
  evo?: { need: number; charge: number; full: boolean; near: boolean };
  /** Held-Fähigkeit dieser Figurenart, noch nicht verbraucht. */
  hero?: true;
  /** Champion: bereit (spätestens im nächsten eigenen Zug) oder noch so viele eigene Züge warten. */
  champ?: { ready: boolean; wait: number };
  /** Kaiserin nach ihrem Sprung: noch so viele eigene Züge nur wie ein König. */
  kingOnly?: number;
  /** Schild: noch so viele gegnerische Züge (0 = keiner). */
  shield: number;
  /** Versteinert: noch so viele eigene Züge (0 = nicht versteinert). */
  frozen: number;
}

const timedLeft = (s: State, list: State['shield'], id: number, c: Color) => {
  const x = list.find((t) => t.id === id && s.ply < t.until);
  return x ? ownTurnsUntil(s.ply, x.until, c) : 0;
};

export function pieceStatus(s: State, p: Piece): PieceStatus {
  const lo = s.loadout[p.c];
  const out: PieceStatus = { shield: timedLeft(s, s.shield, p.id, other(p.c)), frozen: timedLeft(s, s.frozen, p.id, p.c) };
  const e = lo.evo === p.k ? EVOS[p.k] : undefined;
  // near: ein Treffer fehlt noch (bei Schwelle 1 nicht, sonst leuchtet es dauerhaft)
  if (e) out.evo = { need: e.need, charge: Math.min(p.charge, e.need), full: evolved(s, p), near: e.need > 1 && p.charge === e.need - 1 };
  if (lo.hero === p.k && !s.heroUsed[p.c]) out.hero = true;
  if (lo.champ === p.k) {
    const wait = ownTurnsUntil(s.ply, s.champReady[p.c], p.c);
    out.champ = { ready: wait === 0, wait };
  }
  if (p.k === 'q' && s.ply < s.queenLimit[p.c]) out.kingOnly = ownTurnsUntil(s.ply, s.queenLimit[p.c], p.c);
  return out;
}

/** Zahlen an der Figur auf dem Brett. Versteinert zählt nur die Versteinerung: ein Zustand, eine Zahl. */
export function pieceCounters(st: PieceStatus): { champ?: number; shield?: number; frozen?: number; kingOnly?: number } {
  if (st.frozen) return { frozen: st.frozen };
  return {
    ...(st.champ && !st.champ.ready ? { champ: st.champ.wait } : {}),
    ...(st.shield ? { shield: st.shield } : {}),
    ...(st.kingOnly ? { kingOnly: st.kingOnly } : {}),
  };
}

/** Name eines Felds für Screenreader: Figur samt allem, was Sehende an ihr erkennen, zuletzt „Zug möglich“. */
export function squareLabel(s: State, sq: number, lang: Lang, target: boolean): string {
  const p = s.board[sq];
  const parts = [sqName(sq)];
  if (p) {
    const st = pieceStatus(s, p);
    const tx = squareStateText(lang);
    parts.push(pieceWithColor(p.c, p.k, lang));
    if (st.evo) parts.push(st.evo.full ? tx.evolved : tx.charge(st.evo.charge, st.evo.need));
    if (st.hero) parts.push(tx.hero);
    if (st.champ) parts.push(tx.champ(st.champ.wait));
    if (st.shield) parts.push(tx.shield(st.shield));
    if (st.frozen) parts.push(tx.frozen(st.frozen));
    if (st.kingOnly) parts.push(tx.kingOnly(st.kingOnly));
    if (p.k === 'k' && p.c === s.turn && inCheck(s, s.turn)) parts.push(tx.check);
  }
  if (target) parts.push(t(lang).sqTarget);
  return parts.join(', ');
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

/** Art der letzten Aktion aus `s.history` (null vor dem ersten Zug). */
export function lastActionKind(s: State): 'move' | 'hero' | 'champ' | null {
  const last = s.history[s.history.length - 1];
  if (!last) return null;
  return parseNotation(last).icon ?? 'move';
}

/**
 * Karte hinter der letzten Helden- oder Champion-Aktion: Slot und Figurenart aus den Karten dessen, der sie
 * gespielt hat (jeder Spieler hat genau einen Helden und einen Champion). null nach einem normalen Zug.
 */
export function lastAbility(s: State): { slot: 'hero' | 'champ'; kind: Kind } | null {
  const slot = lastActionKind(s);
  if (slot !== 'hero' && slot !== 'champ') return null;
  const kind = s.loadout[other(s.turn)][slot];
  return kind ? { slot, kind } : null;
}

/** Gerade gespielte Helden- oder Champion-Karte des Gegners von `me` (null = zu zweit am Gerät: die Seite am Zug liest mit). */
export function opponentAbility(s: State, me: Color | null): { by: Color; slot: 'hero' | 'champ'; kind: Kind } | null {
  const used = lastAbility(s);
  const by = other(s.turn);
  return used && !s.result && by !== me ? { by, ...used } : null;
}

/** Hat der letzte Zug eine Figur des Gegners von `me` verwandelt (null = zu zweit am Gerät: die Seite am Zug liest mit)?
 *  Nur dieser eine Zug trägt die Marke ⚡, spätere Züge der Figur nicht. */
export function opponentEvolution(s: State, me: Color | null): { by: Color; slot: 'evo'; kind: Kind } | null {
  const by = other(s.turn);
  if (s.result || by === me || !parseNotation(s.history[s.history.length - 1] ?? '').evo) return null;
  return { by, slot: 'evo', kind: s.board[s.last![1]]!.k };
}

/** Kurzsatz einer Karte für die Gegenseite: Die Kurzsätze sprechen den Besitzer an, und
 *  „gegnerisch“ meint darin die Seite, die die Meldung liest. */
export const otherGist = (gist: string, lang: Lang) => (lang === 'de'
  ? gist.replace(/^Dein/, 'Sein').replace('eine eigene Figur', 'eine seiner Figuren').replace('eine gegnerische Figur', 'eine deiner Figuren').replace('gegnerische Züge', 'deiner Züge')
  : gist.replace(/^Your/, 'Their').replace('your own pieces', 'their own pieces').replace('an enemy piece', 'one of your pieces').replace('enemy turns', 'of your turns'));

/** Ist `a` ein Zug, der nur durch die freigeschaltete Evolution der Figur möglich ist? */
export function isEvoMove(s: State, a: Action): boolean {
  if (a.t !== 'move') return false;
  const p = s.board[a.from];
  if (!p || !evolved(s, p)) return false;
  const f1 = fileOf(a.from), r1 = rankOf(a.from), f2 = fileOf(a.to), r2 = rankOf(a.to);
  const df = Math.abs(f2 - f1), dr = Math.abs(r2 - r1);
  if (p.k === 'p') return dr === 0 && df === 1 && !s.board[a.to] && r1 !== (p.c === 'w' ? 6 : 1);
  if (p.k === 'n') return (df === 1 && dr === 3) || (df === 3 && dr === 1);
  if (p.k === 'b') return ((df === 1 && dr === 0) || (df === 0 && dr === 1)) && !s.board[a.to];
  if (p.k === 'r' && (df === 0 || dr === 0)) {
    const sf = Math.sign(f2 - f1), sr = Math.sign(r2 - r1);
    for (let f = f1 + sf, r = r1 + sr; f !== f2 || r !== r2; f += sf, r += sr) {
      if (s.board[r * 8 + f]?.c === p.c) return true;
    }
  }
  return false;
}

export type AbilKind = 'hero' | 'champ';
/** Was Partie und Rätsel aus Stellung und Auswahl auf dem Brett ableiten. */
export interface Selection {
  /** Aktionen der gewählten Figur, getrennt nach Zug, Held und Champion */
  fromSel: Action[]; heroHere: Action[]; champHere: Action[];
  selKind: Kind | undefined;
  /** Zielfelder, auf denen der Zug Ladung bringt (Evolution) */
  evoMoves: Set<number> | undefined;
  /** Vorschau beim Überfahren eines Fähigkeits-Knopfs */
  preview: { kind: AbilKind; squares: number[] } | null;
  /** Text bei der Zielwahl einer Fähigkeit (Schlüssel in i18n) */
  aim: DictKey | null;
}

/** Ableitung der Auswahl. `sel` ist `null`, wenn nichts gewählt ist oder nicht gezogen werden kann (z. B. Rückblick). */
export function selection(s: State, legal: Action[], sel: number | null, abil: AbilKind | null, hoverAbil: AbilKind | null): Selection {
  const fromSel = sel === null ? [] : legal.filter((a) => a.t !== 'resign' && a.from === sel);
  const selKind = sel !== null ? s.board[sel]?.k : undefined;
  const evo = new Set<number>();
  for (const a of fromSel) if (a.t === 'move' && isEvoMove(s, a)) evo.add(a.to);
  const squares = !abil && sel !== null && hoverAbil ? abilityPreview(s, sel, hoverAbil, legal) : [];
  const AIM: Record<string, DictKey> = { 'hero-n': 'aimHeroN', 'hero-b': 'aimHeroB', 'champ-k': 'aimChampK', 'champ-q': 'aimChampQ' };
  return {
    fromSel,
    heroHere: fromSel.filter((a) => a.t === 'hero'),
    champHere: fromSel.filter((a) => a.t === 'champ'),
    selKind,
    evoMoves: evo.size ? evo : undefined,
    preview: squares.length ? { kind: hoverAbil!, squares } : null,
    aim: abil && selKind ? AIM[`${abil}-${selKind}`] ?? 'aimDefault' : null,
  };
}

/** Klick auf einen Fähigkeits-Knopf: ein Held ohne Ziel wirkt sofort, sonst schaltet er die Zielwahl um. */
export function abilityClick(list: Action[], kind: AbilKind, abil: AbilKind | null): { act: Action } | { abil: AbilKind | null } {
  if (list.length === 1 && list[0].t === 'hero' && list[0].target === undefined) return { act: list[0] };
  return { abil: abil === kind ? null : kind };
}

/** Felder, die beim Überfahren des Fähigkeits-Knopfs für `sq` als Vorschau markiert werden. */
export function abilityPreview(s: State, sq: number, kind: 'hero' | 'champ', legal: Action[]): number[] {
  const p = s.board[sq];
  if (!p) return [];
  const acts = legal.filter((a) => a.t === kind && a.from === sq);
  if (!acts.length) return [];
  if (kind === 'hero') {
    if (p.k === 'p') {
      const f = fileOf(sq), r = rankOf(sq), out: number[] = [];
      for (const df of [-1, 0, 1]) {
        const nf = f + df;
        if (nf < 0 || nf > 7) continue;
        const t = r * 8 + nf, q = s.board[t];
        if (q && q.c === p.c && q.k !== 'k') out.push(t);
      }
      return out;
    }
    if (p.k === 'r') return [sq];
    return acts.flatMap((a) => (a.t === 'hero' && a.target !== undefined ? [a.target] : []));
  }
  return acts.flatMap((a) => (a.t === 'champ' ? [a.to] : []));
}

/** Warum der Seher kein Ziel hat: Ein Gegner auf einer Diagonale, der kein Ziel ist, steht hinter einer anderen Figur. */
function seerMiss(s: State, sq: number): DictKey {
  const foes = s.board.filter((q, i) => q && q.c !== s.turn && Math.abs(fileOf(i) - fileOf(sq)) === Math.abs(rankOf(i) - rankOf(sq)));
  if (foes.some((q) => q!.k !== 'k')) return 'hintSeerBlocked';
  return foes.length ? 'hintSeerKing' : 'hintSeerNoTarget';
}

/** Kurzer Hinweis, wenn eine gewählte eigene Figur gerade keine Fähigkeit einsetzen kann. */
export function abilityHint(s: State, sq: number, legal: Action[], lang: Lang = 'de'): string | null {
  if (s.result) return null;
  const p = s.board[sq];
  if (!p || p.c !== s.turn) return null;
  if (legal.some((a) => (a.t === 'hero' || a.t === 'champ') && a.from === sq)) return null;
  const tr = t(lang);
  if (isFrozen(s, p)) return tr.hintFrozen;
  if (p.k === 'q' && s.ply < s.queenLimit[p.c]) {
    const left = ownTurnsUntil(s.ply, s.queenLimit[p.c], p.c);
    if (left > 0) return hintKingOnlyText(left, lang);
  }
  const lo = s.loadout[p.c];
  const checked = inCheck(s, p.c);
  if (lo.hero === p.k) {
    if (s.heroUsed[p.c]) return tr.hintHeroUsed;
    if (checked) return tr.hintInCheck;
    if (p.k === 'b') return heroTargets(s, sq).length ? tr.hintNoTarget : tr[seerMiss(s, sq)];
    if (p.k === 'n') return heroTargets(s, sq).length ? tr.hintNoTarget : tr.hintScoutNoTarget;
    return tr.hintNoTarget;
  }
  if (lo.champ === p.k) {
    const wait = ownTurnsUntil(s.ply, s.champReady[p.c], p.c);
    if (wait > 0) {
      const name = champCopy(p.k as 'k' | 'q', lang).name;
      return hintChampWaitText(name, wait, lang);
    }
    if (p.k === 'q' && checked) return tr.hintInCheck;
    return tr.hintNoTarget;
  }
  return null;
}

const START_COUNT: Record<Exclude<Kind, 'k'>, number> = { q: 1, r: 2, b: 2, n: 2, p: 8 };
const PIECE_VAL: Record<Kind, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const CAPTURE_ORDER: Exclude<Kind, 'k'>[] = ['q', 'r', 'b', 'n', 'p'];

/** Geschlagene gegnerische Figuren pro Spieler (D, T, L, S, B) und materieller Vorsprung. */
export function materialSummary(s: State): { captured: Record<Color, Kind[]>; diff: Record<Color, number> } {
  const onBoard: Record<Color, Record<Kind, number>> = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
  };
  const mat: Record<Color, number> = { w: 0, b: 0 };
  for (const p of s.board) {
    if (!p) continue;
    onBoard[p.c][p.k]++;
    mat[p.c] += PIECE_VAL[p.k];
  }
  const missingOf = (victim: Color): Kind[] => {
    const cur = onBoard[victim];
    let extraPromos = 0;
    for (const k of ['q', 'r', 'b', 'n'] as const) extraPromos += Math.max(0, cur[k] - START_COUNT[k]);
    const list: Kind[] = [];
    for (const k of CAPTURE_ORDER) {
      const miss = k === 'p'
        ? Math.max(0, START_COUNT.p - cur.p - extraPromos)
        : Math.max(0, START_COUNT[k] - cur[k]);
      for (let i = 0; i < miss; i++) list.push(k);
    }
    return list;
  };
  return {
    captured: { w: missingOf('b'), b: missingOf('w') },
    diff: { w: Math.max(0, mat.w - mat.b), b: Math.max(0, mat.b - mat.w) },
  };
}

export { sameLoadout } from './modes.ts';

export type GameEvent = 'move' | 'capture' | 'castle' | 'promote' | 'hero' | 'champ' | 'evo' | 'check' | 'end';
/** Was ist zwischen zwei aufeinanderfolgenden Zuständen passiert? Leer bei Sprüngen (neue Partie, Nachladen). */
export function gameEvents(prev: State, next: State): GameEvent[] {
  if (next.result && !prev.result && next.ply === prev.ply) return ['end']; // Aufgabe
  if (next.ply !== prev.ply + 1 || next.history.length !== prev.history.length + 1) return [];
  const last = next.history[next.history.length - 1];
  const n = parseNotation(last);
  const out: GameEvent[] = [];
  if (n.icon) out.push(n.icon);
  else if (n.text.startsWith('O-O')) out.push('castle');
  else {
    const count = (s: State) => s.board.filter((p) => p && p.c === next.turn).length;
    const cap = count(next) < count(prev);
    const promo = n.text.includes('=');
    if (cap) out.push('capture');
    if (promo) out.push('promote');
    if (!cap && !promo) out.push('move');
  }
  if (n.evo) out.push('evo');
  if (next.result) out.push('end');
  else if (last.endsWith('+')) out.push('check');
  return out;
}

/** Feld unter einem Punkt, relativ zum Brett in [0, 1) je Achse; -1 außerhalb. Gedreht: Schwarz unten. */
export function squareAt(fx: number, fy: number, flipped: boolean): number {
  const c = Math.floor(fx * 8), r = Math.floor(fy * 8);
  if (c < 0 || c > 7 || r < 0 || r > 7) return -1;
  return flipped ? r * 8 + (7 - c) : (7 - r) * 8 + c;
}

/** Zeichenfarben, bewusst weg von Evo-Gold, Held-Blau und Champion-Rot. */
export type DrawColor = 'green' | 'red' | 'blue' | 'violet';
/** Pfeil von `from` nach `to`; `from === to` ist eine Feldmarkierung. Rein lokal, nie im Netz. */
export type Drawing = { from: number; to: number; color: DrawColor };

/** Modifier wie auf lichess: ohne grün, Shift rot, Alt/Strg blau, Shift+Alt/Strg violett. */
export function drawColor(e: { shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean }): DrawColor {
  const alt = e.altKey || e.ctrlKey || e.metaKey;
  return e.shiftKey ? (alt ? 'violet' : 'red') : alt ? 'blue' : 'green';
}

/** Gleiche Zeichnung nochmal: weg. Gleiche Felder, andere Farbe: Farbe wechseln. Sonst dazu. */
export function toggleDrawing(list: Drawing[], d: Drawing): Drawing[] {
  const i = list.findIndex((x) => x.from === d.from && x.to === d.to);
  if (i < 0) return [...list, d];
  if (list[i].color === d.color) return list.filter((_, j) => j !== i);
  return list.map((x, j) => (j === i ? d : x));
}

/** Vorschau während des Rechtsklick-Ziehens: Pfeile live zeigen, Kreise erst beim Loslassen. */
export function previewDrawings(list: Drawing[], active: Drawing | null): Drawing[] {
  if (!active || active.to < 0 || active.from === active.to) return list;
  return toggleDrawing(list, active);
}

/**
 * Wie lange der Bot sichtbar nachdenkt, bevor er zieht (ms). `rnd` in [0, 1) streut.
 * Kurz bei erzwungenen Zügen und in der Eröffnung, länger im Schach und nach Schlag oder Fähigkeit.
 */
export function humanThinkMs(s: State, level: 1 | 2 | 3, rnd: number): number {
  const moves = legalActions(s).filter((a) => a.t !== 'resign').length;
  if (moves <= 1) return Math.round(250 + 200 * rnd);
  let ms = [0, 550, 750, 950][level];
  if (s.ply < 6) ms *= 0.5;
  const last = s.history[s.history.length - 1] ?? '';
  if (inCheck(s, s.turn)) ms *= 1.7;
  else if (/x|★|♚|♛/.test(last)) ms *= 1.35;
  return Math.min(2500, Math.round(ms * (0.7 + 0.6 * rnd)));
}

/** Ansage für Screenreader nach jedem Zug: wer was gezogen hat, am Ende „Partie beendet“. Leer vor dem ersten Zug.
 *  `turn` ist die Seite, die jetzt zieht; gezogen hat also die andere. */
export function moveAnnouncement(sans: readonly string[], turn: Color, over: boolean, lang: Lang): string {
  const tr = t(lang);
  const last = sans[sans.length - 1];
  if (!last) return over ? tr.gameOver : '';
  return `${turn === 'w' ? tr.black : tr.white}: ${speakable(last, lang)}${over ? '. ' + tr.gameOver : ''}`;
}

// Figurine -> Buchstabe der Sprache, aus der Tabelle der Notation
const SPOKEN_PIECE = Object.fromEntries((Object.keys(LETTERS.figurine) as (keyof typeof LETTERS.figurine)[])
  .map((k) => [LETTERS.figurine[k], { de: LETTERS.de[k], en: LETTERS.en[k] }]));

/** Zugtext für Screenreader: ohne Symbole. Das Zeichen vor dem Kartennamen fällt weg, Figurinen werden Buchstaben, ⚡ wird ein Wort. */
export function speakable(text: string, lang: Lang): string {
  return text
    .replace(/^[★♚♛] /, '')
    .replace(/[♞♝♜♛♚]/g, (f) => SPOKEN_PIECE[f][lang])
    .replace(' ⚡', lang === 'de' ? ', entwickelt' : ', evolved');
}

type MoveAction = Extract<Action, { t: 'move' }>;

/** Züge, die `me` vormerken kann, während der Gegner zieht: Figurenzüge der aktuellen Stellung, ohne En passant und ohne Fähigkeiten. */
export function premoveTargets(s: State, me: Color): MoveAction[] {
  return legalActions({ ...s, turn: me, ep: -1 }).filter((a): a is MoveAction => a.t === 'move');
}

/** Vorgemerkten Zug nach der Antwort des Gegners einlösen: der passende legale Zug (Umwandlung ohne Angabe = Dame), sonst null. */
export function resolvePremove(legal: readonly Action[], p: MoveAction): Action | null {
  return legal.find((x) => x.t === 'move' && x.from === p.from && x.to === p.to && (x.promo ?? 'q') === (p.promo ?? 'q')) ?? null;
}

/** Rätseltitel „Karte: Motiv“: vor dem Lösen nur der Kartenteil, damit das Motiv nicht verraten wird; der Kartenkurs zeigt alles. */
export function puzzleTitle(title: string, mode: PuzzleMode, solved: boolean): string {
  const i = title.indexOf(':');
  return solved || i < 0 || mode === 'tutorial' || mode === 'basics' ? title : title.slice(0, i);
}
