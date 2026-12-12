// Reine Hilfsfunktionen der Balance-Simulation (scripts/balance-sim.ts): Statistik, Eröffnungsbuch, Loadouts.
// Ohne Worker und Ausgabe, damit tests/sim.test.ts sie direkt prüfen kann.

import { newGame, play, legalActions, sqName, type State, type Loadout, type Kind, type Color } from '../src/core/chess.ts';
import { OPENING_BOOK } from '../src/lib/openings.ts';
import { evaluate } from '../src/lib/bot.ts';
import {
  createDraft, canDraftBan, canDraftPick, draftBan, draftPick, isDraftComplete, draftLoadouts,
  type DraftSlot,
} from '../src/lib/modes.ts';

export type Card = Kind | null;
export type Slot = 'evo' | 'hero' | 'champ';

// ---------- Zufall ----------

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mischt mehrere Zahlen zu einem 32-Bit-Seed (FNV-1a). */
export function mixSeed(...xs: number[]): number {
  let h = 2166136261;
  for (const x of xs) h = Math.imul(h ^ (x >>> 0), 16777619) >>> 0;
  return h;
}

// ---------- Statistik ----------

/** Wilson-Intervall für einen Anteil: points = Siege + ½ Remis, n = Partien. Remis zählen wie Binomial, das Intervall ist dadurch leicht zu weit (vorsichtig). */
export function wilson(points: number, n: number, z = 1.96): { m: number; lo: number; hi: number } {
  if (!(n > 0)) return { m: NaN, lo: NaN, hi: NaN };
  const p = points / n, z2 = z * z, d = 1 + z2 / n;
  const c = (p + z2 / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / d;
  return { m: p, lo: Math.max(0, c - h), hi: Math.min(1, c + h) };
}

/** "55 (50–60)": Punkte in % mit Wilson-Intervall. */
export function fmtW(points: number, n: number): string {
  if (!(n > 0)) return '—';
  const w = wilson(points, n);
  return `${(w.m * 100).toFixed(0)} (${(w.lo * 100).toFixed(0)}–${(w.hi * 100).toFixed(0)})`;
}

/** Signifikanzhinweis gegenüber 50 %: ▲ wenn das Intervall ganz darüber liegt, ▼ ganz darunter, sonst leer. */
export function mark(points: number, n: number): string {
  if (!(n > 0)) return '';
  const w = wilson(points, n);
  return w.lo > 0.5 ? ' ▲' : w.hi < 0.5 ? ' ▼' : '';
}

// ---------- Eröffnungsbuch ----------

const sqOf = (n: string) => n.charCodeAt(0) - 97 + (Number(n[1]) - 1) * 8;
const NONE: Loadout = { evo: null, hero: null, champ: null };

/** Spielt eine Zugliste (UCI) von der Grundstellung; null, wenn ein Zug unzulässig ist oder die Partie endet. */
export function applyLine(line: readonly string[]): State | null {
  let s: State | null = newGame(NONE, NONE);
  for (const mv of line) {
    s = play(s, { t: 'move', from: sqOf(mv.slice(0, 2)), to: sqOf(mv.slice(2, 4)), promo: mv[4] as Kind | undefined });
    if (!s || s.result) return null;
  }
  return s;
}

/** Grundbuch: die lichess-Eröffnungen aus src/lib/openings.ts, gekürzt auf höchstens 12 Halbzüge, nur gültige und ausgeglichene (Bewertung unter einem Bauern), ohne Doppelte. */
export function baseLines(minPlies = 4, maxPlies = 12): string[][] {
  const seen = new Set<string>();
  const out: string[][] = [];
  for (const [moves] of OPENING_BOOK) {
    const line = moves.split(' ').slice(0, maxPlies);
    const key = line.join(' ');
    const s = applyLine(line);
    // nur ausgeglichene Enden: Gambits und Randlinien geben sonst einer Seite einen Vorteil am Start
    if (line.length < minPlies || seen.has(key) || !s || Math.abs(evaluate(s)) >= 80) continue;
    seen.add(key);
    out.push(line);
  }
  return out;
}

/** Stellungsschlüssel (Brett und Zugrecht): gleiche Stellung auf anderem Weg zählt als Dublette. */
const posKey = (s: State) => s.turn + s.board.map((p) => (p ? p.c + p.k : '-')).join('');

/** Hängt bis zu `extra` zufällige, ausgeglichene Halbzüge an (Bewertung bleibt unter einem Bauern). */
function extend(line: string[], extra: number, rnd: () => number): string[] {
  let s = applyLine(line);
  const out = [...line];
  for (let i = 0; s && i < extra; i++) {
    const moves = legalActions(s).filter((a) => a.t === 'move');
    let next: State | null = null, uci = '';
    for (let t = 0; t < 16 && moves.length; t++) {
      const a = moves[Math.floor(rnd() * moves.length)];
      const s2 = play(s, a);
      if (s2 && !s2.result && Math.abs(evaluate(s2)) < 80) { next = s2; uci = sqName(a.from!) + sqName(a.to!) + (a.promo ?? ''); break; }
    }
    if (!next) break;
    s = next; out.push(uci);
  }
  return out;
}

/**
 * n möglichst verschiedene Eröffnungen, deterministisch aus dem Seed. Zuerst die gemischten Grundlinien; reicht das Buch
 * nicht, verzweigen weitere Runden vor dem Ende der Grundlinien (die letzten 2·Runde Halbzüge fallen weg) und gehen mit
 * zufälligen, ausgeglichenen Halbzügen weiter. Die Enden bleiben so verschieden; gemeinsame Anfänge sind bei Eröffnungen unvermeidlich.
 * Linien mit bereits vorhandener Endstellung (Zugumstellung) zählen nicht.
 */
export function buildBook(seed: number, n: number): string[][] {
  const base = baseLines();
  const rnd = mulberry32(mixSeed(seed, 0xb00c));
  for (let i = base.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [base[i], base[j]] = [base[j], base[i]]; }
  const out: string[][] = [];
  const seen = new Set<string>(), ends = new Set<string>();
  for (let round = 0; out.length < n && round < 30; round++) {
    for (const line of base) {
      if (out.length >= n) break;
      const keep = Math.max(2, line.length - 2 * round);
      const l = round === 0 ? line : extend(line.slice(0, keep), line.length - keep + 2, rnd);
      const fin = applyLine(l);
      if (round > 0 && (l.length < 4 || !fin || Math.abs(evaluate(fin)) >= 80)) continue; // Abbruch in extend() lässt gekürzten Präfix zurück
      const key = l.join(' '), end = posKey(fin!);
      if (seen.has(key) || ends.has(end)) continue;
      seen.add(key); ends.add(end); out.push(l);
    }
  }
  // ponytail: Notfall nach 30 Runden (Buch praktisch unbegrenzt groß): Linien wiederholen statt abbrechen
  for (let i = 0; out.length < n; i++) out.push(out[i % Math.max(1, out.length)] ?? []);
  return out;
}

// ---------- Loadouts ----------

const KINDS: Kind[] = ['p', 'n', 'b', 'r'];
const pick = <T>(xs: readonly T[], rnd: () => number): T => xs[Math.floor(rnd() * xs.length)];

/** Übrige Slots für ein Partiepaar: gleich für beide Seiten, Evolution und Held nie auf derselben Figur. */
export function fillOthers(slot: Slot, a: Card, b: Card, rnd: () => number): [Loadout, Loadout] {
  const base: Loadout = { evo: null, hero: null, champ: pick(['k', 'q'] as const, rnd) };
  if (slot === 'evo') base.hero = pick(KINDS.filter((k) => k !== a && k !== b), rnd);
  if (slot === 'hero') base.evo = pick(KINDS.filter((k) => k !== a && k !== b), rnd);
  if (slot === 'champ') {
    base.evo = pick(KINDS, rnd);
    base.hero = pick(KINDS.filter((k) => k !== base.evo), rnd);
  }
  return [{ ...base, [slot]: a }, { ...base, [slot]: b }];
}

/** Zufälliges vollständiges Loadout (Evolution und Held auf verschiedenen Figuren). */
export function randomLoadout(rnd: () => number): Loadout {
  const evo = pick(KINDS, rnd);
  return { evo, hero: pick(KINDS.filter((k) => k !== evo), rnd), champ: pick(['k', 'q'] as const, rnd) };
}

/**
 * Draft-Näherung: die echten Draft-Regeln aus src/lib/modes.ts (je ein Bann, Reverse-Snake), aber mit zufälligen Bans und Picks.
 * Die Pickreihenfolge wirkt dadurch nur über die Verfügbarkeit, nicht über kluge Wahl.
 */
export function randomDraft(rnd: () => number): Record<Color, Loadout> {
  let d = createDraft();
  const slots: DraftSlot[] = ['evo', 'hero', 'champ'];
  const kindsOf = (s: DraftSlot): Kind[] => (s === 'champ' ? ['k', 'q'] : KINDS);
  for (let guard = 0; !isDraftComplete(d) && guard < 20; guard++) {
    const ban = d.steps[d.step].phase === 'ban';
    const ok = (s: DraftSlot, k: Kind) => (ban ? canDraftBan(d, s, k) : canDraftPick(d, s, k));
    let slot: DraftSlot, kind: Kind;
    if (ban) { // gleichverteilt über alle Karten
      const all = slots.flatMap((s) => kindsOf(s).filter((k) => ok(s, k)).map((k) => [s, k] as const));
      if (!all.length) break;
      [slot, kind] = pick(all, rnd);
    } else { // erst ein offener Slot, dann eine Karte darin: jeder Slot wird gefüllt
      const open = slots.filter((s) => kindsOf(s).some((k) => ok(s, k)));
      if (!open.length) break;
      slot = pick(open, rnd);
      kind = pick(kindsOf(slot).filter((k) => ok(slot, k)), rnd);
    }
    d = (ban ? draftBan(d, slot, kind) : draftPick(d, slot, kind)) ?? d;
  }
  return draftLoadouts(d);
}

/**
 * Draft-Partien getrennt nach Anzugsvorteil und Wahlreihenfolge. Je Partie: Punkte für Weiß und ob der erste Draft-Platz Weiß spielte.
 * white = Punkte von Weiß, first = Punkte des ersten Draft-Platzes, firstAsWhite/firstAsBlack = Punkte des ersten Platzes je Farbe.
 * Sind beide Farben gleich oft vertreten, gilt white ≈ (firstAsWhite + (1 − firstAsBlack)) / 2 und first ≈ (firstAsWhite + firstAsBlack) / 2.
 */
export function splitDraft(games: readonly { scoreW: number; firstWhite: boolean }[]) {
  const acc = () => ({ pts: 0, n: 0 });
  const out = { white: acc(), first: acc(), firstAsWhite: acc(), firstAsBlack: acc() };
  for (const g of games) {
    const firstPts = g.firstWhite ? g.scoreW : 1 - g.scoreW;
    out.white.pts += g.scoreW; out.white.n++;
    out.first.pts += firstPts; out.first.n++;
    const cell = g.firstWhite ? out.firstAsWhite : out.firstAsBlack;
    cell.pts += firstPts; cell.n++;
  }
  return out;
}

/** Materialwert (Centipawn) der Figuren einer Seite minus der anderen, aus Sicht von Weiß. */
export function material(s: State): number {
  const V: Record<Kind, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  let m = 0;
  for (const p of s.board) if (p) m += p.c === 'w' ? V[p.k] : -V[p.k];
  return m;
}
