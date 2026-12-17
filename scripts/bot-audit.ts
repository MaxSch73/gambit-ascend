// Prüfung der Bot-Stärke und des Karteneinsatzes (Ticket #88), Bericht: docs/balance/*-bots.md.
// Aufruf: node --no-warnings scripts/bot-audit.ts [--games=20] [--seed=1] [--workers=10] [--max-plies=240] [--raw=datei.json]
// Rundenturnier aller Bots aus src/lib/bots.ts mit echten Einstellungen (Zeitbudget, Tiefe, Gewichte), Partie wie `npm run sim -- --bots`
// (gleiche Eröffnungen und Loadouts je Paar, Farben getauscht), zusätzlich Zählung von Karteneinsatz, Zeitüberschreitung und Hängern.
// Wertung: Glicko-2 (src/core/glicko.ts) gegen die Soll-Werte aus bots.ts (RD = BOT_RD), dazu Elo-Fit (Bradley-Terry, Kasimir verankert).
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { newGame, play, evolved, type State, type Color } from '../src/core/chess.ts';
import { evaluate, pickBotMove } from '../src/lib/bot.ts';
import { BOTS, botById, botOptions } from '../src/lib/bots.ts';
import { BOT_RD } from '../src/lib/botRating.ts';
import { newPlayer, update } from '../src/core/glicko.ts';
import { mulberry32, mixSeed, fmtW, buildBook, randomLoadout } from './sim-lib.ts';

interface Job { a: string; b: string; g: number }
interface Side { hero: number; champ: number; evos: number; moves: number; ms: number; maxMs: number; over: number }
interface Game { a: string; b: string; scoreA: number; reason: string; plies: number; sa: Side; sb: Side; hang: string | null; lo: string }
interface Data { seed: number; maxPlies: number; book: string[][]; jobs: Job[] }

const sq = (n: string) => n.charCodeAt(0) - 97 + (Number(n[1]) - 1) * 8;
const hash = (t: string) => [...t].reduce((x, c) => Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const blank = (): Side => ({ hero: 0, champ: 0, evos: 0, moves: 0, ms: 0, maxMs: 0, over: 0 });

function runGame(job: Job, d: Data): Game {
  const rnd = mulberry32(mixSeed(d.seed, job.g >> 1, hash(job.a), hash(job.b)));
  const lo = randomLoadout(rnd);
  const aWhite = (job.g & 1) === 0;
  let s: State = newGame(lo, lo);
  for (const mv of d.book[(job.g >> 1) % d.book.length]) s = play(s, { t: 'move', from: sq(mv.slice(0, 2)), to: sq(mv.slice(2, 4)), promo: mv[4] as never })!;
  const side = { a: blank(), b: blank() };
  const seen = new Set<number>();
  let hang: string | null = null;
  while (!s.result && s.ply < d.maxPlies) {
    const isA = (s.turn === 'w') === aWhite;
    const bot = botById(isA ? job.a : job.b), sd = isA ? side.a : side.b;
    const t0 = performance.now();
    const res = pickBotMove(s, bot.level, { ...botOptions(bot), seed: (d.seed + job.g * 977 + s.ply * 131) >>> 0 });
    const ms = performance.now() - t0;
    sd.moves++; sd.ms += ms; sd.maxMs = Math.max(sd.maxMs, ms);
    if (ms > bot.search.budgetMs * 2 + 200) sd.over++;
    if (!res) { hang = `${bot.id}: kein Zug bei ply ${s.ply}`; break; }
    const next = play(s, res.action);
    if (!next) { hang = `${bot.id}: unzulässiger Zug ${JSON.stringify(res.action)} bei ply ${s.ply}`; break; }
    if (res.action.t === 'hero') sd.hero++;
    if (res.action.t === 'champ') sd.champ++;
    s = next;
    for (const p of s.board) if (p && !seen.has(p.id) && evolved(s, p)) { seen.add(p.id); ((p.c === 'w') === aWhite ? side.a : side.b).evos++; }
  }
  let winner: Color | null = s.result ? s.result.winner : null;
  let reason: string = s.result ? s.result.reason : 'limit';
  if (!s.result && !hang) {
    const ev = evaluate(s);
    if (Math.abs(ev) >= 250) { winner = ev > 0 ? 'w' : 'b'; reason = 'limit-eval'; }
  }
  if (hang) { winner = null; reason = 'hang'; }
  const aColor: Color = aWhite ? 'w' : 'b';
  return { a: job.a, b: job.b, scoreA: winner === null ? 0.5 : winner === aColor ? 1 : 0, reason, plies: s.ply, sa: side.a, sb: side.b, hang, lo: `${lo.evo}${lo.hero}${lo.champ}` };
}

if (!isMainThread) {
  const d = workerData as Data;
  parentPort!.postMessage(d.jobs.map((j) => runGame(j, d)));
} else {
  const arg = (k: string, v: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? v;
  const games = Number(arg('games', '20')), seed = Number(arg('seed', '1')), workers = Number(arg('workers', '10')), maxPlies = Number(arg('max-plies', '240'));
  const book = buildBook(seed, games / 2);
  const jobs: Job[] = [];
  for (let i = 0; i < BOTS.length; i++) for (let j = i + 1; j < BOTS.length; j++) for (let g = 0; g < games; g++) jobs.push({ a: BOTS[i].id, b: BOTS[j].id, g });
  // Reihum verteilen: jeder Worker bekommt von jeder Paarung etwas, die Last ist gleichmäßig
  const parts: Job[][] = Array.from({ length: workers }, () => []);
  jobs.forEach((j, i) => parts[i % workers].push(j));
  const t0 = performance.now();
  const all = (await Promise.all(parts.map((p) => new Promise<Game[]>((res, rej) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { seed, maxPlies, book, jobs: p } satisfies Data });
    w.on('message', res); w.on('error', rej);
  })))).flat();
  const raw = arg('raw', '');
  if (raw) writeFileSync(raw, JSON.stringify(all));
  const P = (s = '') => console.log(s);
  const ids = BOTS.map((b) => b.id as string);
  const sum = (xs: number[]) => xs.reduce((x, y) => x + y, 0);

  // Elo-Fit (wie balance-sim --bots): Bradley-Terry, Kasimir = 1300, je Paarung ein gedachtes Remis
  const fit = (): Record<string, number> => {
    const r: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
    const gs = [...all, ...ids.flatMap((a, i) => ids.slice(i + 1).map((b) => ({ a, b, scoreA: 0.5 })))];
    for (let it = 0; it < 4000; it++) {
      const gr: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
      for (const g of gs) { const e = 1 / (1 + 10 ** ((r[g.b] - r[g.a]) / 400)); gr[g.a] += g.scoreA - e; gr[g.b] -= g.scoreA - e; }
      for (const id of ids) r[id] += 2 * gr[id];
    }
    const sh = 1300 - r.kasimir;
    return Object.fromEntries(ids.map((id) => [id, Math.round(r[id] + sh)]));
  };
  const elo = fit();
  // Glicko-2: eine Wertungsperiode je Bot, alle seine Partien gegen die Soll-Werte der Gegner (feste RD)
  const gl = (id: string) => {
    const rs = all.flatMap((g) => g.a === id ? [{ rating: botById(g.b).elo, rd: BOT_RD, score: g.scoreA }] : g.b === id ? [{ rating: botById(g.a).elo, rd: BOT_RD, score: 1 - g.scoreA }] : []);
    return update({ ...newPlayer(), rating: botById(id).elo }, rs);
  };

  P(`Partien: ${all.length}, Dauer ${((performance.now() - t0) / 1000).toFixed(0)} s, seed=${seed}, games=${games} je Paarung, max-plies=${maxPlies}, workers=${workers}.\n`);
  P('## Stärke\n');
  P(`| Bot | Soll (bots.ts) | Glicko-2 (gegen Soll der Gegner) | ±RD | Elo-Fit (Kasimir 1300) | Δ Glicko | Punkte % (95 %) |`);
  P('| --- | ---: | ---: | ---: | ---: | ---: | --- |');
  for (const id of ids) {
    const sc = all.flatMap((g) => g.a === id ? [g.scoreA] : g.b === id ? [1 - g.scoreA] : []);
    const x = gl(id);
    P(`| ${botById(id).name} | ${botById(id).elo} | ${Math.round(x.rating)} | ${Math.round(x.rd)} | ${elo[id]} | ${Math.round(x.rating - botById(id).elo)} | ${fmtW(sum(sc), sc.length)} |`);
  }
  P('\n## Paarungen (Punkte der Zeilen-Bots in %, Wilson 95 %)\n');
  P(`| Bot | ${ids.join(' | ')} |`); P(`| --- |${ids.map(() => ' ---: |').join('')}`);
  for (const x of ids) P(`| ${botById(x).name} | ${ids.map((y) => { if (x === y) return '—'; const c = all.flatMap((g) => g.a === x && g.b === y ? [g.scoreA] : g.a === y && g.b === x ? [1 - g.scoreA] : []); return fmtW(sum(c), c.length); }).join(' | ')} |`);

  P('\n## Karteneinsatz und Hänger je Bot\n');
  P('Je Partie hat jede Seite Evolution, Held und Champion (gleiche Loadouts beider Seiten). Einsatzquote = Anteil der Partien mit mindestens einem Einsatz. Ø Aktionen = Mittel über alle Partien des Bots.\n');
  P('| Bot | Partien | Ø Halbzüge | Held-Quote | Ø Held | Champ-Quote | Ø Champ | Evo-Quote | Ø Evo | Ø ms/Zug | max ms | Überschreitungen | Hänger | Zuglimit |');
  P('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const id of ids) {
    const mine = all.filter((g) => g.a === id || g.b === id);
    const ss = mine.map((g) => (g.a === id ? g.sa : g.sb));
    const n = mine.length, pc = (f: (s: Side) => number) => `${Math.round(100 * ss.filter((s) => f(s) > 0).length / n)} %`;
    const avg = (f: (s: Side) => number) => (sum(ss.map(f)) / n).toFixed(2);
    P(`| ${botById(id).name} | ${n} | ${(sum(mine.map((g) => g.plies)) / n).toFixed(0)} | ${pc((s) => s.hero)} | ${avg((s) => s.hero)} | ${pc((s) => s.champ)} | ${avg((s) => s.champ)} | ${pc((s) => s.evos)} | ${avg((s) => s.evos)} | ${(sum(ss.map((s) => s.ms)) / sum(ss.map((s) => s.moves))).toFixed(0)} | ${Math.round(Math.max(...ss.map((s) => s.maxMs)))} | ${sum(ss.map((s) => s.over))} | ${mine.filter((g) => g.hang).length} | ${mine.filter((g) => g.reason === 'limit' || g.reason === 'limit-eval').length} |`);
  }
  const hangs = all.filter((g) => g.hang);
  P(`\nHänger (kein Zug oder unzulässiger Zug): ${hangs.length}${hangs.length ? '\n' + hangs.slice(0, 10).map((g) => `- ${g.a} vs ${g.b}, Partie ${g.lo}: ${g.hang}`).join('\n') : ''}`);
  const rs = new Map<string, number>(); for (const g of all) rs.set(g.reason, (rs.get(g.reason) ?? 0) + 1);
  P(`Enden: ${[...rs].map(([k, v]) => `${k} ${v}`).join(', ')}.`);
}
