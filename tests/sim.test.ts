// Tests der reinen Hilfsfunktionen der Balance-Simulation: node --no-warnings tests/sim.test.ts
import assert from 'node:assert/strict';
import { sanitizeLoadout, newGame } from '../src/core/chess.ts';
import { evaluate, NEUTRAL_WEIGHTS } from '../src/lib/bot.ts';
import { wilson, fmtW, mark, buildBook, baseLines, applyLine, randomLoadout, randomDraft, mulberry32, splitDraft } from '../scripts/sim-lib.ts';

let count = 0;
const check = (name: string, fn: () => void) => { fn(); count++; console.log('ok ' + name); };
const near = (a: number, b: number, eps = 0.002) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

check('Wilson: bekannte Werte', () => {
  const w = wilson(50, 100);
  near(w.lo, 0.4038); near(w.hi, 0.5962);
  const z = wilson(0, 10);
  assert.equal(z.lo, 0); near(z.hi, 0.2775);
  const o = wilson(10, 10);
  assert.equal(o.hi, 1); near(o.lo, 0.7225);
  assert.ok(Number.isNaN(wilson(0, 0).m));
});
check('Signifikanzhinweis und Format', () => {
  assert.equal(mark(50, 100), '');
  assert.equal(mark(70, 100), ' ▲');
  assert.equal(mark(30, 100), ' ▼');
  assert.equal(fmtW(50, 100), '50 (40–60)');
  assert.equal(fmtW(0, 0), '—');
});
check('Grundbuch ist groß und jede Linie spielbar', () => {
  const base = baseLines();
  assert.ok(base.length >= 100);
  for (const l of base) assert.ok(applyLine(l), l.join(' '));
});
check('Buch: deterministisch je Seed, andere Seeds andere Reihenfolge', () => {
  assert.deepEqual(buildBook(1, 40), buildBook(1, 40));
  assert.notDeepEqual(buildBook(1, 40), buildBook(2, 40));
});
check('Buch: genau n, verschieden, spielbar, auch über die Grundgröße hinaus', () => {
  const n = baseLines().length + 60;
  const b = buildBook(7, n);
  assert.equal(b.length, n);
  assert.equal(new Set(b.map((l) => l.join(' '))).size, n);
  for (const l of b) assert.ok(applyLine(l));
});
check('Buch: 1500 verschiedene Linien mit verschiedenen Endstellungen', () => {
  const b = buildBook(3, 1500);
  assert.equal(new Set(b.map((l) => l.join(' '))).size, 1500);
  const ends = new Set(b.map((l) => applyLine(l)!.board.map((p) => (p ? p.c + p.k : '-')).join('') + applyLine(l)!.turn));
  assert.ok(ends.size > 1400, `Endstellungen ${ends.size}`);
});
check('Bot-Gewicht champ: 0 spart den Champion nicht auf', () => {
  const s = newGame({ evo: 'p', hero: 'n', champ: 'q' }, { evo: 'p', hero: 'n', champ: 'q' });
  s.ply = 40; // beide Champions bereit: gleicher Wert, Differenz 0; daher nur gegen Gewichtung prüfen
  s.loadout.b.champ = null;
  assert.ok(evaluate(s) > evaluate(s, { ...NEUTRAL_WEIGHTS, champ: 0 }), 'Haltewert nur bei champ=1');
});
check('Loadouts: zufällig und Draft sind gültig', () => {
  const rnd = mulberry32(5);
  for (let i = 0; i < 200; i++) {
    const lo = randomLoadout(rnd);
    assert.deepEqual(sanitizeLoadout(lo), lo);
    assert.notEqual(lo.evo, lo.hero);
    const d = randomDraft(rnd);
    for (const c of ['w', 'b'] as const) {
      assert.deepEqual(sanitizeLoadout(d[c]), d[c]);
      assert.ok(d[c].evo && d[c].hero && d[c].champ !== undefined);
      assert.notEqual(d[c].evo, d[c].hero);
    }
  }
});
check('Draft getrennt: Anzugsvorteil und erster Draft-Platz', () => {
  // Erster Platz gewinnt als Weiß beide, verliert als Schwarz eine und spielt eine Remis: reiner Anzugsvorteil plus Platzvorteil getrennt
  const d = splitDraft([
    { scoreW: 1, firstWhite: true }, { scoreW: 1, firstWhite: true },
    { scoreW: 1, firstWhite: false }, { scoreW: 0.5, firstWhite: false },
  ]);
  assert.deepEqual(d.white, { pts: 3.5, n: 4 });
  assert.deepEqual(d.first, { pts: 2.5, n: 4 });
  assert.deepEqual(d.firstAsWhite, { pts: 2, n: 2 });
  assert.deepEqual(d.firstAsBlack, { pts: 0.5, n: 2 });
  // Nur Anzugsvorteil: Weiß gewinnt immer, der erste Platz liegt bei 50
  const w = splitDraft([{ scoreW: 1, firstWhite: true }, { scoreW: 1, firstWhite: false }]);
  assert.equal(w.white.pts / w.white.n, 1);
  assert.equal(w.first.pts / w.first.n, 0.5);
});
check('Draft: gleicher Seed, gleicher Draft (Paar teilt die Loadouts)', () => {
  assert.deepEqual(randomDraft(mulberry32(42)), randomDraft(mulberry32(42)));
});
console.log(`${count} Prüfungen bestanden`);
