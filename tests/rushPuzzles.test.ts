// Qualität der Rätsel aus Tagesrätsel und Puzzle Rush: node --no-warnings tests/rushPuzzles.test.ts
import assert from 'node:assert/strict';
import { play } from '../src/core/chess.ts';
import { buildPuzzleState, type Puzzle } from '../src/lib/puzzles.ts';
import { POOL } from '../src/lib/rushPuzzles.ts';
import { flaw } from './solver.ts';

// Halbzüge der Suche, danach Schlagfolgen. 5 sieht ein Matt in 3 Zügen, dauert aber rund eine Minute: immer in der CI, lokal mit CI=1.
const DEPTH = process.env.CI ? 5 : 4;
const generated = (p: Puzzle) => p.id.startsWith('pos-');

const flaws = POOL.flatMap((p) => {
  const out: string[] = [];
  let s = buildPuzzleState(p.setup);
  p.steps.forEach((step, i) => {
    const f = flaw(s, step.accept, DEPTH);
    if (f) out.push(`${p.id} Schritt ${i}: ${f}`);
    s = play(s, step.accept[0])!;
    if (step.reply) s = play(s, step.reply)!;
  });
  return out;
});
assert.deepEqual(flaws, [], 'jede Lösung ist der beste Zug, lässt kein Matt in 1 zu und kein abgelehnter Zug setzt ebenso schnell matt');
console.log('ok Jede Lösung im Pool hält der Suche stand');

const gen = POOL.filter(generated);
const white = gen.filter((p) => p.setup.turn === 'w').length;
assert.ok(gen.length >= 60, `genug erzeugte Rätsel: ${gen.length}`);
assert.ok(Math.min(white, gen.length - white) >= gen.length * 0.4, `beide Farben vergleichbar: ${white} Weiß, ${gen.length - white} Schwarz`);
assert.equal(new Set(POOL.map((p) => p.id)).size, POOL.length, 'eindeutige Kennungen');
assert.ok(!POOL.some((p) => /^gen-\d+$/.test(p.id)), 'alte Kennungen werden nicht neu vergeben');
console.log('ok Farben ausgewogen, Kennungen neu');
