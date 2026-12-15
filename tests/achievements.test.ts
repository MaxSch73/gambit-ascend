// Erfolge: reine Ermittlung aus Partieverlauf und Fortschritt (src/lib/achievements.ts).
import assert from 'node:assert/strict';
import { createPosition, play, type Action, type Loadout, type State } from '../src/core/chess.ts';
import { ACHIEVEMENTS, ALL_CARDS, achOrder, gameFacts, sanitizeAch, updateAch, type AchState } from '../src/lib/achievements.ts';

let count = 0;
const test = (name: string, fn: () => void) => { fn(); count++; console.log('ok', name); };
const sq = (n: string) => n.charCodeAt(0) - 97 + (Number(n[1]) - 1) * 8;
const mv = (u: string): Action => ({ t: 'move', from: sq(u.slice(0, 2)), to: sq(u.slice(2, 4)) });
const NONE: Loadout = { evo: null, hero: null, champ: null };
function run(s0: State, acts: Action[]): State[] {
  const out = [s0];
  for (const a of acts) { const n = play(out[out.length - 1], a); assert.ok(n, 'Zug muss legal sein'); out.push(n!); }
  return out;
}
const EMPTY: AchState = { earned: {}, used: [] };

test('Rammbock setzt matt: Sieg, Matt mit entwickeltem Turm, Karte zählt als eingesetzt', () => {
  const lo: Loadout = { evo: 'r', hero: null, champ: null };
  // Grundreihenmatt: der geladene Turm springt von a1 über den eigenen Springer a4 nach a8
  const s0 = createPosition({
    loadout: { w: lo, b: NONE },
    pieces: [
      { sq: sq('g1'), c: 'w', k: 'k' }, { sq: sq('a1'), c: 'w', k: 'r', charge: 3 }, { sq: sq('a4'), c: 'w', k: 'n' },
      { sq: sq('g8'), c: 'b', k: 'k' }, { sq: sq('f7'), c: 'b', k: 'p' }, { sq: sq('g7'), c: 'b', k: 'p' }, { sq: sq('h7'), c: 'b', k: 'p' },
    ],
  });
  const st = run(s0, [mv('a1a8')]);
  assert.equal(st[1].result?.reason, 'mate');
  const f = gameFacts(st, [mv('a1a8')], 'w');
  assert.ok(f.won && f.mateRam);
  assert.deepEqual(f.used, ['evo:r'], 'Sprung über den Springer ist ein Evolutionszug');
  const { fresh } = updateAch(EMPTY, { game: f }, 100);
  assert.deepEqual(fresh, ['firstWin', 'mateRam']);
  // Gegner-Sicht: nichts
  assert.ok(!gameFacts(st, [mv('a1a8')], 'b').won);
});

test('Seher auf die Dame', () => {
  const lo: Loadout = { evo: null, hero: 'b', champ: null };
  const s0 = createPosition({
    loadout: { w: lo, b: NONE },
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' }, { sq: sq('c1'), c: 'w', k: 'b' },
      { sq: sq('e8'), c: 'b', k: 'k' }, { sq: sq('g5'), c: 'b', k: 'q' },
    ],
  });
  const a: Action = { t: 'hero', from: sq('c1'), target: sq('g5') };
  const st = run(s0, [a]);
  const f = gameFacts(st, [a], 'w');
  assert.ok(f.seerQueen && !f.won);
  assert.deepEqual(f.used, ['hero:b']);
});

test('Fortschritt: Grundkurs, Kampagne, Serien, jede Karte, nur einmal vergeben', () => {
  let r = updateAch(EMPTY, { basicsDone: true, dailyStreak: 7 }, 5);
  assert.deepEqual(r.fresh, ['basics', 'daily3', 'daily7']);
  assert.equal(r.next.earned.daily7, 5);
  r = updateAch(r.next, { basicsDone: true, dailyStreak: 8, campaignDone: true }, 6);
  assert.deepEqual(r.fresh, ['campaign'], 'bereits erreichte nicht erneut');
  const almost: AchState = { earned: {}, used: ALL_CARDS.slice(1) };
  assert.deepEqual(updateAch(almost, {}, 1).fresh, []);
  const fake = { won: false, mateRam: false, seerQueen: false, used: [ALL_CARDS[0]] };
  assert.deepEqual(updateAch(almost, { game: fake }, 1).fresh, ['allCards']);
});

test('Gespeicherter Stand wird bereinigt', () => {
  const s = sanitizeAch({ earned: { basics: 3, hack: 1, mateRam: 'x' }, used: ['evo:r', 'evo:r', 'evo:q', 5] });
  assert.deepEqual(s, { earned: { basics: 3 }, used: ['evo:r'] });
  assert.deepEqual(sanitizeAch(null), EMPTY);
});

test('Anzeigereihenfolge: erreichte vor offenen, sonst in Listenreihenfolge', () => {
  const order = achOrder({ earned: { campaign: 2, firstWin: 1 }, used: [] });
  assert.deepEqual(order.slice(0, 2), ['firstWin', 'campaign']);
  assert.deepEqual(order.slice(2), ACHIEVEMENTS.filter((id) => id !== 'firstWin' && id !== 'campaign'));
});

console.log(`\n${count} Tests ok`);
