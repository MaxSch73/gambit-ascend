// Perft: Anzahl erreichbarer Stellungen nach n Halbzügen auf einem festen Stellungsset.
// Die Zahlen stammen aus der Engine vor den Suchoptimierungen; jede Optimierung muss sie exakt halten.
//   node --no-warnings tests/perft.test.ts
import assert from 'node:assert/strict';
import { legalActions, playKnown, searchStep, type State, type Action } from '../src/core/chess.ts';
import { benchPositions } from './positions.ts';

// Tiefe 1, 2, 3 je Stellung (Reihenfolge wie benchPositions()).
const EXPECTED: Record<string, number[]> = {
  'Start ohne Karten': [20, 400, 8902],
  'Start Veteran/Seher': [27, 1050, 30471],
  'Italienisch Kundsch.': [30, 1222, 37105],
  'Italienisch Bollwerk': [29, 1386, 41708],
  'Damengambit': [48, 1297, 60658],
  'Endspiel Türme': [31, 894, 25373],
  'Schild und Stein': [28, 833, 24905],
};
const DEPTH = Number(process.env.PERFT_DEPTH ?? 3); // npm test und damit die CI laufen voll; PERFT_DEPTH=2 für einen kurzen Lauf

/** Perft über den Netz-/Partieweg (playKnown, inkl. Partieende). */
function perft(s: State, legal: Action[], d: number): number {
  if (d === 1) return legal.length;
  let n = 0;
  for (const a of legal) {
    const c = playKnown(s, a, legal)!;
    n += perft(c.state, c.legal, d - 1);
  }
  return n;
}

/** Perft über den Suchweg des Bots (searchStep + legalActions). */
function perftSearch(s: State, d: number): number {
  const legal = legalActions(s);
  if (d === 1) return legal.length;
  let n = 0;
  for (const a of legal) n += perftSearch(searchStep(s, a), d - 1);
  return n;
}

/** Taktischer Modus muss genau die Schläge und Damenumwandlungen der vollen Liste liefern. */
function checkTactical(s: State, d: number, name: string): void {
  const all = legalActions(s);
  const want = all.filter((a) =>
    (a.t === 'move' && (!!s.board[a.to] || a.promo === 'q' ||
      (s.board[a.from]?.k === 'p' && a.to === s.ep && (a.from >> 3) !== (a.to >> 3)))) ||
    (a.t === 'champ' && !!s.board[a.to]));
  const got = legalActions(s, true);
  assert.deepEqual(got.map((a) => JSON.stringify(a)).sort(), want.map((a) => JSON.stringify(a)).sort(), `${name}: taktische Züge`);
  if (d > 1) for (const a of all) checkTactical(searchStep(s, a), d - 1, name);
}

let count = 0;
for (const { name, s } of benchPositions()) {
  checkTactical(s, 2, name);
  const want = EXPECTED[name];
  assert.ok(want, 'keine Perft-Zahlen für ' + name);
  const root = { ...s, history: [] };
  for (let d = 1; d <= DEPTH; d++) {
    assert.equal(perft(root, legalActions(root), d), want[d - 1], `${name}: perft(${d})`);
    assert.equal(perftSearch(root, d), want[d - 1], `${name}: perftSearch(${d})`);
  }
  count++;
  console.log('ok perft', name);
}
console.log(`\n${count} Stellungen bis Tiefe ${DEPTH} ok`);
