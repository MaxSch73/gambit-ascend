// Spiellogik von Gambit Ascend: normales Schach plus Evolutionen, Helden und Champions.
// Rein und deterministisch (kein DOM, kein Zufall), damit beide Spieler online dasselbe rechnen.
// Felder: sq = rank * 8 + file, a1 = 0, h8 = 63.

export type Color = 'w' | 'b';
export type Kind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export interface Piece { id: number; c: Color; k: Kind; charge: number; visited?: number[] }
export interface Loadout { evo: Kind | null; hero: Kind | null; champ: 'k' | 'q' | null }
export type Action =
  | { t: 'move'; from: number; to: number; promo?: Kind }
  | { t: 'hero'; from: number; target?: number }
  | { t: 'champ'; from: number; to: number }
  | { t: 'resign'; c: Color };
export interface Timed { id: number; until: number }
/** Ergebnisgründe als Codes; die Texte stehen nur in i18n.ts (`formatResultReason`). */
export type ResultReason =
  | 'mate' | 'stalemate' | 'material' | 'repetition' | 'fifty' | 'resign'
  | 'timeout' | 'timeout-material' | 'agreement' | 'disconnect';
export const RESULT_REASONS: readonly ResultReason[] = [
  'mate', 'stalemate', 'material', 'repetition', 'fifty', 'resign', 'timeout', 'timeout-material', 'agreement', 'disconnect',
];
export interface GameResult { winner: Color | null; reason: ResultReason }
export interface State {
  board: (Piece | null)[];
  turn: Color;
  ply: number;
  castle: Record<Color, { k: boolean; q: boolean }>;
  ep: number;
  loadout: Record<Color, Loadout>;
  heroUsed: Record<Color, boolean>;
  champReady: Record<Color, number>;
  queenLimit: Record<Color, number>;
  shield: Timed[];
  frozen: Timed[];
  nextId: number;
  history: string[];
  /** Felder der letzten Aktion, zum Hervorheben. */
  last: number[];
  /** Halbzüge seit letztem Bauernzug, Schlagzug oder Heldeneinsatz (50-Züge-Regel). */
  halfmove: number;
  /** Häufigkeit jeder normalisierten Stellung (dreifache Wiederholung). */
  posCounts: Record<string, number>;
  result: null | GameResult;
  /** Chess960: Nummer der Startstellung (0–959, ohne 518 = normale Aufstellung) und Linien von König und Türmen. */
  c960?: C960;
}
/** Linien (0–7) für Rochade nach 960-Regeln: Turm am kurzen (k) und langen (q) Flügel, König. */
export interface C960 { n: number; k: number; q: number; king: number }

export interface PositionSpec {
  pieces: { sq: number; c: Color; k: Kind; charge?: number; visited?: number[]; id?: number }[];
  turn?: Color;
  ply?: number;
  loadout?: Partial<Record<Color, Loadout>>;
  castle?: State['castle'];
  ep?: number;
  heroUsed?: Record<Color, boolean>;
  champReady?: Record<Color, number>;
  queenLimit?: Record<Color, number>;
  shield?: Timed[];
  frozen?: Timed[];
}

// ---------- Karten ----------

/** Kurzsatz einer Karte (was sie bringt), zweisprachig; die volle Regel steht in `text`. */
export type Gist = { de: string; en: string };

// Kartenwerte, die Logik und Kurzsatz teilen (Züge sind gegnerische Züge, je 2 Halbzüge).
/** Wilder Sprung: Kamel-Sprung, lange und kurze Seite in Feldern. */
export const CAMEL_LEAP = [3, 1] as const;
/** Seher: so viele gegnerische Züge bleibt die Figur versteinert und unschlagbar. */
export const PETRIFY_TURNS = 3;
/** Bollwerk: so viele gegnerische Züge ist der Turm unschlagbar. */
export const BULWARK_TURNS = 2;
/** Monarch: so viele Felder weit gleitet der König. */
export const MONARCH_RANGE = 2;

/** Evolution: passiv. Jede Figur dieser Art lädt sich durch Ladung auf (neues Feld in gegnerischer Hälfte, Schlagen oder Schach — max. +1 pro Zug). */
export const EVOS: Partial<Record<Kind, { name: string; need: number; gist: Gist; text: string }>> = {
  p: { name: 'Veteran', need: 1, gist: { de: 'Dein Bauer darf ein Feld seitwärts ziehen.', en: 'Your pawn may step one square sideways.' }, text: 'Darf einmal pro Ladung 1 Feld seitwärts auf ein leeres Feld ziehen (nicht auf der 7. Reihe).' },
  n: { name: 'Wilder Sprung', need: 4, gist: { de: `Dein Springer springt zusätzlich besonders weit (${CAMEL_LEAP.join('+')} Felder).`, en: `Your knight also makes a long ${CAMEL_LEAP.join('+')} leap.` }, text: 'Springt zusätzlich 3+1 Felder weit (Kamel-Sprung).' },
  b: { name: 'Farbwechsler', need: 2, gist: { de: 'Dein Läufer darf auch ein Feld gerade ziehen und so die Farbe wechseln.', en: 'Your bishop may also step one square straight and switch colors.' }, text: 'Darf zusätzlich 1 Feld gerade auf ein leeres Feld ziehen und so die Feldfarbe wechseln.' },
  r: { name: 'Rammbock', need: 3, gist: { de: 'Dein Turm darf über eine eigene Figur hinwegziehen.', en: 'Your rook may leap over one of your own pieces.' }, text: 'Darf beim Ziehen über genau eine eigene Figur hinweg.' },
};
/** Held: aktive Fähigkeit statt eines Zugs, einmal pro Partie, nutzbar von jeder Figur dieser Art. */
export const HEROES: Partial<Record<Kind, { name: string; gist: Gist; text: string }>> = {
  p: { name: 'Schildträger', gist: { de: 'Dein Bauer und seine Nachbarn sind kurz unschlagbar.', en: 'Your pawn and its neighbors briefly cannot be captured.' }, text: 'Er selbst kann in den nächsten 2 gegnerischen Zügen nicht geschlagen werden, die eigenen Figuren direkt links und rechts nur im nächsten.' },
  n: { name: 'Kundschafter', gist: { de: 'Dein Springer tauscht den Platz mit einer eigenen Figur.', en: 'Your knight swaps places with one of your pieces.' }, text: 'Tauscht den Platz mit einem eigenen Turm, Läufer oder Springer in Springer-Reichweite (auch versteinert, ohne Schach).' },
  b: { name: 'Seher', gist: { de: `Dein Läufer versteinert eine gegnerische Figur für ${PETRIFY_TURNS} Züge.`, en: `Your bishop petrifies an enemy piece for ${PETRIFY_TURNS} turns.` }, text: 'Versteinert die erste gegnerische Figur (nicht König) auf einer Diagonale für 3 Züge: Sie zieht nicht, greift nicht an und ist unschlagbar.' },
  r: { name: 'Bollwerk', gist: { de: `Dein Turm ist ${BULWARK_TURNS} gegnerische Züge lang unschlagbar.`, en: `Your rook cannot be captured for ${BULWARK_TURNS} enemy turns.` }, text: 'Unschlagbar für die nächsten 2 gegnerischen Züge.' },
};
/** Champion: König oder Dame, Fähigkeit mit Abklingzeit, dafür ein Nachteil. */
export const CHAMPS: Record<'k' | 'q', { name: string; cooldown: number; gist: Gist; text: string; cost: string }> = {
  k: { name: 'Monarch', cooldown: 10, gist: { de: `Dein König gleitet bis zu ${MONARCH_RANGE} Felder weit, auch aus dem Schach.`, en: `Your king slides up to ${MONARCH_RANGE} squares, even out of check.` }, text: 'Gleitet bis zu 2 Felder gerade oder diagonal auf ein freies, sicheres Feld (ohne zu springen), auch aus dem Schach.', cost: 'Gleitet er vor der Rochade, ist sie verloren.' },
  q: { name: 'Kaiserin', cooldown: 14, gist: { de: 'Deine Dame springt einmal wie ein Springer.', en: 'Your queen leaps like a knight once.' }, text: 'Springt in diesem Zug wie ein Springer (auch schlagend, ohne Schach).', cost: 'Danach zieht sie 2 eigene Züge lang nur wie ein König.' },
};
/** Ab diesem Halbzug sind Champions erstmals bereit (beide Seiten haben dann 8 Züge gemacht). */
export const CHAMP_FIRST_PLY = 16;

export const NAMES: Record<Kind, string> = { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' };
const LETTER: Record<Kind, string> = { p: '', n: 'S', b: 'L', r: 'T', q: 'D', k: 'K' };

// ---------- Hilfen ----------

function copyTimed(list: Timed[]): Timed[] {
  const len = list.length;
  const out: Timed[] = Array(len);
  for (let i = 0; i < len; i++) {
    const x = list[i];
    out[i] = { id: x.id, until: x.until };
  }
  return out;
}

function copyNums(xs: number[]): number[] {
  const len = xs.length;
  const out: number[] = Array(len);
  for (let i = 0; i < len; i++) out[i] = xs[i];
  return out;
}

/**
 * Schnelle, reine Strukturkopie eines Spielzustands (Proxy-sicher für Svelte 5).
 * Das 64er-Brett wird flach kopiert; Figurenobjekte werden erst bei Mutation geklont.
 * Mit `light = true` (für Legaliätsprüfungen) werden `history`, `last` und `posCounts` nicht kopiert.
 */
export function cloneState(s: State, light = false): State {
  const board: (Piece | null)[] = Array(64);
  for (let i = 0; i < 64; i++) board[i] = s.board[i];

  const castle = {
    w: { k: s.castle.w.k, q: s.castle.w.q },
    b: { k: s.castle.b.k, q: s.castle.b.q },
  };
  const heroUsed = { w: s.heroUsed.w, b: s.heroUsed.b };
  const champReady = { w: s.champReady.w, b: s.champReady.b };
  const queenLimit = { w: s.queenLimit.w, b: s.queenLimit.b };
  const shield = copyTimed(s.shield);
  const frozen = copyTimed(s.frozen);

  if (light) {
    return {
      board,
      turn: s.turn,
      ply: s.ply,
      castle,
      ep: s.ep,
      loadout: s.loadout,
      heroUsed,
      champReady,
      queenLimit,
      shield,
      frozen,
      nextId: s.nextId,
      history: s.history,
      last: s.last,
      halfmove: s.halfmove ?? 0,
      posCounts: s.posCounts,
      result: s.result,
      ...(s.c960 ? { c960: s.c960 } : {}),
    };
  }

  const loadout = {
    w: { evo: s.loadout.w.evo, hero: s.loadout.w.hero, champ: s.loadout.w.champ },
    b: { evo: s.loadout.b.evo, hero: s.loadout.b.hero, champ: s.loadout.b.champ },
  };
  const hLen = s.history.length;
  const history: string[] = Array(hLen);
  for (let i = 0; i < hLen; i++) history[i] = s.history[i];
  const lLen = s.last.length;
  const last: number[] = Array(lLen);
  for (let i = 0; i < lLen; i++) last[i] = s.last[i];
  const posCounts: Record<string, number> = {};
  if (s.posCounts) {
    for (const k of Object.keys(s.posCounts)) posCounts[k] = s.posCounts[k];
  }
  const result = s.result ? { winner: s.result.winner, reason: s.result.reason } : null;

  return {
    board,
    turn: s.turn,
    ply: s.ply,
    castle,
    ep: s.ep,
    loadout,
    heroUsed,
    champReady,
    queenLimit,
    shield,
    frozen,
    nextId: s.nextId,
    history,
    last,
    halfmove: s.halfmove ?? 0,
    posCounts,
    result,
    ...(s.c960 ? { c960: s.c960 } : {}),
  };
}

export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
export const fileOf = (sq: number) => sq & 7;
export const rankOf = (sq: number) => sq >> 3;
export const sqName = (sq: number) => 'abcdefgh'[fileOf(sq)] + (rankOf(sq) + 1);
const at = (f: number, r: number) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1);
const active = (list: Timed[], id: number, ply: number) => {
  for (let i = 0; i < list.length; i++) {
    const x = list[i];
    if (x.id === id && ply < x.until) return true;
  }
  return false;
};

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const [CAMEL_LONG, CAMEL_SHORT] = CAMEL_LEAP;
const CAMEL = [[CAMEL_SHORT, CAMEL_LONG], [CAMEL_LONG, CAMEL_SHORT], [CAMEL_LONG, -CAMEL_SHORT], [CAMEL_SHORT, -CAMEL_LONG], [-CAMEL_SHORT, -CAMEL_LONG], [-CAMEL_LONG, -CAMEL_SHORT], [-CAMEL_LONG, CAMEL_SHORT], [-CAMEL_SHORT, CAMEL_LONG]];
const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ALL8 = [...ORTHO, ...DIAG];

export function sanitizeLoadout(x: any): Loadout {
  const ok = (v: any, allowed: string) => (typeof v === 'string' && v.length === 1 && allowed.includes(v) ? v : null);
  return { evo: ok(x?.evo, 'pnbr') as Kind | null, hero: ok(x?.hero, 'pnbr') as Kind | null, champ: ok(x?.champ, 'kq') as 'k' | 'q' | null };
}

/** Grundreihe der Chess960-Stellung `n` (0–959, Nummerierung nach Scharnagl; 518 = RNBQKBNR). */
export function backRank960(n: number): Kind[] {
  const r: (Kind | null)[] = Array(8).fill(null);
  r[(n % 4) * 2 + 1] = 'b';
  r[(Math.floor(n / 4) % 4) * 2] = 'b';
  const n2 = Math.floor(n / 16);
  const free = () => r.flatMap((x, i) => (x ? [] : [i]));
  r[free()[n2 % 6]] = 'q';
  const rest = ['NNRKR', 'NRNKR', 'NRKNR', 'NRKRN', 'RNNKR', 'RNKNR', 'RNKRN', 'RKNNR', 'RKNRN', 'RKRNN'][Math.floor(n2 / 6)];
  free().forEach((i, j) => { r[i] = rest[j].toLowerCase() as Kind; });
  return r as Kind[];
}

/** Gültige Chess960-Nummer oder undefined (518 ist die normale Aufstellung und zählt nicht als 960). */
export const pos960 = (x: unknown): number | undefined =>
  Number.isInteger(x) && (x as number) >= 0 && (x as number) < 960 && x !== 518 ? (x as number) : undefined;

export function newGame(white: Loadout, black: Loadout, n960?: number): State {
  const board: (Piece | null)[] = Array(64).fill(null);
  const n = pos960(n960);
  const back: Kind[] = n === undefined ? ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'] : backRank960(n);
  let id = 1;
  for (let f = 0; f < 8; f++) {
    board[f] = { id: id++, c: 'w', k: back[f], charge: 0 };
    board[8 + f] = { id: id++, c: 'w', k: 'p', charge: 0 };
    board[48 + f] = { id: id++, c: 'b', k: 'p', charge: 0 };
    board[56 + f] = { id: id++, c: 'b', k: back[f], charge: 0 };
  }
  const w = sanitizeLoadout(white), b = sanitizeLoadout(black);
  const s: State = {
    board, turn: 'w', ply: 0, ep: -1,
    castle: { w: { k: true, q: true }, b: { k: true, q: true } },
    loadout: { w, b }, heroUsed: { w: false, b: false },
    champReady: { w: CHAMP_FIRST_PLY, b: CHAMP_FIRST_PLY }, queenLimit: { w: 0, b: 0 },
    shield: [], frozen: [], nextId: id, history: [], last: [], halfmove: 0, posCounts: {}, result: null,
  };
  if (n !== undefined) s.c960 = { n, king: back.indexOf('k'), q: back.indexOf('r'), k: back.lastIndexOf('r') };
  s.posCounts[positionKey(s, false)] = 1;
  return s;
}

/**
 * Rochade-Aufteilung eines Königszugs (null = keine Rochade). Normal: König zwei Felder von e1/e8.
 * Chess960: König zieht auf das Feld des eigenen Turms; Ziel ist wie im normalen Schach g/c, der Turm auf f/d.
 */
export function castleOf(s: State, a: Action): { kTo: number; rFrom: number; rTo: number } | null {
  if (a.t !== 'move') return null;
  const p = s.board[a.from];
  if (!p || p.k !== 'k') return null;
  const home = p.c === 'w' ? 0 : 56;
  if (s.c960) {
    const t = s.board[a.to];
    if (!t || t.c !== p.c || t.k !== 'r') return null;
    const kSide = a.to > a.from;
    return { kTo: home + (kSide ? 6 : 2), rFrom: a.to, rTo: home + (kSide ? 5 : 3) };
  }
  if (a.from !== home + 4 || Math.abs(a.to - a.from) !== 2) return null;
  return a.to > a.from ? { kTo: a.to, rFrom: home + 7, rTo: home + 5 } : { kTo: a.to, rFrom: home, rTo: home + 3 };
}

/** Reine Stellungsfabrik für Puzzles und Tests. */
export function createPosition(opts: PositionSpec): State {
  const board: (Piece | null)[] = Array(64).fill(null);
  const w = sanitizeLoadout(opts.loadout?.w);
  const b = sanitizeLoadout(opts.loadout?.b);
  let nextId = 1;
  for (const spec of opts.pieces) {
    if (spec.sq < 0 || spec.sq >= 64) continue;
    const id = spec.id ?? nextId;
    if (id >= nextId) nextId = id + 1;
    const piece: Piece = { id, c: spec.c, k: spec.k, charge: spec.charge ?? 0 };
    if (spec.visited && spec.visited.length) piece.visited = copyNums(spec.visited).sort((x, y) => x - y);
    board[spec.sq] = piece;
  }
  const turn: Color = opts.turn ?? 'w';
  const ply = opts.ply ?? (turn === 'b' ? 1 : 0);
  const castle = opts.castle
    ? { w: { k: opts.castle.w.k, q: opts.castle.w.q }, b: { k: opts.castle.b.k, q: opts.castle.b.q } }
    : { w: { k: false, q: false }, b: { k: false, q: false } };
  const ep = opts.ep ?? -1;
  const heroUsed = opts.heroUsed ? { w: opts.heroUsed.w, b: opts.heroUsed.b } : { w: false, b: false };
  const champReady = opts.champReady
    ? { w: opts.champReady.w, b: opts.champReady.b }
    : { w: CHAMP_FIRST_PLY, b: CHAMP_FIRST_PLY };
  const queenLimit = opts.queenLimit ? { w: opts.queenLimit.w, b: opts.queenLimit.b } : { w: 0, b: 0 };
  const shield = opts.shield ? copyTimed(opts.shield) : [];
  const frozen = opts.frozen ? copyTimed(opts.frozen) : [];
  const s: State = {
    board, turn, ply, castle, ep,
    loadout: { w, b }, heroUsed, champReady, queenLimit,
    shield, frozen, nextId, history: [], last: [], halfmove: 0, posCounts: {}, result: null,
  };
  const epLegal = ep >= 0 && legalActions(s).some((act) =>
    act.t === 'move' && act.to === ep && s.board[act.from]?.k === 'p' && rankOf(act.from) !== rankOf(act.to));
  s.posCounts[positionKey(s, epLegal)] = 1;
  return s;
}

function remaining(list: Timed[], id: number, ply: number): number {
  let max = 0;
  for (let i = 0; i < list.length; i++) {
    const x = list[i];
    if (x.id === id && x.until > ply && x.until - ply > max) max = x.until - ply;
  }
  return max;
}

/** Normalisierter Stellungsschlüssel für dreifache Wiederholung (ohne interne Figuren-IDs und ohne `visited`). */
export function positionKey(s: State, epLegal: boolean): string {
  const cells: string[] = Array(64);
  for (let i = 0; i < 64; i++) {
    const p = s.board[i];
    if (!p) { cells[i] = '.'; continue; }
    let tag = p.c + p.k;
    const e = s.loadout[p.c].evo === p.k ? EVOS[p.k] : undefined;
    if (e) tag += Math.min(p.charge, e.need);
    const sh = remaining(s.shield, p.id, s.ply);
    const fr = remaining(s.frozen, p.id, s.ply);
    if (sh) tag += 'S' + sh;
    if (fr) tag += 'F' + fr;
    cells[i] = tag;
  }
  const ca = (s.castle.w.k ? 'K' : '') + (s.castle.w.q ? 'Q' : '') + (s.castle.b.k ? 'k' : '') + (s.castle.b.q ? 'q' : '');
  const hu = (s.heroUsed.w ? '1' : '0') + (s.heroUsed.b ? '1' : '0');
  const cw = s.loadout.w.champ ? Math.max(0, s.champReady.w - s.ply) : 0;
  const cb = s.loadout.b.champ ? Math.max(0, s.champReady.b - s.ply) : 0;
  const qw = Math.max(0, s.queenLimit.w - s.ply);
  const qb = Math.max(0, s.queenLimit.b - s.ply);
  return `${cells.join(',')}|${s.turn}|${ca}|${epLegal ? s.ep : '-'}|${hu}|${cw},${cb}|${qw},${qb}`;
}

/** Kann diese Figur, allein mit ihrem König, gegen einen König nie mattsetzen? Der Wilde Sprung macht den Springer mattfähig. */
export const cannotMate = (s: State, p: Piece) => p.k === 'b' || (p.k === 'n' && s.loadout[p.c].evo !== 'n');

/** Totes Material: König gegen König mit höchstens einer weiteren Figur, die nicht mattsetzen kann. */
export function insufficientMaterial(s: State): boolean {
  let lone: Piece | null = null;
  for (let i = 0; i < 64; i++) {
    const p = s.board[i];
    if (!p || p.k === 'k') continue;
    if (lone) return false;
    lone = p;
  }
  return !lone || cannotMate(s, lone);
}

/** Hat diese Figur ihre Evolution freigeschaltet? */
export function evolved(s: State, p: Piece): boolean {
  const e = s.loadout[p.c].evo === p.k ? EVOS[p.k] : undefined;
  return !!e && p.charge >= e.need;
}
export const isShielded = (s: State, p: Piece) => active(s.shield, p.id, s.ply);
export const isFrozen = (s: State, p: Piece) => active(s.frozen, p.id, s.ply);

/** Felder, die die Figur auf sq angreift (für Schlagzüge), ohne Schild/Fesselung. */
function attacks(s: State, sq: number): number[] {
  const p = s.board[sq]!;
  if (s.frozen.length && isFrozen(s, p)) return [];
  const f = fileOf(sq), r = rankOf(sq), out: number[] = [];
  const evo = evolved(s, p);
  const leap = (dirs: number[][]) => {
    for (let i = 0; i < dirs.length; i++) {
      const t = at(f + dirs[i][0], r + dirs[i][1]);
      if (t >= 0 && s.board[t]?.c !== p.c) out.push(t);
    }
  };
  const slide = (dirs: number[][], ram: boolean) => {
    for (let d = 0; d < dirs.length; d++) {
      const df = dirs[d][0], dr = dirs[d][1];
      let jumped = !ram;
      for (let i = 1; ; i++) {
        const t = at(f + df * i, r + dr * i);
        if (t < 0) break;
        const q = s.board[t];
        if (!q) { out.push(t); continue; }
        if (q.c !== p.c) { out.push(t); break; }
        if (jumped) break;
        jumped = true;
      }
    }
  };
  const kind = p.k === 'q' && s.ply < s.queenLimit[p.c] ? 'k' : p.k;
  if (kind === 'p') {
    const dir = p.c === 'w' ? 1 : -1;
    for (const df of [-1, 1]) {
      const t = at(f + df, r + dir);
      if (t >= 0 && s.board[t]?.c !== p.c) out.push(t);
    }
  } else if (kind === 'n') {
    leap(KNIGHT);
    if (evo) leap(CAMEL);
  } else if (kind === 'b') {
    slide(DIAG, false);
  } else if (kind === 'r') {
    slide(ORTHO, evo);
  } else if (kind === 'q') {
    slide(ALL8, false);
  } else {
    leap(ALL8);
  }
  return out;
}

/**
 * Allokationsfreie Prüfung, ob die Figur auf `from` das Feld `target` deckt (angreift oder, bei eigener
 * Figur dort, verteidigt). Ohne Fähigkeiten: der Kaiserin-Sprung ist eine Champion-Aktion, kein Angriff.
 */
export function covers(s: State, from: number, target: number): boolean {
  const p = s.board[from]!;
  if (s.frozen.length && isFrozen(s, p)) return false; // versteinert: greift nicht an, gibt kein Schach
  const df = (target & 7) - (from & 7);
  const dr = (target >> 3) - (from >> 3);
  const adf = df < 0 ? -df : df;
  const adr = dr < 0 ? -dr : dr;
  if (adf === 0 && adr === 0) return false;

  const kind = p.k === 'q' && s.ply < s.queenLimit[p.c] ? 'k' : p.k;
  if (kind === 'p') return dr === (p.c === 'w' ? 1 : -1) && adf === 1;
  if (kind === 'k') return adf <= 1 && adr <= 1;
  if (kind === 'n') {
    if ((adf === 1 && adr === 2) || (adf === 2 && adr === 1)) return true;
    return evolved(s, p) && ((adf === 1 && adr === 3) || (adf === 3 && adr === 1));
  }
  if (kind === 'b') {
    if (adf !== adr) return false;
    const sf = df > 0 ? 1 : -1, sr = dr > 0 ? 1 : -1;
    let f = (from & 7) + sf, r = (from >> 3) + sr;
    const tf = target & 7, tr = target >> 3;
    while (f !== tf || r !== tr) {
      if (s.board[(r << 3) + f]) return false;
      f += sf; r += sr;
    }
    return true;
  }
  if (kind === 'r') {
    if (df !== 0 && dr !== 0) return false;
    const sf = df === 0 ? 0 : (df > 0 ? 1 : -1);
    const sr = dr === 0 ? 0 : (dr > 0 ? 1 : -1);
    let jumped = !evolved(s, p);
    let f = (from & 7) + sf, r = (from >> 3) + sr;
    const tf = target & 7, tr = target >> 3;
    while (f !== tf || r !== tr) {
      const q = s.board[(r << 3) + f];
      if (q) {
        if (q.c !== p.c || jumped) return false;
        jumped = true;
      }
      f += sf; r += sr;
    }
    return true;
  }
  // kind === 'q'
  if (df !== 0 && dr !== 0 && adf !== adr) return false;
  const sf = df === 0 ? 0 : (df > 0 ? 1 : -1);
  const sr = dr === 0 ? 0 : (dr > 0 ? 1 : -1);
  let f = (from & 7) + sf, r = (from >> 3) + sr;
  const tf = target & 7, tr = target >> 3;
  while (f !== tf || r !== tr) {
    if (s.board[(r << 3) + f]) return false;
    f += sf; r += sr;
  }
  return true;
}

export function isAttacked(s: State, sq: number, by: Color): boolean {
  if (sq < 0 || s.board[sq]?.c === by) return false;
  for (let i = 0; i < 64; i++) {
    const p = s.board[i];
    if (p && p.c === by && covers(s, i, sq)) return true;
  }
  return false;
}

function kingSq(s: State, c: Color): number {
  for (let i = 0; i < 64; i++) {
    const p = s.board[i];
    if (p && p.c === c && p.k === 'k') return i;
  }
  return -1;
}

/** Liegen zwei Felder auf einer gemeinsamen Linie, Reihe oder Diagonale? */
function aligned(a: number, b: number): boolean {
  const df = fileOf(a) - fileOf(b), dr = rankOf(a) - rankOf(b);
  return df === 0 || dr === 0 || df === dr || df === -dr;
}

export const inCheck = (s: State, c: Color) => isAttacked(s, kingSq(s, c), other(c));

// ---------- Züge erzeugen ----------

function monarchSlides(s: State, sq: number): Action[] {
  const f = fileOf(sq), r = rankOf(sq), out: Action[] = [];
  for (let d = 0; d < ALL8.length; d++) {
    const df = ALL8[d][0], dr = ALL8[d][1];
    for (let i = 1; i <= MONARCH_RANGE; i++) {
      const t = at(f + df * i, r + dr * i);
      if (t < 0 || s.board[t]) break;
      out.push({ t: 'champ', from: sq, to: t });
    }
  }
  return out;
}

function pseudoMoves(s: State, sq: number, checked: boolean): Action[] {
  const p = s.board[sq]!;
  if (isFrozen(s, p)) return [];
  const out: Action[] = [];
  const canTake = (t: number) => { const q = s.board[t]; return !q || !isShielded(s, q); };
  const add = (to: number) => {
    const last = p.c === 'w' ? 7 : 0;
    if (p.k === 'p' && rankOf(to) === last) {
      for (const promo of ['q', 'r', 'b', 'n'] as Kind[]) out.push({ t: 'move', from: sq, to, promo });
    } else {
      out.push({ t: 'move', from: sq, to });
    }
  };
  const f = fileOf(sq), r = rankOf(sq);
  if (p.k === 'p') {
    const dir = p.c === 'w' ? 1 : -1;
    const one = at(f, r + dir);
    if (one >= 0 && !s.board[one]) {
      add(one);
      const two = at(f, r + 2 * dir);
      if (r === (p.c === 'w' ? 1 : 6) && !s.board[two]) add(two);
    }
    for (const df of [-1, 1]) {
      const t = at(f + df, r + dir);
      if (t < 0) continue;
      const q = s.board[t];
      if (q && q.c !== p.c && canTake(t)) add(t);
      if (t === s.ep) {
        const vsq = at(f + df, r);
        const victim = s.board[vsq];
        if (victim && canTake(vsq)) add(t);
      }
    }
    // Veteran: 1 Feld seitwärts auf ein leeres Feld, aber nicht auf der 7. Reihe
    if (evolved(s, p) && r !== (p.c === 'w' ? 6 : 1)) {
      for (const df of [-1, 1]) {
        const t = at(f + df, r);
        if (t >= 0 && !s.board[t]) add(t);
      }
    }
  } else {
    for (const t of attacks(s, sq)) if (canTake(t)) add(t);
    // Farbwechsler: 1 Feld gerade NUR auf leeres Feld (kein Schlagen)
    if (p.k === 'b' && evolved(s, p)) {
      for (let d = 0; d < ORTHO.length; d++) {
        const t = at(f + ORTHO[d][0], r + ORTHO[d][1]);
        if (t >= 0 && !s.board[t]) add(t);
      }
    }
    if (p.k === 'k' && !checked && s.c960) castle960(s, sq, p, out);
    else if (p.k === 'k' && !checked) {
      const home = p.c === 'w' ? 0 : 56, enemy = other(p.c);
      if (sq === home + 4) {
        const rk = s.board[home + 7], rq = s.board[home];
        if (s.castle[p.c].k && rk?.k === 'r' && rk.c === p.c && !isFrozen(s, rk) && !s.board[home + 5] && !s.board[home + 6] &&
            !isAttacked(s, home + 5, enemy) && !isAttacked(s, home + 6, enemy)) out.push({ t: 'move', from: sq, to: home + 6 });
        if (s.castle[p.c].q && rq?.k === 'r' && rq.c === p.c && !isFrozen(s, rq) && !s.board[home + 1] && !s.board[home + 2] && !s.board[home + 3] &&
            !isAttacked(s, home + 3, enemy) && !isAttacked(s, home + 2, enemy)) out.push({ t: 'move', from: sq, to: home + 2 });
      }
    }
  }
  return out;
}

/** Rochade nach 960-Regeln: alle Felder zwischen König, Turm und ihren Zielen frei, kein Durchgangsfeld des Königs angegriffen. */
function castle960(s: State, sq: number, p: Piece, out: Action[]) {
  const c = s.c960!, home = p.c === 'w' ? 0 : 56, enemy = other(p.c);
  if (sq !== home + c.king) return;
  for (const side of ['k', 'q'] as const) {
    if (!s.castle[p.c][side]) continue;
    const rSq = home + c[side], r = s.board[rSq];
    if (r?.k !== 'r' || r.c !== p.c || isFrozen(s, r)) continue;
    const kTo = home + (side === 'k' ? 6 : 2), rTo = home + (side === 'k' ? 5 : 3);
    const lo = Math.min(sq, rSq, kTo, rTo), hi = Math.max(sq, rSq, kTo, rTo);
    let ok = true;
    for (let t = lo; t <= hi && ok; t++) if (t !== sq && t !== rSq && s.board[t]) ok = false;
    if (!ok) continue;
    // Angriffe ohne König und Turm auf ihren Feldern prüfen (beide verlassen sie)
    const b = s.board, K = b[sq], R = b[rSq];
    b[sq] = null; b[rSq] = null;
    for (let t = Math.min(sq, kTo); t <= Math.max(sq, kTo) && ok; t++) if (t !== sq && isAttacked(s, t, enemy)) ok = false;
    b[sq] = K; b[rSq] = R;
    if (ok) out.push({ t: 'move', from: sq, to: rSq });
  }
}

/**
 * Ziele des Kundschafters bzw. Sehers auf `sq`, nur nach der Stellung: ohne „Held schon benutzt“, „im Schach“
 * und Versteinerung (das prüft `abilityActions`). Andere Figurenarten haben keine Ziele.
 */
export function heroTargets(s: State, sq: number): number[] {
  const p = s.board[sq];
  if (!p) return [];
  const f = fileOf(sq), r = rankOf(sq), out: number[] = [];
  if (p.k === 'n') {
    for (let i = 0; i < KNIGHT.length; i++) {
      const t = at(f + KNIGHT[i][0], r + KNIGHT[i][1]);
      const q = t >= 0 ? s.board[t] : null;
      // Kundschafter tauscht nur mit eigenem Turm, Läufer oder anderem Springer
      if (q && q.c === p.c && (q.k === 'r' || q.k === 'b' || q.k === 'n')) out.push(t);
    }
  }
  if (p.k === 'b') {
    for (let d = 0; d < DIAG.length; d++) {
      const df = DIAG[d][0], dr = DIAG[d][1];
      for (let i = 1; ; i++) {
        const t = at(f + df * i, r + dr * i);
        if (t < 0) break;
        const q = s.board[t];
        if (!q) continue;
        if (q.c !== p.c && q.k !== 'k') out.push(t);
        break;
      }
    }
  }
  return out;
}

function abilityActions(s: State, sq: number, checked: boolean): Action[] {
  const p = s.board[sq]!;
  if (isFrozen(s, p)) return [];
  const lo = s.loadout[p.c];

  // Goldene Regel: Im Schach ist NUR der Monarch erlaubt (alle Helden und Kaiserin sind gesperrt).
  if (checked) {
    if (lo.champ === 'k' && p.k === 'k' && s.ply >= s.champReady[p.c]) {
      return monarchSlides(s, sq);
    }
    return [];
  }

  const out: Action[] = [];
  const f = fileOf(sq), r = rankOf(sq);
  if (lo.hero === p.k && !s.heroUsed[p.c]) {
    if (p.k === 'p' || p.k === 'r') out.push({ t: 'hero', from: sq });
    else for (const t of heroTargets(s, sq)) out.push({ t: 'hero', from: sq, target: t });
  }
  if (lo.champ === p.k && s.ply >= s.champReady[p.c]) {
    if (p.k === 'k') {
      const slides = monarchSlides(s, sq);
      for (let i = 0; i < slides.length; i++) out.push(slides[i]);
    }
    if (p.k === 'q') {
      for (let i = 0; i < KNIGHT.length; i++) {
        const t = at(f + KNIGHT[i][0], r + KNIGHT[i][1]);
        const q = t >= 0 ? s.board[t] : null;
        // Der König wird nie geschlagen, auch nicht per Kaiserin-Sprung
        if (t >= 0 && (!q || (q.c !== p.c && q.k !== 'k' && !isShielded(s, q)))) out.push({ t: 'champ', from: sq, to: t });
      }
    }
  }
  return out;
}

/**
 * Schnelle, nicht-rekursive Mattprüfung nach einer Helden- oder Champion-Aktion `n` (vor Ply-Weiterschaltung).
 * Prüft im Folgezustand (`turn = other(s.turn)`, `ply = s.ply + 1`), ob der Gegner im Schach steht
 * und keinen einzigen legalen Zug (normal oder Monarch-Gleiten) zur Rettung hat.
 */
function isCheckmateAfter(s: State, n: State): boolean {
  const opp = other(s.turn);
  const prevTurn = n.turn, prevPly = n.ply;
  n.turn = opp;
  n.ply = s.ply + 1;
  if (!inCheck(n, opp)) {
    n.turn = prevTurn;
    n.ply = prevPly;
    return false;
  }
  const lo = n.loadout[opp];
  const canMonarch = lo.champ === 'k' && n.ply >= n.champReady[opp];
  let escaped = false;
  for (let sq = 0; sq < 64 && !escaped; sq++) {
    const p = n.board[sq];
    if (!p || p.c !== opp) continue;
    const moves = pseudoMoves(n, sq, true);
    for (let i = 0; i < moves.length; i++) {
      const after = perform(n, moves[i], true);
      if (!inCheck(after, opp)) { escaped = true; break; }
    }
    if (!escaped && canMonarch && p.k === 'k' && !isFrozen(n, p)) {
      const slides = monarchSlides(n, sq);
      for (let i = 0; i < slides.length; i++) {
        const after = perform(n, slides[i], true);
        if (!inCheck(after, opp)) { escaped = true; break; }
      }
    }
  }
  n.turn = prevTurn;
  n.ply = prevPly;
  return !escaped;
}

/**
 * Steht der eigene König nach dem normalen Zug `a` nicht im Schach? Führt den Zug auf `t` (einer leichten Kopie)
 * aus und nimmt ihn sofort zurück. Ladung, Rochaderecht und Umwandlungsart ändern nichts an gegnerischen Angriffen.
 */
function kingSafeAfter(t: State, a: Extract<Action, { t: 'move' }>): boolean {
  const b = t.board, p = b[a.from]!, cap = b[a.to];
  const cs = t.c960 ? castleOf(t, a) : null;
  if (cs) {
    const R = b[cs.rFrom];
    b[a.from] = null; b[cs.rFrom] = null;
    const kOld = b[cs.kTo], rOld = b[cs.rTo];
    b[cs.rTo] = R; b[cs.kTo] = p;
    const ok = !inCheck(t, t.turn);
    b[cs.kTo] = kOld; b[cs.rTo] = rOld;
    b[a.from] = p; b[cs.rFrom] = R;
    return ok;
  }
  let epSq = -1, epPiece: Piece | null = null, rFrom = -1, rTo = -1;
  if (p.k === 'p' && a.to === t.ep && !cap && rankOf(a.from) !== rankOf(a.to)) {
    epSq = rankOf(a.from) * 8 + fileOf(a.to);
    epPiece = b[epSq];
    b[epSq] = null;
  }
  if (p.k === 'k' && Math.abs(a.to - a.from) === 2) {
    const home = p.c === 'w' ? 0 : 56;
    if (a.to > a.from) { rFrom = home + 7; rTo = home + 5; } else { rFrom = home; rTo = home + 3; }
    b[rTo] = b[rFrom];
    b[rFrom] = null;
  }
  b[a.to] = p;
  b[a.from] = null;
  const ok = !inCheck(t, t.turn);
  b[a.from] = p;
  b[a.to] = cap;
  if (rFrom >= 0) { b[rFrom] = b[rTo]; b[rTo] = null; }
  if (epSq >= 0) b[epSq] = epPiece;
  return ok;
}

/**
 * Alle erlaubten Aktionen des Spielers am Zug (ohne Aufgeben). Mit `tactical` nur Schläge
 * (auch en passant und Kaiserin-Sprung) und Damenumwandlungen, für die Ruhezugsuche des Bots.
 */
export function legalActions(s: State, tactical = false): Action[] {
  if (s.result) return [];
  const out: Action[] = [];
  const checked = inCheck(s, s.turn);
  const opp = other(s.turn);
  const scratch = cloneState(s, true); // eine Kopie für alle normalen Züge statt einer pro Zug
  const kSq = kingSq(s, s.turn);
  for (let sq = 0; sq < 64; sq++) {
    const p = s.board[sq];
    if (!p || p.c !== s.turn) continue;
    const moves = pseudoMoves(s, sq, checked);
    // Steht man nicht im Schach und die Figur (kein König) nicht auf einer Linie mit dem eigenen König,
    // kann ihr Zug keine Linie zum König öffnen: Prüfung entfällt (außer en passant, das ein zweites Feld leert).
    const free = !checked && p.k !== 'k' && (kSq < 0 || !aligned(sq, kSq));
    for (let i = 0; i < moves.length; i++) {
      const a = moves[i] as Extract<Action, { t: 'move' }>;
      if (tactical && (!s.board[a.to] || s.board[a.to]!.c === p.c) && a.promo !== 'q' && !(p.k === 'p' && a.to === s.ep && rankOf(a.from) !== rankOf(a.to))) continue;
      if (free && !(p.k === 'p' && a.to === s.ep && fileOf(a.from) !== fileOf(a.to) && !s.board[a.to])) out.push(a);
      else if (kingSafeAfter(scratch, a)) out.push(a);
    }
    if (tactical && p.k !== 'q') continue;
    const abilities = abilityActions(s, sq, checked);
    for (let i = 0; i < abilities.length; i++) {
      const a = abilities[i];
      if (tactical && (a.t !== 'champ' || !s.board[a.to])) continue;
      const n = perform(s, a, true);
      if (inCheck(n, s.turn)) continue;
      // Kundschafter & Kaiserin dürfen kein Schach geben (im Folgezustand ply + 1 geprüft)
      if ((a.t === 'hero' && p.k === 'n') || (a.t === 'champ' && p.k === 'q')) {
        const prevPly = n.ply;
        n.ply = s.ply + 1;
        const givesCheck = inCheck(n, opp);
        n.ply = prevPly;
        if (givesCheck) continue;
      }
      // Goldene Regel: Keine Helden- oder Champion-Fähigkeit darf direkt mattsetzen
      if (isCheckmateAfter(s, n)) continue;
      out.push(a);
    }
  }
  return out;
}

/** Struktureller Vergleich zweier Aktionen. */
export function sameAction(a: Action, b: Action): boolean {
  if (a.t !== b.t) return false;
  if (a.t === 'resign' && b.t === 'resign') return a.c === b.c;
  if (a.t === 'move' && b.t === 'move') return a.from === b.from && a.to === b.to && (a.promo ?? undefined) === (b.promo ?? undefined);
  if (a.t === 'hero' && b.t === 'hero') return a.from === b.from && (a.target ?? undefined) === (b.target ?? undefined);
  if (a.t === 'champ' && b.t === 'champ') return a.from === b.from && a.to === b.to;
  return false;
}

/** Fremde Eingabe in eine saubere Aktion ohne Zusatzfelder überführen; null bei ungültiger Form. */
export function parseAction(raw: unknown): Action | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const a = raw as Record<string, unknown>;
  const sq = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 64 ? v : undefined);
  if (a.t === 'resign' && (a.c === 'w' || a.c === 'b')) return { t: 'resign', c: a.c };
  if (a.t === 'move') {
    const from = sq(a.from), to = sq(a.to);
    if (from === undefined || to === undefined) return null;
    if (a.promo === undefined || a.promo === null) return { t: 'move', from, to };
    return a.promo === 'q' || a.promo === 'r' || a.promo === 'b' || a.promo === 'n'
      ? { t: 'move', from, to, promo: a.promo }
      : null;
  }
  if (a.t === 'hero') {
    const from = sq(a.from);
    if (from === undefined) return null;
    if (a.target === undefined || a.target === null) return { t: 'hero', from };
    const target = sq(a.target);
    return target !== undefined ? { t: 'hero', from, target } : null;
  }
  if (a.t === 'champ') {
    const from = sq(a.from), to = sq(a.to);
    return from !== undefined && to !== undefined ? { t: 'champ', from, to } : null;
  }
  return null;
}

/** Führt eine Aktion aus, wenn sie erlaubt ist; sonst null. Eingaben vom Netz landen hier. */
export function play(s: State, raw: unknown): State | null {
  const a = parseAction(raw);
  if (!a) return null;
  if (a.t === 'resign') {
    if (s.result) return null;
    const n = cloneState(s, false);
    n.result = { winner: other(a.c), reason: 'resign' };
    return n;
  }
  return playKnown(s, a, legalActions(s))?.state ?? null;
}

/** Spielt alle Aktionen streng über `play()` ab der Startstellung durch: `[Start, nach Aktion 1, ...]`, oder null bei einer unzulässigen Aktion. */
export function replayStates(w: Loadout, b: Loadout, actions: readonly Action[], n960?: number): State[] | null {
  let cur = newGame(w, b, n960);
  const out: State[] = [cur];
  for (const a of actions) {
    const next = play(cur, a);
    if (!next) return null;
    out.push(next);
    cur = next;
  }
  return out;
}

/**
 * Wie `play()`, aber mit schon bekannter Zugliste `legal` (muss `legalActions(s)` sein) und mit der
 * Zugliste des Folgezustands im Ergebnis. Für die Bot-Suche, die so jede Liste nur einmal berechnet.
 * Nie für Eingaben vom Netz: die gehen über `play()`.
 */
export function playKnown(s: State, a: Action, legal: Action[]): { state: State; legal: Action[] } | null {
  if (a.t === 'resign') return null;
  let found = false;
  for (let i = 0; i < legal.length; i++) {
    if (sameAction(a, legal[i])) { found = true; break; }
  }
  if (!found) return null;
  const n = step(s, a, false);
  n.history.push(notation(s, a, n));
  const nextLegal = legalActions(n);
  const epLegal = n.ep >= 0 && nextLegal.some((act) =>
    act.t === 'move' && act.to === n.ep && n.board[act.from]?.k === 'p' && rankOf(act.from) !== rankOf(act.to));
  const key = positionKey(n, epLegal);
  n.posCounts[key] = (n.posCounts[key] ?? 0) + 1;
  if (!nextLegal.length) {
    const check = inCheck(n, n.turn);
    n.result = check ? { winner: s.turn, reason: 'mate' } : { winner: null, reason: 'stalemate' };
    if (check) n.history[n.history.length - 1] += '#';
  } else {
    if (inCheck(n, n.turn)) n.history[n.history.length - 1] += '+';
    if (insufficientMaterial(n)) n.result = { winner: null, reason: 'material' };
    else if (n.posCounts[key] >= 3) n.result = { winner: null, reason: 'repetition' };
    else if (n.halfmove >= 100) n.result = { winner: null, reason: 'fifty' };
  }
  return { state: n, legal: n.result ? [] : nextLegal };
}

/**
 * Nur für die Bot-Suche: führt eine Aktion aus `legalActions(s)` ohne Prüfung aus, ohne Notation,
 * Stellungszählung und Partieende. `history` und `posCounts` werden geteilt, nicht kopiert.
 * Matt, Patt und Remisregeln erkennt die Suche selbst.
 */
export function searchStep(s: State, a: Action): State {
  return step(s, a as Exclude<Action, { t: 'resign' }>, true);
}

/** Gemeinsamer Kern von playKnown und searchStep: Aktion ausführen und Zugrecht weitergeben. */
function step(s: State, a: Exclude<Action, { t: 'resign' }>, shared: boolean): State {
  const n = perform(s, a, false, shared);
  const moved = s.board[a.from]!;
  const isEp = a.t === 'move' && moved.k === 'p' && a.to === s.ep && rankOf(a.from) !== rankOf(a.to);
  const target = a.t === 'hero' ? null : s.board[a.to];
  const captured = a.t === 'move' ? (!!target && target.c !== moved.c) || isEp : a.t === 'champ' && !!target;
  // Champions sind wiederholbar und zählen ohne Schlag wie ein Zug; Helden gibt es nur einmal.
  const restarts = a.t === 'hero' || captured || (a.t === 'move' && moved.k === 'p');
  n.halfmove = restarts ? 0 : (s.halfmove ?? 0) + 1;
  n.last = a.t === 'hero' ? (a.target !== undefined ? [a.from, a.target] : [a.from]) : [a.from, a.to];
  n.turn = other(s.turn);
  n.ply = s.ply + 1;
  if (n.shield.length) n.shield = n.shield.filter((x) => n.ply < x.until);
  if (n.frozen.length) n.frozen = n.frozen.filter((x) => n.ply < x.until);
  return n;
}

/**
 * Wendet eine Aktion ohne Prüfung an (Zugrecht und Ply bleiben). `light`: nur für Legalitätsprüfungen,
 * ohne Ladung. `shared`: Protokolle (history, posCounts) teilen statt kopieren.
 */
function perform(s: State, a: Action, light = false, shared = light): State {
  const n = cloneState(s, shared);
  const b = n.board, c = s.turn, ply = s.ply;
  // Wer ein Eckfeld oder das Königsfeld berührt, beendet dort das Rochaderecht.
  const c9 = s.c960;
  const touch = c9 ? (sq: number) => {
    const r = rankOf(sq), f = fileOf(sq), col = r === 0 ? 'w' : r === 7 ? 'b' : null;
    if (!col) return;
    if (f === c9.king) { n.castle[col].k = false; n.castle[col].q = false; }
    else if (f === c9.k) n.castle[col].k = false;
    else if (f === c9.q) n.castle[col].q = false;
  } : (sq: number) => {
    if (sq === 0) n.castle.w.q = false;
    else if (sq === 7) n.castle.w.k = false;
    else if (sq === 4) { n.castle.w.k = false; n.castle.w.q = false; }
    else if (sq === 56) n.castle.b.q = false;
    else if (sq === 63) n.castle.b.k = false;
    else if (sq === 60) { n.castle.b.k = false; n.castle.b.q = false; }
  };
  n.ep = -1;
  if (a.t === 'move') {
    const p = b[a.from]!;
    let captured = b[a.to];
    touch(a.from); touch(a.to);
    const isSidewaysPawn = p.k === 'p' && rankOf(a.from) === rankOf(a.to);
    if (p.k === 'p' && a.to === s.ep && !captured && !isSidewaysPawn) {
      const vsq = rankOf(a.from) * 8 + fileOf(a.to);
      captured = b[vsq]; b[vsq] = null;
    }
    const cs = castleOf(s, a);
    if (cs) {
      const R = b[cs.rFrom];
      b[a.from] = null; b[cs.rFrom] = null;
      b[cs.rTo] = R; b[cs.kTo] = p;
      return n;
    }
    if (p.k === 'p' && Math.abs(a.to - a.from) === 16) n.ep = (a.from + a.to) / 2;
    b[a.to] = p; b[a.from] = null;

    if (a.promo) {
      b[a.to] = { id: n.nextId++, c, k: a.promo, charge: 0 };
    } else if (!light && s.loadout[c].evo === p.k) {
      if (isSidewaysPawn) {
        // Veteran: 1× Seitwärtsschritt verbraucht die Ladung und leert besuchte Felder
        b[a.to] = { id: p.id, c: p.c, k: p.k, charge: 0 };
      } else {
        // Ladung: neues Feld in gegnerischer Hälfte, Schlagen oder Schach (max. +1 pro Zug)
        const inEnemyRank = c === 'w' ? rankOf(a.to) >= 4 : rankOf(a.to) <= 3;
        const alreadyVisited = p.visited ? p.visited.includes(a.to) : false;
        const inEnemyHalf = inEnemyRank && !alreadyVisited;
        const didCapture = !!captured;
        const gaveCheck = inCheck(n, other(c));
        if (inEnemyHalf || didCapture || gaveCheck) {
          const nextPiece: Piece = { id: p.id, c: p.c, k: p.k, charge: p.charge + 1 };
          if (inEnemyHalf) {
            const vis = p.visited ? copyNums(p.visited) : [];
            vis.push(a.to);
            vis.sort((x, y) => x - y);
            nextPiece.visited = vis;
          } else if (p.visited) {
            nextPiece.visited = copyNums(p.visited);
          }
          b[a.to] = nextPiece;
        }
      }
    }
  } else if (a.t === 'hero') {
    const p = b[a.from]!;
    n.heroUsed[c] = true;
    if (p.k === 'p') {
      for (const df of [-1, 0, 1]) {
        const t = at(fileOf(a.from) + df, rankOf(a.from));
        const q = t >= 0 ? b[t] : null;
        if (q && q.c === c && q.k !== 'k' && df !== 0) n.shield.push({ id: q.id, until: ply + 2 }); // Nachbarn: 1 gegnerischer Zug
      }
      n.shield.push({ id: p.id, until: ply + 4 }); // er selbst: 2 gegnerische Züge
    } else if (p.k === 'r') {
      n.shield.push({ id: p.id, until: ply + 2 * BULWARK_TURNS });
    } else if (p.k === 'n') {
      touch(a.from); touch(a.target!);
      const tmp = b[a.from];
      b[a.from] = b[a.target!];
      b[a.target!] = tmp;
    } else if (p.k === 'b') {
      // Seher (Versteinerung / Stasis): eingefroren UND unschlagbar für PETRIFY_TURNS gegnerische Züge
      const tid = b[a.target!]!.id;
      n.frozen.push({ id: tid, until: ply + 2 * PETRIFY_TURNS });
      n.shield.push({ id: tid, until: ply + 2 * PETRIFY_TURNS });
    }
  } else if (a.t === 'champ') {
    const p = b[a.from]!;
    touch(a.from); touch(a.to);
    b[a.to] = p; b[a.from] = null;
    n.champReady[c] = ply + 2 * CHAMPS[p.k as 'k' | 'q'].cooldown;
    // Exakt 2 eigene Züge (ply+2, ply+4) Königsschritte; ab ply+5 (Gegnerzug vor ply+6) wieder voller Angriff,
    // damit der Gegner gewarnt ist und der gegnerische König bei ply+6 nie schlagbar auf einer Damenlinie bleibt.
    if (p.k === 'q') n.queenLimit[c] = ply + 5;
  }
  return n;
}

function notation(s: State, a: Action, n: State): string {
  if (a.t === 'resign') return 'Aufgabe';
  const p = s.board[a.from]!;
  if (a.t === 'hero') return '★ ' + HEROES[p.k]!.name + ' ' + sqName(a.from) + (a.target !== undefined ? '→' + sqName(a.target) : '');
  if (a.t === 'champ') return (p.k === 'k' ? '♚ ' : '♛ ') + CHAMPS[p.k as 'k' | 'q'].name + ' ' + sqName(a.from) + '→' + sqName(a.to);
  if (castleOf(s, a)) return a.to > a.from ? 'O-O' : 'O-O-O';
  const took = !!s.board[a.to] || (p.k === 'p' && a.to === s.ep && rankOf(a.from) !== rankOf(a.to));
  const evoNow = !evolved(s, p) && n.board[a.to] && n.board[a.to]!.id === p.id && evolved(n, n.board[a.to]!);
  return LETTER[p.k] + sqName(a.from) + (took ? 'x' : '-') + sqName(a.to) + (a.promo ? '=' + LETTER[a.promo] : '') + (evoNow ? ' ⚡' : '');
}
