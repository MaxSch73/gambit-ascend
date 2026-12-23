// Rätsel-Generator: Bot spielt gegen Bot, gesucht werden Stellungen mit genau einem klar besten Zug
// (gern mit Held, Champion oder Evolutionszug). Jeder Fund muss zusätzlich `sound` bestehen: die Suche ohne Bot aus
// tests/solver.ts und einen klaren Abstand bei tieferer Bot-Suche. Ausgabe: eine JSON-Zeile pro Rätsel.
//
//   node --no-warnings scripts/gen-puzzles.ts --games=20 --seed=1 > out.jsonl
//
// Danach mit `--merge a.jsonl b.jsonl …` zu src/lib/rushPuzzles.data.ts zusammenführen. Die Datei selbst darf Eingabe sein,
// dann bleiben ihre Rätsel erhalten, soweit sie `sound` noch bestehen und `PER_COLOR` reicht.
// Das Tagesrätsel hängt an der Position: Ersatz an die Stelle des alten Rätsels setzen, sonst verschieben sich die folgenden.

import { readFileSync, writeFileSync } from 'node:fs';
import { newGame, play, legalActions, type Action, type Kind, type Loadout, type State } from '../src/core/chess.ts';
import { evaluate, pickBotMove } from '../src/lib/bot.ts';
import { isEvoMove } from '../src/lib/ui.ts';
import { buildPuzzleState, type PuzzleSetup } from '../src/lib/puzzles.ts';
import { FULL_DEPTH, MATED, actionValue, flaw } from '../tests/solver.ts';

const arg = (k: string, d: number) => Number(process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d);

const GAP = 200; // bester Zug mindestens 2 Bauern besser als der zweitbeste
const MIN_WIN = 150; // und danach klar vorn
const PER_COLOR = 55; // Obergrenze im Pool je Farbe, hält Bundle und Testlauf klein
const DEPTH = 3;
const CHECK_GAP = 100; // Abstand zum zweitbesten Zug bei der Gegenprobe

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** pickBotMove bewertet aus Sicht von Weiß. */
const sign = (s: State) => (s.turn === 'w' ? 1 : -1);

/** Wert eines Zuges aus Sicht des Ziehenden: Gegner sucht danach mit fester Tiefe. */
function value(s: State, a: Action, depth = DEPTH): number {
  const n = play(s, a)!;
  if (n.result) return n.result.winner === null ? 0 : n.result.winner === s.turn ? 30000 : -30000;
  const r = pickBotMove(n, 2, { timeBudgetMs: 1e9, maxDepth: depth - 1 });
  // ein späteres Matt zählt weniger als das sofortige
  return r ? Math.max(-29000, Math.min(29000, sign(s) * r.score)) : 0;
}

/** Hält die Lösung der tieferen Suche stand, und ist jeder andere Zug klar schlechter? */
function sound({ setup, accept }: { setup: PuzzleSetup; accept: Action[] }): boolean {
  const s = buildPuzzleState(setup); // geprüft wird die Stellung, die später gespielt wird (ohne Vorgeschichte)
  if (flaw(s, accept, FULL_DEPTH)) return false;
  if (accept.some((a) => actionValue(s, a, FULL_DEPTH) >= MATED)) return true; // schnellstes Matt, das prüft schon `flaw`
  const own = new Set(accept.map((a) => JSON.stringify(a)));
  const best = Math.min(...accept.map((a) => value(s, a, FULL_DEPTH)));
  return legalActions(s).every((a) => a.t === 'resign' || own.has(JSON.stringify(a)) || best - value(s, a, FULL_DEPTH) >= CHECK_GAP);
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
        const static0 = sign(s) * evaluate(s);
        const found = quick ? sign(s) * quick.score : 0;
        // Nur Stellungen, in denen ein Zug klar etwas gewinnt (Material oder Matt)
        if (quick && found >= MIN_WIN && found - static0 >= GAP) {
          const scored = legalActions(s).filter((a) => a.t !== 'resign').map((a) => ({ a, v: value(s, a) })).sort((x, y) => y.v - x.v);
          const [best, second] = scored;
          if (best && best.v >= MIN_WIN && (!second || best.v - second.v >= GAP)) {
            const setup = toSetup(s);
            if (sound({ setup, accept: [best.a] })) {
              console.log(JSON.stringify({ ...(cardOf(s, best.a) ?? {}), setup, accept: [best.a] }));
              lastHit = s.ply;
            }
          }
        }
      }
      s = play(s, mv.action)!;
    }
  }
}

/** Kennung aus der Stellung (FNV-1a): bleibt beim Neuerzeugen gleich und trifft nie eine andere. */
function id(key: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
  return 'pos-' + (h >>> 0).toString(36);
}

function merge(files: string[]) {
  const seen = new Set<string>();
  const out: { setup: PuzzleSetup }[] = [];
  for (const f of files) {
    for (const line of readFileSync(f, 'utf8').split('\n')) {
      if (!line.trim().startsWith('{')) continue;
      const p = JSON.parse(line.trim().replace(/,$/, ''));
      const key = JSON.stringify([p.setup.pieces, p.setup.turn]);
      if (seen.has(key)) continue;
      if (!sound(p)) continue;
      seen.add(key);
      out.push({ id: id(key), ...p });
    }
  }
  // gleich viele für beide Farben. Rätsel mit Karte sind selten und bleiben alle (soweit Platz ist),
  // der Rest wird mit gleichmäßig verteilten Taktiken ohne Karte aufgefüllt.
  const colors = (['w', 'b'] as const).map((c) => out.filter((p) => p.setup.turn === c));
  const n = Math.min(PER_COLOR, ...colors.map((x) => x.length));
  const spread = <T>(x: T[], k: number) => Array.from({ length: Math.min(k, x.length) }, (_, i) => x[Math.floor((i * x.length) / Math.min(k, x.length))]);
  const keep = new Set(colors.flatMap((x) => {
    const cards = spread(x.filter((p) => 'slot' in p), n);
    return [...cards, ...spread(x.filter((p) => !('slot' in p)), n - cards.length)];
  }));
  const balanced = out.filter((p) => keep.has(p));
  writeFileSync('src/lib/rushPuzzles.data.ts',
    '// Generiert mit scripts/gen-puzzles.ts, nicht von Hand bearbeiten.\n' +
    "import type { GeneratedPuzzle } from './rushPuzzles.ts';\n\n" +
    `export const GENERATED: readonly GeneratedPuzzle[] = [\n${balanced.map((p) => JSON.stringify(p) + ',\n').join('')}];\n`);
  console.log(`${balanced.length} Rätsel geschrieben (${n} je Farbe).`);
}

const mi = process.argv.indexOf('--merge');
if (mi >= 0) merge(process.argv.slice(mi + 1));
else generate(arg('games', 10), arg('seed', 1));

