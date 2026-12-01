// Tests der UI-Helfer: node tests/ui.test.ts
import assert from 'node:assert/strict';
import { newGame, play, type Loadout } from '../src/core/chess.ts';
import { ownTurnsUntil, pieceStatus, parseNotation, gameEvents } from '../src/lib/ui.ts';

const NONE: Loadout = { evo: null, hero: null, champ: null };
let count = 0;
const test = (name: string, fn: () => void) => { fn(); count++; void name; };

test('eigene Züge bis zur Bereitschaft', () => {
  assert.equal(ownTurnsUntil(0, 10, 'w'), 5);
  assert.equal(ownTurnsUntil(0, 10, 'b'), 5);
  assert.equal(ownTurnsUntil(2, 10, 'b'), 4);
  assert.equal(ownTurnsUntil(10, 10, 'w'), 0);
});

test('Status zeigt Evo, Held und Champion für beide Seiten', () => {
  let s = newGame({ evo: 'n', hero: 'b', champ: 'k' }, { evo: null, hero: null, champ: 'q' });
  const knight = s.board[6]!;
  assert.deepEqual(pieceStatus(s, knight).evo, { need: 3, charge: 0, full: false });
  assert.equal(pieceStatus(s, s.board[2]!).hero, true);
  assert.deepEqual(pieceStatus(s, s.board[4]!).champ, { ready: false, wait: 5 });
  assert.deepEqual(pieceStatus(s, s.board[59]!).champ, { ready: false, wait: 5 });
  s = play(s, { t: 'move', from: 6, to: 21 })!;
  assert.equal(pieceStatus(s, s.board[21]!).evo!.charge, 1);
});

test('Champion gilt als bereit, wenn kein eigener Zug mehr dazwischen liegt', () => {
  const s = newGame({ ...NONE, champ: 'k' }, NONE);
  s.ply = 9; s.turn = 'b';
  assert.deepEqual(pieceStatus(s, s.board[4]!).champ, { ready: true, wait: 0 });
});

test('Notation wird für die Anzeige zerlegt', () => {
  assert.deepEqual(parseNotation('★ Seher c1→f4'), { icon: 'hero', text: 'Seher c1→f4', evo: false });
  assert.deepEqual(parseNotation('♛ Kaiserin d1→e3+'), { icon: 'champ', text: 'Kaiserin d1→e3+', evo: false });
  assert.deepEqual(parseNotation('Sg1-f3 ⚡+'), { icon: null, text: 'Sg1-f3+', evo: true });
  assert.deepEqual(parseNotation('e2-e4'), { icon: null, text: 'e2-e4', evo: false });
});

test('Ereignisse für Klänge', () => {
  const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
  const mv = (s: ReturnType<typeof newGame>, a: string, b: string) => play(s, { t: 'move', from: sq(a), to: sq(b) })!;
  const s0 = newGame(NONE, NONE);
  const s1 = mv(s0, 'e2', 'e4');
  assert.deepEqual(gameEvents(s0, s1), ['move']);
  const s2 = mv(s1, 'd7', 'd5');
  const s3 = mv(s2, 'e4', 'd5');
  assert.deepEqual(gameEvents(s2, s3), ['capture']);
  assert.deepEqual(gameEvents(s0, s3), [], 'Sprung über mehrere Züge');
  let f = mv(mv(mv(s0, 'f2', 'f3'), 'e7', 'e5'), 'g2', 'g4');
  const mate = mv(f, 'd8', 'h4');
  assert.deepEqual(gameEvents(f, mate), ['move', 'end']);
  const res = play(s1, { t: 'resign', c: 'b' })!;
  assert.deepEqual(gameEvents(s1, res), ['end']);
  f = mv(mv(s0, 'e2', 'e4'), 'f7', 'f6');
  assert.deepEqual(gameEvents(f, mv(f, 'd1', 'h5')), ['move', 'check']);
});

console.log(count + ' UI-Tests bestanden');
