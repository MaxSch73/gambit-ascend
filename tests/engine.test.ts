// Tests der Spiellogik: node tests/engine.test.ts
import assert from 'node:assert/strict';
import { newGame, play, legalActions, evolved, inCheck, type State, type Loadout, type Action } from '../src/core/chess.ts';

const NONE: Loadout = { evo: null, hero: null, champ: null };
const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
/** Spielt Züge wie "e2e4", "e7e8q", Fähigkeiten als Action-Objekte. */
function run(s: State, ...steps: (string | Action)[]): State {
  for (const step of steps) {
    const a: Action = typeof step === 'string'
      ? { t: 'move', from: sq(step.slice(0, 2)), to: sq(step.slice(2, 4)), ...(step[4] ? { promo: step[4] as any } : {}) }
      : step;
    const n = play(s, a);
    assert.ok(n, 'nicht erlaubt: ' + JSON.stringify(step) + ' nach ' + s.history.join(' '));
    s = n;
  }
  return s;
}
const illegal = (s: State, a: Action) => assert.equal(play(s, a), null, 'sollte verboten sein: ' + JSON.stringify(a));
const empty = (s: State, keep: string[]) => { for (let i = 0; i < 64; i++) if (!keep.includes('abcdefgh'[i & 7] + ((i >> 3) + 1))) s.board[i] = null; return s; };
let count = 0;
const test = (name: string, fn: () => void) => { fn(); count++; console.log('ok', name); };

test('Startstellung: 20 Züge', () => assert.equal(legalActions(newGame(NONE, NONE)).length, 20));

test('Schäfermatt', () => {
  const s = run(newGame(NONE, NONE), 'e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7');
  assert.deepEqual(s.result, { winner: 'w', reason: 'Schachmatt' });
  assert.ok(s.history.at(-1)!.endsWith('#'));
});

test('Rochade, en passant, Umwandlung', () => {
  let s = run(newGame(NONE, NONE), 'e2e4', 'a7a6', 'g1f3', 'a6a5', 'f1e2', 'a5a4', 'e1g1');
  assert.equal(s.board[sq('g1')]?.k, 'k'); assert.equal(s.board[sq('f1')]?.k, 'r');
  s = run(s, 'd7d5', 'e4e5', 'f7f5', 'e5f6');
  assert.equal(s.board[sq('f5')], null, 'en passant schlägt');
  s = run(s, 'g7g6', 'f6f7', 'e8d7', 'f7g8q');
  assert.equal(s.board[sq('g8')]?.k, 'q');
});

test('Patt', () => {
  const s = empty(newGame(NONE, NONE), ['a1', 'h8', 'b1']);
  s.board[sq('a1')] = { id: 90, c: 'w', k: 'k', charge: 0 };
  s.board[sq('h8')] = { id: 91, c: 'b', k: 'k', charge: 0 };
  s.board[sq('b1')] = { id: 92, c: 'w', k: 'q', charge: 0 };
  s.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  const n = run(s, 'b1g6');
  assert.deepEqual(n.result, { winner: null, reason: 'Patt' });
});

test('Evo-Bauer zieht nach 2 Zügen seitwärts', () => {
  let s = newGame({ ...NONE, evo: 'p' }, NONE);
  illegal(s, { t: 'move', from: sq('e2'), to: sq('f2') });
  s = run(s, 'e2e3', 'a7a6', 'e3e4', 'a6a5');
  assert.ok(evolved(s, s.board[sq('e4')]!));
  s = run(s, 'e4f4');
  assert.equal(s.board[sq('f4')]?.k, 'p');
});

test('Evo-Springer springt 3+1 nach 3 Zügen', () => {
  let s = newGame({ ...NONE, evo: 'n' }, NONE);
  s = run(s, 'g1f3', 'a7a6', 'f3g1', 'a6a5', 'g1f3', 'h7h6');
  assert.ok(evolved(s, s.board[sq('f3')]!));
  s = run(s, 'f3g6'); // (+1, +3)
});

test('Evo-Turm springt über eine eigene Figur', () => {
  let s = newGame({ ...NONE, evo: 'r' }, NONE);
  illegal(s, { t: 'move', from: sq('a1'), to: sq('a3') });
  s.board[sq('a1')]!.charge = 4;
  s = run(s, 'a1a3');
  const s2 = newGame({ ...NONE, evo: 'r' }, NONE);
  s2.board[sq('a1')]!.charge = 4;
  s2.board[sq('a3')] = { id: 99, c: 'w', k: 'n', charge: 0 };
  illegal(s2, { t: 'move', from: sq('a1'), to: sq('a4') }); // über zwei eigene Figuren nicht
});

test('Evo-Läufer wechselt die Feldfarbe', () => {
  let s = newGame({ ...NONE, evo: 'b' }, NONE);
  s = run(s, 'e2e3', 'a7a6');
  s.board[sq('f1')]!.charge = 3;
  s = run(s, 'f1e2');
  assert.equal(s.board[sq('e2')]?.k, 'b');
});

test('Schildträger schützt vor dem Schlagen', () => {
  let s = run(newGame({ ...NONE, hero: 'p' }, NONE), 'e2e4', 'd7d5');
  s = run(s, { t: 'hero', from: sq('e4') });
  illegal(s, { t: 'move', from: sq('d5'), to: sq('e4') });
  s = run(s, 'a7a6');
  illegal(s, { t: 'hero', from: sq('d2') }); // nur einmal pro Partie
  s = run(s, 'a2a3', 'd5e4'); // Schutz ist abgelaufen
});

test('Kundschafter tauscht mit eigener Figur, nicht mit leerem Feld', () => {
  let s = newGame({ ...NONE, hero: 'n' }, NONE);
  illegal(s, { t: 'hero', from: sq('g1'), target: sq('f3') });
  s = run(s, 'd2d4', 'a7a6', 'c1d2', 'a6a5');
  s = run(s, { t: 'hero', from: sq('b1'), target: sq('d2') }); // Springer b1 <-> Läufer d2
  assert.equal(s.board[sq('b1')]?.k, 'b'); assert.equal(s.board[sq('d2')]?.k, 'n');
  assert.ok(s.heroUsed.w);
});

test('Kundschafter: Bauer darf nicht auf die Grundreihe', () => {
  const s = newGame({ ...NONE, hero: 'n' }, NONE);
  assert.ok(!legalActions(s).some((a) => a.t === 'hero' && a.from === sq('g1') && a.target === sq('e2')));
});

test('Seher friert eine Figur für einen Zug ein', () => {
  let s = run(newGame(NONE, { ...NONE, hero: 'b' }), 'd2d4', 'e7e6');
  s = run(s, 'b2b3', 'a7a6', 'c1a3');
  s = run(s, { t: 'hero', from: sq('f8'), target: sq('a3') });
  illegal(s, { t: 'move', from: sq('a3'), to: sq('b4') });
  s = run(s, 'h2h3', 'h7h6', 'a3b4'); // danach wieder frei
});

test('Bollwerk: unschlagbar, aber selbst kurz eingefroren', () => {
  let s = newGame({ ...NONE, hero: 'r' }, NONE);
  s = empty(s, ['e1', 'e8', 'd8']);
  s.board[sq('d4')] = { id: 99, c: 'w', k: 'r', charge: 0 };
  s.board[sq('d8')] = { id: 98, c: 'b', k: 'r', charge: 0 };
  s.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  s = run(s, { t: 'hero', from: sq('d4') });
  illegal(s, { t: 'move', from: sq('d8'), to: sq('d4') });
  s = run(s, 'e8f8');
  illegal(s, { t: 'move', from: sq('d4'), to: sq('d5') });
  s = run(s, 'e1f1');
  illegal(s, { t: 'move', from: sq('d8'), to: sq('d4') }); // zweiter gegnerischer Zug: noch geschützt
  s = run(s, 'f8e8', 'f1e1', 'd8d4'); // jetzt fällt er
});

test('Monarch: Teleport aus dem Schach, keine Rochade, Abklingzeit', () => {
  let s = newGame({ ...NONE, champ: 'k' }, NONE);
  assert.deepEqual(s.castle.w, { k: false, q: false });
  s = empty(s, ['e1', 'e8', 'e7']);
  s.board[sq('e7')] = { id: 99, c: 'b', k: 'r', charge: 0 };
  s.castle.b = { k: false, q: false };
  s.ply = 10; s.turn = 'w';
  assert.ok(inCheck(s, 'w'));
  illegal(s, { t: 'champ', from: sq('e1'), to: sq('e3') }); // Linie des Turms
  s = run(s, { t: 'champ', from: sq('e1'), to: sq('c3') });
  s = run(s, 'e7e6');
  illegal(s, { t: 'champ', from: sq('c3'), to: sq('a1') }); // abklingend
});

test('Kaiserin: Springer-Sprung, danach nur Königszüge', () => {
  let s = newGame(NONE, NONE);
  s.loadout.w.champ = 'q';
  s = run(s, 'e2e4', 'a7a6', 'd1h5', 'a6a5', 'h5h4', 'a5a4', 'h4h5', 'b7b6', 'h5h4', 'b6b5');
  illegal(s, { t: 'champ', from: sq('h4'), to: sq('h4') });
  s = run(s, { t: 'champ', from: sq('h4'), to: sq('g6') });
  s = run(s, 'h7g6'); // h7xg6 schlägt die gelandete Dame
  assert.equal(s.board[sq('g6')]?.c, 'b');
});

test('Kaiserin: Königsschritt-Beschränkung', () => {
  let s = newGame(NONE, NONE);
  s.loadout.w.champ = 'q';
  s = run(s, 'e2e4', 'a7a6', 'd1f3', 'a6a5', 'f3f4', 'a5a4', 'f4f3', 'b7b6', 'f3f4', 'b6b5');
  s = run(s, { t: 'champ', from: sq('f4'), to: sq('d5') }, 'h7h6');
  illegal(s, { t: 'move', from: sq('d5'), to: sq('d3') });
  s = run(s, 'd5d4');
});

test('Fähigkeit im Schach nur, wenn sie das Schach aufhebt', () => {
  let s = run(newGame({ ...NONE, hero: 'p' }, NONE), 'f2f3', 'e7e5', 'g2g4');
  s = run(s, 'd8h4');
  assert.ok(s.result, 'Narrenmatt bleibt Matt');
});

test('Müll vom Netz wird abgelehnt', () => {
  const s = newGame(NONE, NONE);
  for (const bad of [null, 1, 'x', {}, { t: 'move', from: -1, to: 3 }, { t: 'move', from: 12, to: 99 }, { t: 'hero', from: 12 }, { t: 'move', from: 52, to: 36 }])
    assert.equal(play(s, bad), null);
});

console.log(count + ' Tests bestanden');
