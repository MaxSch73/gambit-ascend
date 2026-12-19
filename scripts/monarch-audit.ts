// Prüfung der Monarch-Entscheidungen des Sim-Bots (Ticket #92), Bericht: docs/balance/*-monarch.md.
// Aufruf: node --no-warnings scripts/monarch-audit.ts [--games=60] [--seed=1] [--depth=4] [--strength=weak|strong] [--workers=7]
// Partien wie `npm run sim -- --slots=champ` (Bot ohne Haltewert, feste Tiefe): Monarch gegen „ohne“ und Kaiserin, übrige Slots
// zufällig und je Paar gleich, Farben getauscht. Jeder Zug der Monarch-Seite wird mit der Suche in Tiefe --depth nachgerechnet:
// Übereinstimmung (gleicher Zug) und Verlust in cp (Wert des besten gegen Wert des gewählten Zugs, beide Kinder mit Tiefe − 1),
// getrennt nach Monarch-Zügen und gewöhnlichen Zügen (je aus dem Schach und nicht). Dazu: Anteil der Einsätze aus dem Schach, mit Schlag, ruhig, und beim
// schwachen Bot, ob der Einsatz der beste Zug seiner Suche war oder erst die Zufallswahl (varietyCp) ihn brachte.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { newGame, play, inCheck, type State, type Action, type Color } from '../src/core/chess.ts';
import { pickBotMove, NEUTRAL_WEIGHTS, type BotLevel } from '../src/lib/bot.ts';
import { mulberry32, mixSeed, buildBook, fillOthers, type Card } from './sim-lib.ts';

const NO_HOLD = { ...NEUTRAL_WEIGHTS, hero: 0, champ: 0 }; // wie balance-sim ohne --hold
const STRENGTHS: Record<string, { level: BotLevel; depth: number }> = { weak: { level: 1, depth: 1 }, strong: { level: 2, depth: 3 } };
const CAP = 1000; // Verlust je Zug höchstens 10 Bauern, sonst dominieren Mattwerte das Mittel

interface Job { g: number; opp: Card }
interface Rec { champ: boolean; check: boolean; kind: 'check' | 'capture' | 'quiet' | ''; agree: boolean; loss: number; top: boolean; deepChamp: boolean }
interface Data { seed: number; depth: number; strength: string; maxPlies: number; book: string[][]; jobs: Job[] }

const key = (a: Action) => JSON.stringify([a.t, 'from' in a ? a.from : -1, 'to' in a ? a.to : -1, 'promo' in a ? a.promo ?? '' : '', 'target' in a ? a.target ?? -1 : -1]);
const sq = (n: string) => n.charCodeAt(0) - 97 + (Number(n[1]) - 1) * 8;

/** Wert eines Zugs aus Sicht des Ziehenden: Suche im Kind mit Tiefe d (Partieende exakt). */
function valueOf(s: State, a: Action, d: number): number {
  const c = play(s, a)!;
  const sg = s.turn === 'w' ? 1 : -1;
  if (c.result) return c.result.winner === null ? 0 : c.result.winner === s.turn ? CAP : -CAP;
  const r = pickBotMove(c, 2, { timeBudgetMs: 1e9, maxDepth: d, weights: NO_HOLD });
  return Math.max(-CAP, Math.min(CAP, sg * (r ? r.score : 0)));
}

function runGame(job: Job, d: Data): Rec[] {
  const { level, depth } = STRENGTHS[d.strength];
  const pairSeed = mixSeed(d.seed, job.g >> 1, (job.opp ?? '-').charCodeAt(0));
  const [la, lb] = fillOthers('champ', 'k', job.opp, mulberry32(pairSeed));
  const mon: Color = (job.g & 1) === 0 ? 'w' : 'b';
  let s: State = mon === 'w' ? newGame(la, lb) : newGame(lb, la);
  for (const mv of d.book[(job.g >> 1) % d.book.length]) s = play(s, { t: 'move', from: sq(mv.slice(0, 2)), to: sq(mv.slice(2, 4)), promo: mv[4] as never })!;
  const out: Rec[] = [];
  while (!s.result && s.ply < d.maxPlies) {
    const seed = (pairSeed + job.g ^ Math.imul(s.ply + 17, 1597334677)) >>> 0;
    const res = pickBotMove(s, level, { timeBudgetMs: 1e9, maxDepth: depth, weights: NO_HOLD, seed });
    if (!res) break;
    if (s.turn === mon) {
      const a = res.action;
      const champ = a.t === 'champ', check = inCheck(s, s.turn);
      const kind = !champ ? '' : check ? 'check' : s.board[a.to] ? 'capture' : 'quiet';
      const top = key(pickBotMove(s, level, { timeBudgetMs: 1e9, maxDepth: depth, weights: NO_HOLD, varietyCp: 0 })!.action) === key(a);
      const deep = pickBotMove(s, 2, { timeBudgetMs: 1e9, maxDepth: d.depth, weights: NO_HOLD })!.action;
      const agree = key(deep) === key(a);
      const loss = agree ? 0 : Math.max(0, valueOf(s, deep, d.depth - 1) - valueOf(s, a, d.depth - 1));
      out.push({ champ, check, kind, agree, loss, top, deepChamp: deep.t === 'champ' });
    }
    s = play(s, res.action)!;
  }
  return out;
}

if (!isMainThread) {
  const d = workerData as Data;
  parentPort!.postMessage(d.jobs.flatMap((j) => runGame(j, d)));
} else {
  const arg = (k: string, v: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? v;
  const games = Number(arg('games', '60')), seed = Number(arg('seed', '1')), depth = Number(arg('depth', '4'));
  const strength = arg('strength', 'weak'), workers = Number(arg('workers', '7')), maxPlies = 240;
  if (!STRENGTHS[strength] || games % 4 || !(depth >= 2)) throw new Error('--strength=weak|strong, --games durch 4 teilbar, --depth ab 2');
  const book = buildBook(seed, games / 2);
  const jobs: Job[] = [];
  for (let g = 0; g < games / 2; g++) jobs.push({ g, opp: null }, { g, opp: 'q' });
  const parts: Job[][] = Array.from({ length: workers }, () => []);
  jobs.forEach((j, i) => parts[i % workers].push(j));
  const t0 = performance.now();
  const all = (await Promise.all(parts.map((p) => new Promise<Rec[]>((res, rej) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { seed, depth, strength, maxPlies, book, jobs: p } satisfies Data });
    w.on('message', res); w.on('error', rej);
  })))).flat();
  const pct = (n: number, m: number) => (m ? `${Math.round((100 * n) / m)} %` : '–');
  const row = (name: string, rs: Rec[]) => {
    const n = rs.length, ag = rs.filter((r) => r.agree).length;
    const loss = n ? (rs.reduce((x, r) => x + r.loss, 0) / n).toFixed(0) : '–';
    const big = rs.filter((r) => r.loss >= 100).length;
    console.log(`| ${name} | ${n} | ${pct(ag, n)} (${ag}) | ${loss} | ${pct(big, n)} (${big}) | ${pct(rs.filter((r) => r.top).length, n)} |`);
  };
  const mon = all.filter((r) => r.champ), ord = all.filter((r) => !r.champ);
  console.log(`Partien: ${games} (${strength}, Prüftiefe ${depth}), seed=${seed}, Dauer ${((performance.now() - t0) / 1000).toFixed(0)} s.\n`);
  console.log('| Züge der Monarch-Seite | Anzahl | gleich wie Prüfsuche | Ø Verlust cp | Verlust ≥ 100 cp | bester Zug der eigenen Suche (ohne Zufallswahl) |');
  console.log('| --- | ---: | ---: | ---: | ---: | ---: |');
  row('Monarch-Einsätze', mon);
  row('… aus dem Schach', mon.filter((r) => r.kind === 'check'));
  row('… mit Schlag', mon.filter((r) => r.kind === 'capture'));
  row('… ruhig (kein Schach, kein Schlag)', mon.filter((r) => r.kind === 'quiet'));
  row('gewöhnliche Züge', ord);
  row('… aus dem Schach', ord.filter((r) => r.check));
  row('… nicht im Schach', ord.filter((r) => !r.check));
  const want = all.filter((r) => r.deepChamp).length, miss = all.filter((r) => r.deepChamp && !r.champ).length;
  console.log(`\nAnteil aus dem Schach: ${pct(mon.filter((r) => r.kind === 'check').length, mon.length)}. Prüfsuche will gleiten: ${want}-mal, davon gleitet der Bot nicht: ${miss}.`);
}
