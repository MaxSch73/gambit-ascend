// Balance-Simulation für Gambit Ascend: Bot gegen Bot, Karte gegen Karte, parallel in Worker-Threads.
//
//   npm run sim -- [--games=32] [--strengths=weak,strong] [--slots=evo,hero,champ] [--workers=N] [--max-plies=160] [--seed=1]
//
// Pro Slot (Evolution, Held, Champion) spielt jede Karte (plus „ohne“ als Referenz) gegen jede andere.
// Die übrigen Slots sind auf beiden Seiten gleich und wechseln je Partiepaar, damit nur der getestete Slot zählt.
// Startvarianz kommt aus einem kleinen Eröffnungsbuch; jede Eröffnung wird mit vertauschten Farben gespielt.
// Der Bot sucht mit fester Tiefe statt Zeitbudget: Ergebnisse sind reproduzierbar, egal wie ausgelastet der Rechner ist.

import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import {
  newGame, play, evolved, EVOS, HEROES, CHAMPS,
  type State, type Loadout, type Color, type Kind,
} from '../src/core/chess.ts';
import { evaluate, pickBotMove, type BotLevel } from '../src/lib/bot.ts';

type Slot = 'evo' | 'hero' | 'champ';
type Card = Kind | null;

const STRENGTHS: Record<string, { level: BotLevel; depth: number }> = {
  weak: { level: 1, depth: 1 },   // Einsteiger: 1 Halbzug, zufällige Wahl unter fast gleich guten Zügen
  mid: { level: 2, depth: 2 },
  strong: { level: 2, depth: 3 },
};

const OPTIONS: Record<Slot, Card[]> = {
  evo: [null, 'p', 'n', 'b', 'r'],
  hero: [null, 'p', 'n', 'b', 'r'],
  champ: [null, 'k', 'q'],
};

// Kurze Standard-Eröffnungen (4 Halbzüge), damit die Partien nicht alle gleich beginnen.
const BOOK = [
  'e2e4 e7e5 g1f3 b8c6', 'e2e4 c7c5 g1f3 d7d6', 'e2e4 e7e6 d2d4 d7d5', 'e2e4 c7c6 d2d4 d7d5',
  'd2d4 d7d5 c2c4 e7e6', 'd2d4 g8f6 c2c4 g7g6', 'd2d4 g8f6 c2c4 e7e6', 'c2c4 e7e5 b1c3 g8f6',
  'g1f3 d7d5 g2g3 g8f6', 'e2e4 e7e5 f1c4 g8f6', 'd2d4 d7d5 c1f4 g8f6', 'e2e4 d7d5 e4d5 d8d5',
  'e2e4 g7g6 d2d4 f8g7', 'd2d4 f7f5 g1f3 g8f6', 'b2b3 e7e5 c1b2 b8c6', 'e2e4 e7e5 b1c3 g8f6',
];

interface Job { strength: string; slot: Slot; a: Card; b: Card; g: number; seed: number; maxPlies: number }
interface Result {
  job: Job;
  scoreA: number; // 1 / 0.5 / 0 aus Sicht von Karte a
  plies: number;
  reason: string;
  aWhite: boolean;
  use: Record<'a' | 'b', number>; // Held benutzt (0/1), Champion-Einsätze bzw. Evolutionen freigeschaltet
}

const sqOf = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Übrige Slots für ein Partiepaar: gleich für beide Seiten, Evolution und Held nie auf derselben Figur. */
function fillOthers(slot: Slot, a: Card, b: Card, rnd: () => number): [Loadout, Loadout] {
  const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const kinds: Kind[] = ['p', 'n', 'b', 'r'];
  const base: Loadout = { evo: null, hero: null, champ: pick(['k', 'q'] as const) };
  if (slot === 'evo') base.hero = pick(kinds.filter((k) => k !== a && k !== b));
  if (slot === 'hero') base.evo = pick(kinds.filter((k) => k !== a && k !== b));
  if (slot === 'champ') {
    base.evo = pick(kinds);
    base.hero = pick(kinds.filter((k) => k !== base.evo));
  }
  return [{ ...base, [slot]: a }, { ...base, [slot]: b }];
}

function runJob(job: Job): Result {
  const { level, depth } = STRENGTHS[job.strength];
  // Beide Partien eines Paars (g, g+1) teilen Eröffnung und übrige Slots, nur die Farben wechseln.
  const pairSeed = (job.seed * 1000003 + (job.g >> 1) * 7919 + job.slot.length * 31 + String(job.a).charCodeAt(0) * 131 + String(job.b).charCodeAt(0)) >>> 0;
  const [la, lb] = fillOthers(job.slot, job.a, job.b, mulberry32(pairSeed));
  const aWhite = (job.g & 1) === 0;
  let s: State = aWhite ? newGame(la, lb) : newGame(lb, la);
  for (const mv of BOOK[(job.g >> 1) % BOOK.length].split(' ')) s = play(s, { t: 'move', from: sqOf(mv.slice(0, 2)), to: sqOf(mv.slice(2, 4)) })!;

  const use: Record<Color, number> = { w: 0, b: 0 };
  const seen = new Set<number>();
  while (!s.result && s.ply < job.maxPlies) {
    const res = pickBotMove(s, level, { timeBudgetMs: 1e9, maxDepth: depth, seed: (pairSeed + job.g ^ Math.imul(s.ply + 17, 1597334677)) >>> 0 });
    if (!res) break;
    const mover = s.turn;
    if (job.slot === 'hero' && res.action.t === 'hero') use[mover] = 1;
    if (job.slot === 'champ' && res.action.t === 'champ') use[mover]++;
    s = play(s, res.action)!;
    if (job.slot === 'evo') {
      for (const p of s.board) if (p && !seen.has(p.id) && evolved(s, p)) { seen.add(p.id); use[p.c]++; }
    }
  }
  let winner: Color | null = s.result ? s.result.winner : null;
  let reason = s.result ? s.result.reason : 'Zuglimit Remis';
  if (!s.result) {
    // ponytail: Abbruch nach Zuglimit mit grober Bewertung (≥ 2,5 Bauern), echte Endspielsuche wäre genauer
    const ev = evaluate(s);
    if (Math.abs(ev) >= 250) { winner = ev > 0 ? 'w' : 'b'; reason = 'Zuglimit Wertung'; }
  }
  const aColor: Color = aWhite ? 'w' : 'b';
  const scoreA = winner === null ? 0.5 : winner === aColor ? 1 : 0;
  return { job, scoreA, plies: s.ply, reason, aWhite, use: { a: use[aColor], b: use[aColor === 'w' ? 'b' : 'w'] } };
}

// ---------- Auswertung ----------

const label = (slot: Slot, c: Card) => {
  if (c === null) return 'ohne';
  if (slot === 'evo') return EVOS[c]!.name;
  if (slot === 'hero') return HEROES[c]!.name;
  return CHAMPS[c as 'k' | 'q'].name;
};

/** Mittelwert und 95-%-Intervall (Normalnäherung über die Einzelergebnisse 0 / 0,5 / 1). */
function ci(xs: number[]): { m: number; h: number } {
  const n = xs.length;
  if (!n) return { m: NaN, h: NaN };
  const m = xs.reduce((s, x) => s + x, 0) / n;
  const v = n > 1 ? xs.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1) : 0.25;
  return { m, h: 1.96 * Math.sqrt(v / n) };
}
const fmt = ({ m, h }: { m: number; h: number }) => `${(m * 100).toFixed(0)}±${(h * 100).toFixed(0)}`;

function report(results: Result[], strengths: string[], slots: Slot[], elapsed: number): void {
  const total = results.length;
  const white = results.filter((r) => (r.aWhite ? r.scoreA : 1 - r.scoreA) === 1).length;
  const black = results.filter((r) => (r.aWhite ? r.scoreA : 1 - r.scoreA) === 0).length;
  const reasons = new Map<string, number>();
  for (const r of results) reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1);
  console.log('# Gambit Ascend: Balance-Simulation\n');
  console.log(`Partien: ${total}, Dauer ${elapsed.toFixed(0)} s. Weiß gewinnt ${white}, Schwarz ${black}, Remis ${total - white - black}.`);
  console.log(`Enden: ${[...reasons].sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join(', ')}.`);
  console.log('Matrix: Punkte der Zeilenkarte gegen die Spaltenkarte in % (Sieg 1, Remis ½), ±95-%-Intervall.\n');

  for (const st of strengths) {
    for (const slot of slots) {
      const rs = results.filter((r) => r.job.strength === st && r.job.slot === slot);
      if (!rs.length) continue;
      const opts = OPTIONS[slot];
      const cell = (x: Card, y: Card) => rs.flatMap((r) =>
        r.job.a === x && r.job.b === y ? [r.scoreA] : r.job.a === y && r.job.b === x ? [1 - r.scoreA] : []);
      const plies = rs.reduce((s, r) => s + r.plies, 0) / rs.length;
      console.log(`## ${slot} · Bot ${st} (Tiefe ${STRENGTHS[st].depth}) · ${rs.length} Partien · Ø ${plies.toFixed(0)} Halbzüge\n`);
      console.log(`| Karte | ${opts.map((o) => label(slot, o)).join(' | ')} | **gesamt** | Nutzung/Partie | mit Nutzung | ohne Nutzung |`);
      console.log(`| --- |${opts.map(() => ' ---: |').join('')} ---: | ---: | ---: | ---: |`);
      for (const x of opts) {
        const row = opts.map((y) => (x === y ? '—' : fmt(ci(cell(x, y)))));
        const all = opts.flatMap((y) => (x === y ? [] : cell(x, y)));
        // Partien dieser Karte (gegen alle anderen) als [Nutzung, Punkte]
        const games = rs.flatMap((r) => (r.job.a === x ? [[r.use.a, r.scoreA]] : r.job.b === x ? [[r.use.b, 1 - r.scoreA]] : []));
        const u = x === null ? '—' : (games.reduce((s, g) => s + g[0], 0) / games.length).toFixed(2);
        const split = (used: boolean) => {
          const xs = games.filter((g) => (g[0] > 0) === used).map((g) => g[1]);
          return x === null || !xs.length ? '—' : `${fmt(ci(xs))} (${xs.length})`;
        };
        console.log(`| ${label(slot, x)} | ${row.join(' | ')} | **${fmt(ci(all))}** | ${u} | ${split(true)} | ${split(false)} |`);
      }
      console.log('');
    }
  }
}

// ---------- Ablauf ----------

if (!isMainThread) {
  const jobs = workerData as Job[];
  parentPort!.postMessage(jobs.map(runJob));
} else {
  const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
  const games = Math.max(2, Number(arg('games', '32')) & ~1);
  const strengths = arg('strengths', 'weak,strong').split(',').filter((s) => s in STRENGTHS);
  const slots = arg('slots', 'evo,hero,champ').split(',').filter((s): s is Slot => s in OPTIONS);
  const workers = Math.max(1, Number(arg('workers', String(Math.max(1, availableParallelism() - 1)))));
  const maxPlies = Number(arg('max-plies', '160'));
  const seed = Number(arg('seed', '1'));

  const jobs: Job[] = [];
  for (const strength of strengths) for (const slot of slots) {
    const o = OPTIONS[slot];
    for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length; j++) {
      for (let g = 0; g < games; g++) jobs.push({ strength, slot, a: o[i], b: o[j], g, seed, maxPlies });
    }
  }
  const t0 = performance.now();
  const chunks: Job[][] = Array.from({ length: Math.min(workers, jobs.length) }, () => []);
  jobs.forEach((j, i) => chunks[i % chunks.length].push(j)); // reihum, damit alle Worker ähnlich lange rechnen
  console.error(`${jobs.length} Partien auf ${chunks.length} Worker …`);
  const parts = await Promise.all(chunks.map((c) => new Promise<Result[]>((res, rej) => {
    const w = new Worker(new URL(import.meta.url), { workerData: c });
    w.once('message', res);
    w.once('error', rej);
  })));
  report(parts.flat(), strengths, slots, (performance.now() - t0) / 1000);
}
