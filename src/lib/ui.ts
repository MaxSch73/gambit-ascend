// Reine, lesende Helfer für die Oberfläche. Kein DOM, damit sie testbar bleiben.
import {
  EVOS, evolved, fileOf, heroTargets, inCheck, isFrozen, legalActions, newGame, other, play, rankOf,
  type Action, type Color, type Kind, type Loadout, type Piece, type State,
} from '../core/chess.ts';
import { champCopy, hintChampWaitText, hintKingOnlyText, t, type DictKey, type Lang } from './i18n.ts';
import type { GameReview } from './review.ts';
import { MATE_CP } from './winchance.ts';
import type { MenuPage, PuzzleMode, Route } from './route.ts';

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

/** Karten-Sheet „Einsetzen“: eigene Figuren, die die Fähigkeit der Karte jetzt einsetzen können. Eine Figur: direkt wählen, sonst markieren. */
export function deployTargets(s: State, c: Color, slot: AbilKind): { kind: Kind; squares: number[]; direct: boolean } | null {
  const kind = s.loadout[c][slot];
  if (s.result || s.turn !== c || !kind) return null;
  const squares = [...new Set(legalActions(s).flatMap((a) => (a.t === slot && s.board[a.from]?.c === c ? [a.from] : [])))];
  return squares.length ? { kind, squares, direct: squares.length === 1 } : null;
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
    if (p.k === 'b') return heroTargets(s, sq).length ? tr.hintNoTarget : tr.hintSeerNoTarget;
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

/** Beide Seiten haben dieselben Karten (Spiegelpartie): die Karten werden nur einmal gezeigt. */
export function sameLoadout(a: Loadout, b: Loadout): boolean {
  return a.evo === b.evo && a.hero === b.hero && a.champ === b.champ;
}

/** Spielt alle Aktionen ab der Startstellung durch: `[Start, nach Aktion 1, ...]`. */
export function replayStates(w: Loadout, b: Loadout, actions: Action[], n960?: number): State[] {
  let cur = newGame(w, b, n960);
  const out: State[] = [cur];
  for (const a of actions) {
    const next = play(cur, a);
    if (!next) break;
    out.push(next);
    cur = next;
  }
  return out;
}

export interface CardStats { evoMoves: number; heroPly: number | null; champUses: number }

/** Karten-Auswertung einer Partie: wie oft jede Seite ihre Karten genutzt hat. `states[i]` ist die Stellung vor `actions[i]`. */
export function cardStats(states: State[], actions: Action[]): Record<Color, CardStats> {
  const out: Record<Color, CardStats> = {
    w: { evoMoves: 0, heroPly: null, champUses: 0 },
    b: { evoMoves: 0, heroPly: null, champUses: 0 },
  };
  actions.forEach((a, i) => {
    const st = states[i];
    if (!st || a.t === 'resign') return;
    const o = out[st.turn];
    if (a.t === 'hero') o.heroPly ??= st.ply;
    else if (a.t === 'champ') o.champUses++;
    else if (isEvoMove(st, a)) o.evoMoves++;
  });
  return out;
}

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
  return `${turn === 'w' ? tr.black : tr.white}: ${last}${over ? '. ' + tr.gameOver : ''}`;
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

const PAGE_TITLE: Record<MenuPage, DictKey> = {
  localSetup: 'modeLocalTitle', botSetup: 'modeBotTitle', campaign: 'modeCampaignTitle', queue: 'modeRankedTitle',
  leaderboard: 'leaderboardTitle', puzzles: 'modePuzzlesTitle', learn: 'navLearn', settings: 'settingsTitle',
  online: 'modeOnlineTitle', stats: 'statsTitle',
};
const PUZZLE_TITLE: Record<PuzzleMode, DictKey> = {
  all: 'modePuzzlesTitle', tutorial: 'tutorialTitle', daily: 'dailyTitle', rush: 'rushTitle', basics: 'basicsTitle',
};

/** Dokumenttitel der Route, z. B. „Rätsel – Gambit Ascend“; die Startseite heißt nur „Gambit Ascend“. */
export function docTitle(r: Route, lang: Lang): string {
  const tr = t(lang);
  const page =
    r.kind === 'home' ? null
    : r.kind === 'menu' ? tr[r.page === 'puzzles' ? PUZZLE_TITLE[r.mode] : PAGE_TITLE[r.page]]
    : r.kind === 'room' ? `${tr.room} ${r.code}`
    : r.kind === 'watch' ? tr.docWatch
    : r.kind === 'replay' ? tr.docReplay
    : tr.docGame;
  return page ? `${page} – ${tr.title}` : tr.title;
}

/** Rätseltitel „Karte: Motiv“: vor dem Lösen nur der Kartenteil, damit das Motiv nicht verraten wird; der Kartenkurs zeigt alles. */
export function puzzleTitle(title: string, mode: PuzzleMode, solved: boolean): string {
  const i = title.indexOf(':');
  return solved || i < 0 || mode === 'tutorial' || mode === 'basics' ? title : title.slice(0, i);
}

// ---------- Analyse (Auswertung nach der Partie) ----------

/** Stellungsindex zum Halbzug `ply` einer Schlüsselstellung, sonst -1 (Index 0 ist die Ausgangsstellung). */
const stateIdx = (states: readonly State[], ply: number) => states.findIndex((s) => s.ply === ply);

/** Stellungen, zu denen „Wendepunkt“ springt: Schlüsselmomente und markierte Fehler, aufsteigend ohne Doppelte. */
export function turningPlies(rev: Pick<GameReview, 'marks' | 'moments'>, states: readonly State[]): number[] {
  const all = new Set<number>();
  rev.marks.forEach((m, i) => { if (m && i + 1 < states.length) all.add(i + 1); });
  for (const m of rev.moments) {
    const i = stateIdx(states, m.ply);
    if (i >= 1) all.add(i);
  }
  return [...all].sort((a, b) => a - b);
}

/** Nächster (+1) oder voriger (-1) Wendepunkt von `cur` aus, null am Ende der Liste. */
export function stepTurning(points: readonly number[], cur: number, dir: 1 | -1): number | null {
  return (dir === 1 ? points.find((p) => p > cur) : points.filter((p) => p < cur).pop()) ?? null;
}

/** Einmaliger Sprung nach fertiger Bewertung: größter Schlüsselmoment (bei Gleichstand der frühere), außer es wurde schon navigiert. */
export function analysisJump(rev: Pick<GameReview, 'moments'> | null, states: readonly State[], navigated: boolean): number | null {
  if (!rev || navigated) return null;
  let best: { ply: number; swing: number } | null = null;
  for (const m of rev.moments) if (stateIdx(states, m.ply) >= 1 && (!best || m.swing > best.swing)) best = m;
  return best ? stateIdx(states, best.ply) : null;
}

/** Karteneinsatz je Aktion (`states[i]` ist die Stellung vor `actions[i]`): Held, Champion oder Evolutionszug. */
export function cardEvents(states: readonly State[], actions: readonly Action[]): (GameCard | null)[] {
  return actions.map((a, i) => (a.t === 'hero' ? 'hero' : a.t === 'champ' ? 'champ' : states[i] && isEvoMove(states[i], a) ? 'evo' : null));
}
export type GameCard = 'hero' | 'champ' | 'evo';

/** Bewertung als Text mit Seite vorn: „Weiß +0,4“, „Schwarz +1,2“, ausgeglichen „0,0“. */
export function evalLabel(cp: number, lang: Lang): string {
  const tr = t(lang);
  if (cp === 0) return lang === 'de' ? '0,0' : '0.0';
  const side = cp > 0 ? tr.white : tr.black;
  const v = Math.abs(cp) >= MATE_CP - 100 ? tr.anaMate : '+' + (Math.abs(cp) / 100).toFixed(1);
  return `${side} ${lang === 'de' ? v.replace('.', ',') : v}`;
}
