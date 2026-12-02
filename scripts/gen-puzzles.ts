// Rätsel-Generator: Bot spielt gegen Bot, gesucht werden Stellungen mit genau einem klar besten Zug,
// der eine Karte nutzt (Held, Champion oder Evolutionszug). Ausgabe: eine JSON-Zeile pro Rätsel.
//
//   node --no-warnings scripts/gen-puzzles.ts --games=20 --seed=1 > out.jsonl
//
// Danach mit `--merge a.jsonl b.jsonl …` zu src/lib/rushPuzzles.data.ts zusammenführen.

import { readFileSync, writeFileSync } from 'node:fs';
import { newGame, play, legalActions, type Action, type Kind, type Loadout, type State } from '../src/core/chess.ts';
import { evaluate, pickBotMove } from '../src/lib/bot.ts';
import { isEvoMove } from '../src/lib/ui.ts';
import type { PuzzleSetup } from '../src/lib/puzzles.ts';

const arg = (k: string, d: number) => Number(process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d);

const GAP = 200; // bester Zug mindestens 2 Bauern besser als der zweitbeste
const MIN_WIN = 150; // und danach klar vorn
const DEPTH = 3;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Wert eines Zuges aus Sicht des Ziehenden: Gegner sucht danach mit fester Tiefe. */
function value(s: State, a: Action): number {
  const n = play(s, a)!;
  if (n.result) return n.result.winner === null ? 0 : n.result.winner === s.turn ? 30000 : -30000;
  const r = pickBotMove(n, 2, { timeBudgetMs: 1e9, maxDepth: DEPTH - 1 });
  return r ? -r.score : 0;
}

/** Karte, um die es im Rätsel geht, oder null, wenn der Zug keine Karte nutzt. */
function cardOf(s: State, a: Action): { slot: 'evo' | 'hero' | 'champ'; kind: Kind } | null {
  if (a.t === 'resign') return null;
  const k = s.board[a.from]!.k;
  if (a.t === 'hero') return { slot: 'hero', kind: k };
  if (a.t === 'champ') return { slot: 'champ', kind: k };
  if (isEvoMove(s, a)) return { slot: 'evo', kind: k };
  return null;
}

function toSetup(s: State): PuzzleSetup {
  // IDs werden beim Aufbau neu vergeben (Reihenfolge der Felder), Schilde und Versteinerungen ziehen mit.
  const ids = new Map<number, number>();
  const pieces: PuzzleSetup['pieces'] = [];
  s.board.forEach((p, sq) => {
    if (!p) return;
    ids.set(p.id, pieces.length + 1);
    pieces.push({ sq, c: p.c, k: p.k, ...(p.charge ? { charge: p.charge } : {}), ...(p.visited?.length ? { visited: [...p.visited] } : {}) });
  });
  const timed = (xs: State['shield']) => xs.filter((x) => x.until > s.ply && ids.has(x.id)).map((x) => ({ id: ids.get(x.id)!, until: x.until }));
  return {
    pieces, turn: s.turn, ply: s.ply, loadout: s.loadout, castle: s.castle, ep: s.ep,
    heroUsed: s.heroUsed, champReady: s.champReady, queenLimit: s.queenLimit,
    shield: timed(s.shield), frozen: timed(s.frozen),
  };
}

function randomLoadout(rnd: () => number): Loadout {
  const kinds: Kind[] = ['p', 'n', 'b', 'r'];
  const evo = kinds[Math.floor(rnd() * 4)];
  const rest = kinds.filter((k) => k !== evo);
  return { evo, hero: rest[Math.floor(rnd() * 3)], champ: rnd() < 0.5 ? 'k' : 'q' };
}

function generate(games: number, seed: number) {
  for (let g = 0; g < games; g++) {
    const rnd = mulberry32(seed * 7919 + g);
    let s = newGame(randomLoadout(rnd), randomLoadout(rnd));
    let lastHit = -10;
    while (!s.result && s.ply < 140) {
      // Einsteiger-Bot macht Fehler, so entstehen Taktiken
      const mv = pickBotMove(s, 1, { timeBudgetMs: 1e9, seed: Math.floor(rnd() * 2 ** 31) });
      if (!mv) break;
      if (s.ply >= 12 && s.ply - lastHit > 6) {
        const quick = pickBotMove(s, 2, { timeBudgetMs: 1e9, maxDepth: DEPTH });
        const static0 = (s.turn === 'w' ? 1 : -1) * evaluate(s);
        // Nur Stellungen, in denen ein Zug klar etwas gewinnt (Material oder Matt)
        if (quick && quick.score >= MIN_WIN && quick.score - static0 >= GAP) {
          const scored = legalActions(s).filter((a) => a.t !== 'resign').map((a) => ({ a, v: value(s, a) })).sort((x, y) => y.v - x.v);
          const [best, second] = scored;
          if (best && best.v >= MIN_WIN && (!second || best.v - second.v >= GAP)) {
            const c = cardOf(s, best.a);
            console.log(JSON.stringify({ ...(c ?? {}), setup: toSetup(s), accept: [best.a], v: best.v }));
            lastHit = s.ply;
          }
        }
      }
      s = play(s, mv.action)!;
    }
  }
}

function merge(files: string[]) {
  const seen = new Set<string>();
  const out: unknown[] = [];
  for (const f of files) {
    for (const line of readFileSync(f, 'utf8').split('\n')) {
      if (!line.trim().startsWith('{')) continue;
      const p = JSON.parse(line);
      const key = JSON.stringify([p.setup.pieces, p.setup.turn]);
      if (seen.has(key)) continue;
      seen.add(key);
      delete p.v;
      out.push(p);
    }
  }
  writeFileSync('src/lib/rushPuzzles.data.ts',
    '// Generiert mit scripts/gen-puzzles.ts, nicht von Hand bearbeiten.\n' +
    "import type { GeneratedPuzzle } from './rushPuzzles.ts';\n\n" +
    `export const GENERATED: readonly GeneratedPuzzle[] = ${JSON.stringify(out)};\n`);
  console.log(`${out.length} Rätsel geschrieben.`);
}

const mi = process.argv.indexOf('--merge');
if (mi >= 0) merge(process.argv.slice(mi + 1));
else generate(arg('games', 10), arg('seed', 1));

