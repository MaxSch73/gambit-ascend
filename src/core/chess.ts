// Spiellogik von Schach 2027: normales Schach plus Evolutionen, Helden und Champions.
// Rein und deterministisch (kein DOM, kein Zufall), damit beide Spieler online dasselbe rechnen.
// Felder: sq = rank * 8 + file, a1 = 0, h8 = 63.

export type Color = 'w' | 'b';
export type Kind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export interface Piece { id: number; c: Color; k: Kind; charge: number }
export interface Loadout { evo: Kind | null; hero: Kind | null; champ: 'k' | 'q' | null }
export type Action =
  | { t: 'move'; from: number; to: number; promo?: Kind }
  | { t: 'hero'; from: number; target?: number }
  | { t: 'champ'; from: number; to: number }
  | { t: 'resign'; c: Color };
export interface Timed { id: number; until: number }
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
  /** Halbzüge seit letztem Bauernzug, Schlagzug oder Fähigkeit (50-Züge-Regel). */
  halfmove: number;
  /** Häufigkeit jeder normalisierten Stellung (dreifache Wiederholung). */
  posCounts: Record<string, number>;
  result: null | { winner: Color | null; reason: string };
}

// ---------- Karten ----------

/** Evolution: passiv. Jede Figur dieser Art lädt sich durch eigene Züge auf (Schlagen zählt doppelt). */
export const EVOS: Partial<Record<Kind, { name: string; need: number; text: string }>> = {
  p: { name: 'Veteran', need: 2, text: 'Darf zusätzlich 1 Feld seitwärts auf ein leeres Feld ziehen.' },
  n: { name: 'Wilder Sprung', need: 3, text: 'Springt zusätzlich 3+1 Felder weit (Kamel-Sprung).' },
  b: { name: 'Farbwechsler', need: 3, text: 'Zieht oder schlägt zusätzlich 1 Feld gerade und wechselt so die Feldfarbe.' },
  r: { name: 'Rammbock', need: 4, text: 'Darf beim Ziehen über genau eine eigene Figur hinweg.' },
};
/** Held: aktive Fähigkeit statt eines Zugs, einmal pro Partie, nutzbar von jeder Figur dieser Art. */
export const HEROES: Partial<Record<Kind, { name: string; text: string }>> = {
  p: { name: 'Schildträger', text: 'Er und die eigenen Figuren direkt links und rechts können im nächsten gegnerischen Zug nicht geschlagen werden.' },
  n: { name: 'Kundschafter', text: 'Tauscht den Platz mit einer eigenen Figur (nicht König) in Springer-Reichweite.' },
  b: { name: 'Seher', text: 'Friert die erste gegnerische Figur (nicht König) auf einer seiner Diagonalen für einen Zug ein.' },
  r: { name: 'Bollwerk', text: 'Unschlagbar für die nächsten 2 gegnerischen Züge, darf dafür im nächsten eigenen Zug nicht ziehen.' },
};
/** Champion: König oder Dame, Fähigkeit mit Abklingzeit, dafür ein Nachteil. */
export const CHAMPS: Record<'k' | 'q', { name: string; cooldown: number; text: string; cost: string }> = {
  k: { name: 'Monarch', cooldown: 8, text: 'Teleportiert sich auf ein freies, sicheres Feld im Abstand von bis zu 2, auch aus dem Schach.', cost: 'Keine Rochade.' },
  q: { name: 'Kaiserin', cooldown: 6, text: 'Springt in diesem Zug wie ein Springer (auch schlagend).', cost: 'Danach zieht sie 2 eigene Züge lang nur wie ein König.' },
};
/** Ab diesem Halbzug sind Champions erstmals bereit (beide Seiten haben dann 5 Züge gemacht). */
export const CHAMP_FIRST_PLY = 10;

export const NAMES: Record<Kind, string> = { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' };
const LETTER: Record<Kind, string> = { p: '', n: 'S', b: 'L', r: 'T', q: 'D', k: 'K' };

// ---------- Hilfen ----------

/** Tiefe Kopie; JSON statt structuredClone, damit auch Svelte-Proxys als Eingabe gehen. */
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
export const fileOf = (sq: number) => sq & 7;
export const rankOf = (sq: number) => sq >> 3;
export const sqName = (sq: number) => 'abcdefgh'[fileOf(sq)] + (rankOf(sq) + 1);
const at = (f: number, r: number) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1);
const active = (list: Timed[], id: number, ply: number) => list.some((x) => x.id === id && ply < x.until);

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const CAMEL = [[1, 3], [3, 1], [3, -1], [1, -3], [-1, -3], [-3, -1], [-3, 1], [-1, 3]];
const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ALL8 = [...ORTHO, ...DIAG];

export function sanitizeLoadout(x: any): Loadout {
  const ok = (v: any, allowed: string) => (typeof v === 'string' && v.length === 1 && allowed.includes(v) ? v : null);
  return { evo: ok(x?.evo, 'pnbr') as Kind | null, hero: ok(x?.hero, 'pnbr') as Kind | null, champ: ok(x?.champ, 'kq') as 'k' | 'q' | null };
}

export function newGame(white: Loadout, black: Loadout): State {
  const board: (Piece | null)[] = Array(64).fill(null);
  const back: Kind[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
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
    castle: { w: { k: w.champ !== 'k', q: w.champ !== 'k' }, b: { k: b.champ !== 'k', q: b.champ !== 'k' } },
    loadout: { w, b }, heroUsed: { w: false, b: false },
    champReady: { w: CHAMP_FIRST_PLY, b: CHAMP_FIRST_PLY }, queenLimit: { w: 0, b: 0 },
    shield: [], frozen: [], nextId: id, history: [], last: [], halfmove: 0, posCounts: {}, result: null,
  };
  s.posCounts[positionKey(s, false)] = 1;
  return s;
}

function remaining(list: Timed[], id: number, ply: number): number {
  let max = 0;
  for (const x of list) if (x.id === id && x.until > ply && x.until - ply > max) max = x.until - ply;
  return max;
}

/** Normalisierter Stellungsschlüssel für dreifache Wiederholung (ohne interne Figuren-IDs). */
function positionKey(s: State, epLegal: boolean): string {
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

/** Nur König gegen König ist bei allen Evolutionen garantiert nicht mattsetzbar. */
function insufficientMaterial(s: State): boolean {
  return s.board.every((p) => !p || p.k === 'k');
}

/** Hat diese Figur ihre Evolution freigeschaltet? */
export function evolved(s: State, p: Piece): boolean {
  const e = s.loadout[p.c].evo === p.k ? EVOS[p.k] : undefined;
  return !!e && p.charge >= e.need;
}
export const isShielded = (s: State, p: Piece) => active(s.shield, p.id, s.ply);
export const isFrozen = (s: State, p: Piece) => active(s.frozen, p.id, s.ply);

/** Felder, die die Figur auf sq angreift (für Schach und Schlagzüge), ohne Schild/Fesselung. */
function attacks(s: State, sq: number): number[] {
  const p = s.board[sq]!;
  const f = fileOf(sq), r = rankOf(sq), out: number[] = [];
  const evo = evolved(s, p);
  const leap = (dirs: number[][]) => {
    for (const [df, dr] of dirs) {
      const t = at(f + df, r + dr);
      if (t >= 0 && s.board[t]?.c !== p.c) out.push(t);
    }
  };
  const slide = (dirs: number[][], ram: boolean) => {
    for (const [df, dr] of dirs) {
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
  } else if (kind === 'n') leap(evo ? [...KNIGHT, ...CAMEL] : KNIGHT);
  else if (kind === 'b') { slide(DIAG, false); if (evo) leap(ORTHO); }
  else if (kind === 'r') slide(ORTHO, evo);
  else if (kind === 'q') slide(ALL8, false);
  else leap(ALL8);
  return out;
}

export function isAttacked(s: State, sq: number, by: Color): boolean {
  for (let i = 0; i < 64; i++) if (s.board[i]?.c === by && attacks(s, i).includes(sq)) return true;
  return false;
}
const kingSq = (s: State, c: Color) => s.board.findIndex((p) => p?.c === c && p.k === 'k');
export const inCheck = (s: State, c: Color) => isAttacked(s, kingSq(s, c), other(c));

// ---------- Züge erzeugen ----------

function pseudoMoves(s: State, sq: number): Action[] {
  const p = s.board[sq]!;
  if (isFrozen(s, p)) return [];
  const out: Action[] = [];
  const canTake = (t: number) => { const q = s.board[t]; return !q || !isShielded(s, q); };
  const add = (to: number) => {
    const last = p.c === 'w' ? 7 : 0;
    if (p.k === 'p' && rankOf(to) === last) for (const promo of ['q', 'r', 'b', 'n'] as Kind[]) out.push({ t: 'move', from: sq, to, promo });
    else out.push({ t: 'move', from: sq, to });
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
      if (t === s.ep) { const victim = s.board[at(f + df, r)]; if (victim && canTake(at(f + df, r))) add(t); }
    }
    if (evolved(s, p)) for (const df of [-1, 1]) { const t = at(f + df, r); if (t >= 0 && !s.board[t]) add(t); }
  } else {
    for (const t of attacks(s, sq)) if (canTake(t)) add(t);
    if (p.k === 'k' && !inCheck(s, p.c)) {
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

function abilityActions(s: State, sq: number): Action[] {
  const p = s.board[sq]!;
  if (isFrozen(s, p)) return [];
  const lo = s.loadout[p.c], out: Action[] = [];
  const f = fileOf(sq), r = rankOf(sq);
  if (lo.hero === p.k && !s.heroUsed[p.c]) {
    if (p.k === 'p' || p.k === 'r') out.push({ t: 'hero', from: sq });
    if (p.k === 'n') for (const [df, dr] of KNIGHT) {
      const t = at(f + df, r + dr), q = t >= 0 ? s.board[t] : null;
      if (!q || q.c !== p.c || q.k === 'k') continue;
      if (q.k === 'p' && (r === 0 || r === 7)) continue; // Bauer darf nicht auf die Grundreihe
      out.push({ t: 'hero', from: sq, target: t });
    }
    if (p.k === 'b') for (const [df, dr] of DIAG) for (let i = 1; ; i++) {
      const t = at(f + df * i, r + dr * i);
      if (t < 0) break;
      const q = s.board[t];
      if (!q) continue;
      if (q.c !== p.c && q.k !== 'k') out.push({ t: 'hero', from: sq, target: t });
      break;
    }
  }
  if (lo.champ === p.k && s.ply >= s.champReady[p.c]) {
    if (p.k === 'k') for (let dr = -2; dr <= 2; dr++) for (let df = -2; df <= 2; df++) {
      const t = at(f + df, r + dr);
      if (t >= 0 && (df || dr) && !s.board[t]) out.push({ t: 'champ', from: sq, to: t });
    }
    if (p.k === 'q') for (const [df, dr] of KNIGHT) {
      const t = at(f + df, r + dr), q = t >= 0 ? s.board[t] : null;
      if (t >= 0 && (!q || (q.c !== p.c && !isShielded(s, q)))) out.push({ t: 'champ', from: sq, to: t });
    }
  }
  return out;
}

/** Alle erlaubten Aktionen des Spielers am Zug (ohne Aufgeben). */
export function legalActions(s: State): Action[] {
  if (s.result) return [];
  const out: Action[] = [];
  for (let sq = 0; sq < 64; sq++) {
    if (s.board[sq]?.c !== s.turn) continue;
    for (const a of [...pseudoMoves(s, sq), ...abilityActions(s, sq)]) {
      const n = perform(s, a);
      if (!inCheck(n, s.turn)) out.push(a);
    }
  }
  return out;
}

const same = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);
const norm = (a: any): Action | null => {
  const sq = (v: any) => (Number.isInteger(v) && v >= 0 && v < 64 ? v : undefined);
  if (a?.t === 'resign' && (a.c === 'w' || a.c === 'b')) return { t: 'resign', c: a.c };
  if (a?.t === 'move' && sq(a.from) !== undefined && sq(a.to) !== undefined) return a.promo ? { t: 'move', from: a.from, to: a.to, promo: a.promo } : { t: 'move', from: a.from, to: a.to };
  if (a?.t === 'hero' && sq(a.from) !== undefined) {
    if (a.target === undefined) return { t: 'hero', from: a.from };
    return sq(a.target) !== undefined ? { t: 'hero', from: a.from, target: a.target } : null;
  }
  if (a?.t === 'champ' && sq(a.from) !== undefined && sq(a.to) !== undefined) return { t: 'champ', from: a.from, to: a.to };
  return null;
};

/** Führt eine Aktion aus, wenn sie erlaubt ist; sonst null. Eingaben vom Netz landen hier. */
export function play(s: State, raw: unknown): State | null {
  const a = norm(raw);
  if (!a) return null;
  if (a.t === 'resign') {
    if (s.result) return null;
    const n = clone(s);
    n.result = { winner: other(a.c), reason: (a.c === 'w' ? 'Weiß' : 'Schwarz') + ' gibt auf' };
    return n;
  }
  if (!legalActions(s).some((b) => same(a, b))) return null;
  const n = perform(s, a);
  const moved = s.board[a.from]!;
  const isEp = a.t === 'move' && moved.k === 'p' && a.to === s.ep && rankOf(a.from) !== rankOf(a.to);
  const captured = a.t === 'move' ? !!s.board[a.to] || isEp : a.t === 'champ' && !!s.board[a.to];
  n.halfmove = a.t !== 'move' || moved.k === 'p' || captured ? 0 : (s.halfmove ?? 0) + 1;
  n.history.push(notation(s, a, n));
  n.last = a.t === 'hero' ? [a.from, ...(a.target !== undefined ? [a.target] : [])] : [a.from, a.to];
  n.turn = other(s.turn);
  n.ply = s.ply + 1;
  n.shield = n.shield.filter((x) => n.ply < x.until);
  n.frozen = n.frozen.filter((x) => n.ply < x.until);
  const nextLegal = legalActions(n);
  const epLegal = n.ep >= 0 && nextLegal.some((act) =>
    act.t === 'move' && act.to === n.ep && n.board[act.from]?.k === 'p' && rankOf(act.from) !== rankOf(act.to));
  const key = positionKey(n, epLegal);
  n.posCounts = n.posCounts ?? {};
  n.posCounts[key] = (n.posCounts[key] ?? 0) + 1;
  if (!nextLegal.length) {
    const check = inCheck(n, n.turn);
    n.result = check ? { winner: s.turn, reason: 'Schachmatt' } : { winner: null, reason: 'Patt' };
    if (check) n.history[n.history.length - 1] += '#';
  } else {
    if (inCheck(n, n.turn)) n.history[n.history.length - 1] += '+';
    if (insufficientMaterial(n)) n.result = { winner: null, reason: 'Ungenügendes Material' };
    else if (n.posCounts[key] >= 3) n.result = { winner: null, reason: 'Dreifache Stellungswiederholung' };
    else if (n.halfmove >= 100) n.result = { winner: null, reason: '50-Züge-Regel' };
  }
  return n;
}

/** Wendet eine Aktion ohne Prüfung an (Zugrecht und Ply bleiben). */
function perform(s: State, a: Action): State {
  const n = clone(s);
  const b = n.board, c = s.turn, ply = s.ply;
  // Wer ein Eckfeld oder das Königsfeld berührt, beendet dort das Rochaderecht.
  const touch = (sq: number) => {
    for (const col of ['w', 'b'] as Color[]) {
      const h = col === 'w' ? 0 : 56;
      if (sq === h) n.castle[col].q = false;
      if (sq === h + 7) n.castle[col].k = false;
      if (sq === h + 4) n.castle[col].k = n.castle[col].q = false;
    }
  };
  n.ep = -1;
  if (a.t === 'move') {
    const p = b[a.from]!;
    let captured = b[a.to];
    touch(a.from); touch(a.to);
    if (p.k === 'p' && a.to === s.ep && !captured && rankOf(a.from) !== rankOf(a.to)) {
      const vsq = rankOf(a.from) * 8 + fileOf(a.to);
      captured = b[vsq]; b[vsq] = null;
    }
    if (p.k === 'k' && Math.abs(a.to - a.from) === 2) {
      const home = c === 'w' ? 0 : 56;
      if (a.to > a.from) { b[home + 5] = b[home + 7]; b[home + 7] = null; }
      else { b[home + 3] = b[home]; b[home] = null; }
    }
    if (p.k === 'p' && Math.abs(a.to - a.from) === 16) n.ep = (a.from + a.to) / 2;
    b[a.to] = p; b[a.from] = null;
    if (s.loadout[c].evo === p.k) p.charge += captured ? 2 : 1;
    if (a.promo) b[a.to] = { id: n.nextId++, c, k: a.promo, charge: 0 };
  } else if (a.t === 'hero') {
    const p = b[a.from]!;
    n.heroUsed[c] = true;
    if (p.k === 'p') for (const df of [-1, 0, 1]) {
      const t = at(fileOf(a.from) + df, rankOf(a.from)), q = t >= 0 ? b[t] : null;
      if (q && q.c === c && q.k !== 'k') n.shield.push({ id: q.id, until: ply + 2 });
    }
    if (p.k === 'r') { n.shield.push({ id: p.id, until: ply + 4 }); n.frozen.push({ id: p.id, until: ply + 3 }); }
    if (p.k === 'n') { touch(a.from); touch(a.target!); [b[a.from], b[a.target!]] = [b[a.target!], b[a.from]]; }
    if (p.k === 'b') n.frozen.push({ id: b[a.target!]!.id, until: ply + 2 });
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
  if (p.k === 'k' && Math.abs(a.to - a.from) === 2) return a.to > a.from ? 'O-O' : 'O-O-O';
  const took = !!s.board[a.to] || (p.k === 'p' && a.to === s.ep && rankOf(a.from) !== rankOf(a.to));
  const evoNow = !evolved(s, p) && n.board[a.to] && n.board[a.to]!.id === p.id && evolved(n, n.board[a.to]!);
  return LETTER[p.k] + sqName(a.from) + (took ? 'x' : '-') + sqName(a.to) + (a.promo ? '=' + LETTER[a.promo] : '') + (evoNow ? ' ⚡' : '');
}
