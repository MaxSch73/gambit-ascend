// Tests der Spiellogik: node tests/engine.test.ts
import assert from 'node:assert/strict';
import {
  newGame, play, legalActions, evolved, inCheck, isShielded, isFrozen,
  type State, type Loadout, type Action,
} from '../src/core/chess.ts';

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

test('Evo-Bauer: seitwärts, kein Seitwärtsschlag, Fesselung, en passant', () => {
  let s = newGame({ ...NONE, evo: 'p' }, { ...NONE, evo: 'p' });
  illegal(s, { t: 'move', from: sq('e2'), to: sq('f2') });
  s = run(s, 'e2e3', 'a7a6', 'e3e4', 'a6a5');
  assert.ok(evolved(s, s.board[sq('e4')]!));
  // Seitwärts auf leeres Feld erlaubt und setzt ep zurück
  s = run(s, 'e4f4');
  assert.equal(s.board[sq('f4')]?.k, 'p');
  assert.equal(s.ep, -1);
  // Kein Seitwärtsschlag auf besetztes Feld
  s.board[sq('g4')] = { id: 95, c: 'b', k: 'p', charge: 0 };
  s.turn = 'w';
  illegal(s, { t: 'move', from: sq('f4'), to: sq('g4') });

  // Fesselung: Seitwärtszug darf eigenen König nicht ins Schach stellen
  const pin = empty(newGame({ ...NONE, evo: 'p' }, NONE), []);
  pin.board[sq('e1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  pin.board[sq('e4')] = { id: 2, c: 'w', k: 'p', charge: 2 };
  pin.board[sq('e8')] = { id: 3, c: 'b', k: 'r', charge: 0 };
  pin.board[sq('a8')] = { id: 4, c: 'b', k: 'k', charge: 0 };
  pin.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  illegal(pin, { t: 'move', from: sq('e4'), to: sq('f4') });

  // Seitwärtszug auf s.ep darf KEIN en passant auslösen und kein 'x' in der Notation schreiben
  let epCase = empty(newGame(NONE, { ...NONE, evo: 'p' }), []);
  epCase.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  epCase.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  epCase.board[sq('e2')] = { id: 3, c: 'w', k: 'p', charge: 0 };
  epCase.board[sq('d3')] = { id: 4, c: 'b', k: 'p', charge: 2 };
  epCase.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  epCase = run(epCase, 'e2e4');
  assert.equal(epCase.ep, sq('e3'));
  epCase = run(epCase, 'd3e3');
  assert.equal(epCase.board[sq('e4')]?.k, 'p', 'weißer Bauer auf e4 bleibt stehen');
  assert.equal(epCase.history.at(-1), 'd3-e3', 'kein Schlagzeichen bei Seitwärtszug auf ep-Feld');
});

test('Evo-Springer: 3+1 Kamelsprung, Schach, Schlagen und Schild-Sperre', () => {
  let s = newGame({ ...NONE, evo: 'n' }, { ...NONE, hero: 'p' });
  s = run(s, 'g1f3', 'a7a6', 'f3g1', 'a6a5', 'g1f3', 'h7h6');
  assert.ok(evolved(s, s.board[sq('f3')]!));
  s = run(s, 'f3g6'); // (+1, +3)

  // Schach und Schlagen via Kamel + Schild blockiert
  let t = empty(newGame({ ...NONE, evo: 'n' }, { ...NONE, hero: 'p' }), []);
  t.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  t.board[sq('e8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  t.board[sq('d5')] = { id: 3, c: 'w', k: 'n', charge: 3 };
  t.board[sq('g6')] = { id: 4, c: 'b', k: 'p', charge: 0 };
  t.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  assert.ok(inCheck(t, 'b'), 'Evo-Springer d5 gibt Schach auf e8 (+1, +3)');
  t.board[sq('e8')] = null;
  t.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  t.shield = [{ id: 4, until: 10 }];
  illegal(t, { t: 'move', from: sq('d5'), to: sq('g6') }); // geschützter Bauer
  t.shield = [];
  t = run(t, 'd5g6'); // ungeschützt schlagbar (+3, +1)
  assert.equal(t.board[sq('g6')]?.c, 'w');
});

test('Evo-Turm: Sprung über genau 1 eigene Figur, nicht über Gegner, gibt Schach', () => {
  let s = newGame({ ...NONE, evo: 'r' }, NONE);
  illegal(s, { t: 'move', from: sq('a1'), to: sq('a3') });
  s.board[sq('a1')]!.charge = 4;
  s = run(s, 'a1a3');
  const s2 = newGame({ ...NONE, evo: 'r' }, NONE);
  s2.board[sq('a1')]!.charge = 4;
  s2.board[sq('a3')] = { id: 99, c: 'w', k: 'n', charge: 0 };
  illegal(s2, { t: 'move', from: sq('a1'), to: sq('a4') }); // über zwei eigene Figuren nicht

  // Nicht über gegnerische Figur, aber Schach durch 1 eigene Figur
  const s3 = empty(newGame({ ...NONE, evo: 'r' }, NONE), []);
  s3.board[sq('h1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  s3.board[sq('e8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  s3.board[sq('e1')] = { id: 3, c: 'w', k: 'r', charge: 4 };
  s3.board[sq('e3')] = { id: 4, c: 'w', k: 'p', charge: 0 };
  s3.board[sq('c1')] = { id: 5, c: 'b', k: 'p', charge: 0 };
  s3.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  assert.ok(inCheck(s3, 'b'), 'Rammbock gibt Schach durch 1 eigene Figur');
  illegal(s3, { t: 'move', from: sq('e1'), to: sq('a1') }); // kann nicht über gegnerischen Bauern c1 springen
});

test('Evo-Läufer: 1 Feld gerade, Schach, Schlagen und Schild-Sperre', () => {
  let s = newGame({ ...NONE, evo: 'b' }, NONE);
  s = run(s, 'e2e3', 'a7a6');
  s.board[sq('f1')]!.charge = 3;
  s = run(s, 'f1e2');
  assert.equal(s.board[sq('e2')]?.k, 'b');

  let t = empty(newGame({ ...NONE, evo: 'b' }, NONE), []);
  t.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  t.board[sq('e5')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  t.board[sq('e4')] = { id: 3, c: 'w', k: 'b', charge: 3 };
  t.board[sq('d4')] = { id: 4, c: 'b', k: 'n', charge: 0 };
  t.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  assert.ok(inCheck(t, 'b'), 'Farbwechsler gibt 1 Feld gerade Schach');
  t.board[sq('e5')] = null;
  t.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  t.shield = [{ id: 4, until: 10 }];
  illegal(t, { t: 'move', from: sq('e4'), to: sq('d4') }); // geschützt
  t.shield = [];
  t = run(t, 'e4d4');
  assert.equal(t.board[sq('d4')]?.k, 'b');
});

test('Schildträger: schützt links/rechts, aber nie den König', () => {
  let s = run(newGame({ ...NONE, hero: 'p' }, NONE), 'e2e4', 'd7d5');
  s = run(s, { t: 'hero', from: sq('e4') });
  illegal(s, { t: 'move', from: sq('d5'), to: sq('e4') });
  s = run(s, 'a7a6');
  illegal(s, { t: 'hero', from: sq('d2') }); // nur einmal pro Partie
  s = run(s, 'a2a3', 'd5e4'); // Schutz ist abgelaufen

  // König direkt neben dem Bauern darf keinen Schild bekommen, Springer schon
  let k = empty(newGame({ ...NONE, hero: 'p' }, NONE), []);
  k.board[sq('e2')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  k.board[sq('d2')] = { id: 2, c: 'w', k: 'p', charge: 0 };
  k.board[sq('c2')] = { id: 3, c: 'w', k: 'n', charge: 0 };
  k.board[sq('h8')] = { id: 4, c: 'b', k: 'k', charge: 0 };
  k.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  k = run(k, { t: 'hero', from: sq('d2') });
  assert.equal(isShielded(k, k.board[sq('d2')]!), true);
  assert.equal(isShielded(k, k.board[sq('c2')]!), true);
  assert.equal(isShielded(k, k.board[sq('e2')]!), false, 'König erhält keinen Schild');
});

test('Kundschafter: Tauschregeln, Rochaderecht, eingefrorener Partner, Schach', () => {
  let s = newGame({ ...NONE, hero: 'n' }, NONE);
  illegal(s, { t: 'hero', from: sq('g1'), target: sq('f3') }); // leeres Feld
  assert.ok(!legalActions(s).some((a) => a.t === 'hero' && a.from === sq('g1') && a.target === sq('e2')), 'Bauer nicht auf Grundreihe');
  s = run(s, 'd2d4', 'a7a6', 'c1d2', 'a6a5');
  s = run(s, { t: 'hero', from: sq('b1'), target: sq('d2') });
  assert.equal(s.board[sq('b1')]?.k, 'b'); assert.equal(s.board[sq('d2')]?.k, 'n');
  assert.ok(s.heroUsed.w);

  // Tausch mit Eckturm entfernt Rochaderecht; König nie tauschbar
  let c = newGame({ ...NONE, hero: 'n' }, NONE);
  c = run(c, 'g1f3', 'a7a6');
  c = run(c, 'f3g1', 'a6a5');
  // f2-Springer -> h1-Turm
  let r = empty(newGame({ ...NONE, hero: 'n' }, NONE), []);
  r.board[sq('e1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  r.board[sq('h1')] = { id: 2, c: 'w', k: 'r', charge: 0 };
  r.board[sq('f2')] = { id: 3, c: 'w', k: 'n', charge: 0 };
  r.board[sq('g3')] = { id: 4, c: 'w', k: 'q', charge: 0 };
  r.board[sq('h8')] = { id: 5, c: 'b', k: 'k', charge: 0 };
  r.castle = { w: { k: true, q: false }, b: { k: false, q: false } };
  // Eingefrorener Turm auf h1 behält Frost nach Tausch (ID wandert mit)
  r.frozen = [{ id: 2, until: 5 }];
  r = run(r, { t: 'hero', from: sq('f2'), target: sq('h1') });
  assert.equal(r.castle.w.k, false, 'Rochaderecht verfällt bei Turmtausch');
  assert.equal(r.board[sq('f2')]?.k, 'r');
  assert.equal(isFrozen(r, r.board[sq('f2')]!), true, 'Frost wandert mit Figur');

  // König niemals tauschbar
  const nk = empty(newGame({ ...NONE, hero: 'n' }, NONE), []);
  nk.board[sq('e1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  nk.board[sq('f3')] = { id: 2, c: 'w', k: 'n', charge: 0 };
  nk.board[sq('h8')] = { id: 3, c: 'b', k: 'k', charge: 0 };
  nk.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  illegal(nk, { t: 'hero', from: sq('f3'), target: sq('e1') });

  // Schwarzer Bauer darf nicht auf Reihe 8 getauscht werden
  const bp = empty(newGame(NONE, { ...NONE, hero: 'n' }), []);
  bp.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  bp.board[sq('e8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  bp.board[sq('g8')] = { id: 3, c: 'b', k: 'n', charge: 0 };
  bp.board[sq('e7')] = { id: 4, c: 'b', k: 'p', charge: 0 };
  bp.turn = 'b'; bp.ply = 1;
  bp.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  illegal(bp, { t: 'hero', from: sq('g8'), target: sq('e7') });
});

test('Seher: friert 1 Gegnerzug ein, friert auch Schild-Ziele, befreit nicht aus Schach, blockiert Rochade', () => {
  let s = run(newGame(NONE, { ...NONE, hero: 'b' }), 'd2d4', 'e7e6');
  s = run(s, 'b2b3', 'a7a6', 'c1a3');
  s = run(s, { t: 'hero', from: sq('f8'), target: sq('a3') });
  illegal(s, { t: 'move', from: sq('a3'), to: sq('b4') });
  s = run(s, 'h2h3', 'h7h6', 'a3b4'); // danach wieder frei

  // Kann geschützte gegnerische Figur einfrieren, aber nicht den König
  let f = empty(newGame({ ...NONE, hero: 'b' }, NONE), []);
  f.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  f.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  f.board[sq('c1')] = { id: 3, c: 'w', k: 'b', charge: 0 };
  f.board[sq('f4')] = { id: 4, c: 'b', k: 'p', charge: 0 };
  f.shield = [{ id: 4, until: 10 }];
  f.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  f = run(f, { t: 'hero', from: sq('c1'), target: sq('f4') });
  assert.ok(isFrozen(f, f.board[sq('f4')]!));

  // Eingefrorener Turm darf nicht rochieren
  let c = empty(newGame(NONE, { ...NONE, hero: 'b' }), []);
  c.board[sq('e1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  c.board[sq('h1')] = { id: 2, c: 'w', k: 'r', charge: 0 };
  c.board[sq('a8')] = { id: 3, c: 'b', k: 'b', charge: 0 };
  c.board[sq('e8')] = { id: 4, c: 'b', k: 'k', charge: 0 };
  c.castle = { w: { k: true, q: false }, b: { k: false, q: false } };
  c.turn = 'b'; c.ply = 1;
  c = run(c, { t: 'hero', from: sq('a8'), target: sq('h1') });
  assert.ok(isFrozen(c, c.board[sq('h1')]!));
  illegal(c, { t: 'move', from: sq('e1'), to: sq('g1') }); // keine Rochade mit eingefrorenem Turm

  // Seher kann schachgebende Figur nicht einfrieren, um aus dem Schach zu kommen
  const ch = empty(newGame({ ...NONE, hero: 'b' }, NONE), []);
  ch.board[sq('e1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  ch.board[sq('e8')] = { id: 2, c: 'b', k: 'r', charge: 0 };
  ch.board[sq('a4')] = { id: 3, c: 'w', k: 'b', charge: 0 };
  ch.board[sq('h8')] = { id: 4, c: 'b', k: 'k', charge: 0 };
  ch.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  assert.ok(inCheck(ch, 'w'));
  illegal(ch, { t: 'hero', from: sq('a4'), target: sq('e8') });
});

test('Bollwerk: exakte Ply-Dauer für Weiß und Schwarz, keine Rochade im Frost', () => {
  // Weiß
  let s = empty(newGame({ ...NONE, hero: 'r' }, NONE), ['e1', 'e8']);
  s.board[sq('d4')] = { id: 99, c: 'w', k: 'r', charge: 0 };
  s.board[sq('d8')] = { id: 98, c: 'b', k: 'r', charge: 0 };
  s.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  s = run(s, { t: 'hero', from: sq('d4') }); // ply 0 -> 1
  illegal(s, { t: 'move', from: sq('d8'), to: sq('d4') }); // Gegnerzug 1: geschützt
  s = run(s, 'e8f8'); // ply 1 -> 2
  illegal(s, { t: 'move', from: sq('d4'), to: sq('d5') }); // eigener Zug 1: eingefroren
  s = run(s, 'e1f1'); // ply 2 -> 3
  assert.equal(isFrozen(s, s.board[sq('d4')]!), false, 'Frost nach 1 eigenem Zug vorbei');
  illegal(s, { t: 'move', from: sq('d8'), to: sq('d4') }); // Gegnerzug 2: noch geschützt
  s = run(s, 'f8e8'); // ply 3 -> 4
  assert.equal(isShielded(s, s.board[sq('d4')]!), false, 'Schild nach 2 Gegnerzügen vorbei');
  s = run(s, 'f1e1', 'd8d4'); // jetzt fällt er

  // Schwarz (ungerade Ply-Parität)
  let b = empty(newGame(NONE, { ...NONE, hero: 'r' }), ['e1', 'e8']);
  b.board[sq('d5')] = { id: 99, c: 'b', k: 'r', charge: 0 };
  b.board[sq('d1')] = { id: 98, c: 'w', k: 'r', charge: 0 };
  b.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  b.turn = 'b'; b.ply = 1;
  b = run(b, { t: 'hero', from: sq('d5') }); // ply 1 -> 2
  illegal(b, { t: 'move', from: sq('d1'), to: sq('d5') }); // Weiß Zug 1: geschützt
  b = run(b, 'e1f1'); // ply 2 -> 3
  illegal(b, { t: 'move', from: sq('d5'), to: sq('d4') }); // Schwarz eigener Zug 1: eingefroren
  b = run(b, 'e8f8'); // ply 3 -> 4
  illegal(b, { t: 'move', from: sq('d1'), to: sq('d5') }); // Weiß Zug 2: noch geschützt
  b = run(b, 'f1e1', 'f8e8', 'd1d5'); // danach schlagbar

  // Bollwerk-Turm auf h1 darf während Frost nicht rochieren
  let c = empty(newGame({ ...NONE, hero: 'r' }, NONE), []);
  c.board[sq('e1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  c.board[sq('h1')] = { id: 2, c: 'w', k: 'r', charge: 0 };
  c.board[sq('e8')] = { id: 3, c: 'b', k: 'k', charge: 0 };
  c.castle = { w: { k: true, q: false }, b: { k: false, q: false } };
  c = run(c, { t: 'hero', from: sq('h1') }, 'e8f8');
  illegal(c, { t: 'move', from: sq('e1'), to: sq('g1') });
});

test('Monarch: Teleport aus Matt-Drohung, keine Rochade, Abklingzeit für beide Farben', () => {
  let s = newGame({ ...NONE, champ: 'k' }, { ...NONE, champ: 'k' });
  assert.deepEqual(s.castle.w, { k: false, q: false });
  assert.deepEqual(s.castle.b, { k: false, q: false });
  // Grundreihenmatt-Stellung, aber Monarch rettet sich per Teleport!
  s = empty(s, []);
  s.board[sq('g1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  s.board[sq('f2')] = { id: 2, c: 'w', k: 'p', charge: 0 };
  s.board[sq('g2')] = { id: 3, c: 'w', k: 'p', charge: 0 };
  s.board[sq('h2')] = { id: 4, c: 'w', k: 'p', charge: 0 };
  s.board[sq('a8')] = { id: 5, c: 'b', k: 'r', charge: 0 };
  s.board[sq('h8')] = { id: 6, c: 'b', k: 'k', charge: 0 };
  s.turn = 'b'; s.ply = 9;
  s = run(s, 'a8a1'); // ply 9 -> 10: Monarch jetzt bereit!
  assert.equal(s.result, null, 'kein Schachmatt, weil Monarch teleportieren kann');
  illegal(s, { t: 'champ', from: sq('g1'), to: sq('e1') }); // angegriffen
  illegal(s, { t: 'champ', from: sq('g1'), to: sq('g2') }); // besetzt
  s = run(s, { t: 'champ', from: sq('g1'), to: sq('g3') }); // ply 10 -> 11, champReady.w = 26
  assert.equal(s.champReady.w, 26);
  // Schwarz nutzt Monarch bei ply = 11 -> champReady.b = 27
  s = run(s, { t: 'champ', from: sq('h8'), to: sq('f6') });
  assert.equal(s.champReady.b, 27);
  illegal(s, { t: 'champ', from: sq('g3'), to: sq('e3') }); // abklingend
});

test('Kaiserin: exakte 2 Königszüge für Weiß und Schwarz + kein Königsschlag-Bug', () => {
  // Weiß nutzt Kaiserin bei ply = 10 -> queenLimit.w = 15
  let s = empty(newGame({ ...NONE, champ: 'q' }, NONE), []);
  s.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  s.board[sq('f8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  s.board[sq('e2')] = { id: 3, c: 'w', k: 'q', charge: 0 };
  s.board[sq('a7')] = { id: 4, c: 'b', k: 'p', charge: 0 };
  s.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  s.ply = 10; s.turn = 'w';
  s = run(s, { t: 'champ', from: sq('e2'), to: sq('d4') }); // ply 10 -> 11, queenLimit.w = 15
  assert.equal(s.queenLimit.w, 15);
  // ply 11 (Schwarz): Dame auf d4 greift e8/d8 nicht an (nur Königsschritt)
  s = run(s, 'f8e8'); // ply 11 -> 12
  // ply 12 (Weiß, 1. eingeschränkter Zug): kein weiter Damenzug erlaubt
  illegal(s, { t: 'move', from: sq('d4'), to: sq('d7') });
  s = run(s, 'd4d5'); // 1 Feld (Königsschritt), ply 12 -> 13
  // ply 13 (Schwarz): König darf auf d8, da Dame bei ply 14 noch eingeschränkt ist
  s = run(s, 'e8d8'); // ply 13 -> 14
  assert.equal(inCheck(s, 'b'), false);
  // ply 14 (Weiß, 2. eingeschränkter Zug): noch immer kein weiter Damenzug erlaubt!
  illegal(s, { t: 'move', from: sq('d5'), to: sq('d7') });
  illegal(s, { t: 'move', from: sq('d5'), to: sq('d8') });
  s = run(s, 'a1b1'); // ply 14 -> 15: ab ply 15 voller Angriff, damit Schwarz vor ply 16 ausweichen MUSS
  assert.ok(inCheck(s, 'b'), 'bei ply 15 muss Schwarz vor der vollen Dame bei ply 16 gewarnt sein');
  illegal(s, { t: 'move', from: sq('a7'), to: sq('a6') }); // Schwarz darf König nicht auf d8 lassen
  s = run(s, 'd8e8'); // ply 15 -> 16
  // ply 16 (Weiß, 3. Zug nach Kaiserin): wieder volle Dame!
  s = run(s, 'd5h5');
  assert.equal(s.board[sq('h5')]?.k, 'q');

  // Schwarz nutzt Kaiserin bei ply = 11 -> queenLimit.b = 16
  let b = empty(newGame(NONE, { ...NONE, champ: 'q' }), []);
  b.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  b.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  b.board[sq('e7')] = { id: 3, c: 'b', k: 'q', charge: 0 };
  b.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  b.ply = 11; b.turn = 'b';
  b = run(b, { t: 'champ', from: sq('e7'), to: sq('d5') }); // ply 11 -> 12, queenLimit.b = 16
  b = run(b, 'a1b1'); // ply 12 -> 13 (1. eingeschränkter Zug von Schwarz)
  illegal(b, { t: 'move', from: sq('d5'), to: sq('d2') });
  b = run(b, 'd5d4'); // ply 13 -> 14
  b = run(b, 'b1a1'); // ply 14 -> 15 (2. eingeschränkter Zug von Schwarz)
  illegal(b, { t: 'move', from: sq('d4'), to: sq('d1') });
  b = run(b, 'd4c4'); // ply 15 -> 16
  b = run(b, 'a1b1'); // ply 16 -> 17 (3. Zug: wieder volle Dame)
  b = run(b, 'c4c1');
  assert.equal(b.board[sq('c1')]?.k, 'q');
});

test('Kaiserin kann Schach per Springersprung abwehren', () => {
  let s = empty(newGame({ ...NONE, champ: 'q' }, NONE), []);
  s.board[sq('e1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  s.board[sq('a1')] = { id: 2, c: 'w', k: 'p', charge: 0 };
  s.board[sq('d3')] = { id: 3, c: 'w', k: 'q', charge: 0 };
  s.board[sq('e8')] = { id: 4, c: 'b', k: 'r', charge: 0 };
  s.board[sq('h8')] = { id: 5, c: 'b', k: 'k', charge: 0 };
  s.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  s.ply = 10; s.turn = 'w';
  assert.ok(inCheck(s, 'w'));
  s = run(s, { t: 'champ', from: sq('d3'), to: sq('e5') }); // blockt e-Linie!
  assert.equal(inCheck(s, 'w'), false);
});

test('Umwandlung: frische Ladung 0 und eigene Evolution erreichbar', () => {
  let s = empty(newGame({ evo: 'n', hero: null, champ: null }, NONE), []);
  s.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  s.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  s.board[sq('e7')] = { id: 3, c: 'w', k: 'p', charge: 0 };
  s.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  s = run(s, 'e7e8n');
  assert.equal(s.board[sq('e8')]?.k, 'n');
  assert.equal(s.board[sq('e8')]?.charge, 0);
  s = run(s, 'h8g8', 'e8c7', 'g8h8', 'c7e8', 'h8g8', 'e8c7', 'g8h8');
  assert.ok(evolved(s, s.board[sq('c7')]!), 'umgewandelter Springer evolviert nach 3 Zügen');

  // Bauern-Evo: Umwandlung löst keinen falschen ⚡-Marker aus
  let p = empty(newGame({ evo: 'p', hero: null, champ: null }, NONE), []);
  p.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  p.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  p.board[sq('e7')] = { id: 3, c: 'w', k: 'p', charge: 1 };
  p.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  p = run(p, 'e7e8q');
  assert.equal(p.history.at(-1), 'e7-e8=D+');
});

test('Remis: Ungenügendes Material nur bei K vs K (Evo-Leichtfigur bleibt spielbar)', () => {
  // K + B vs K: KEIN Remis (Farbwechsler kann mattsetzen)
  let b = empty(newGame({ evo: 'b', hero: null, champ: null }, NONE), []);
  b.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  b.board[sq('c3')] = { id: 2, c: 'w', k: 'b', charge: 3 };
  b.board[sq('h8')] = { id: 3, c: 'b', k: 'k', charge: 0 };
  b.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  b = run(b, 'c3d4');
  assert.equal(b.result, null, 'K+L vs K ist kein automatisches Remis');

  // Letzte Figur geschlagen -> K vs K -> sofort Remis
  let k = empty(newGame(NONE, NONE), []);
  k.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  k.board[sq('b2')] = { id: 2, c: 'b', k: 'b', charge: 0 };
  k.board[sq('h8')] = { id: 3, c: 'b', k: 'k', charge: 0 };
  k.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  k = run(k, 'a1b2');
  assert.deepEqual(k.result, { winner: null, reason: 'Ungenügendes Material' });
});

test('Remis: Dreifache Stellungswiederholung (Klassisch, Evo, Champion, en passant)', () => {
  // Klassisch: Startstellung 3x erreicht
  let s = run(newGame(NONE, NONE), 'g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8');
  assert.deepEqual(s.result, { winner: null, reason: 'Dreifache Stellungswiederholung' });

  // Mit Evo-Springer: während Aufladung noch keine Wiederholung; 3x identische voll geladene f3-Stellung -> Remis
  let e = run(newGame({ evo: 'n', hero: null, champ: null }, NONE),
    'g1f3', 'g8f6', 'f3g1', 'f6g8', // charge=2
    'g1f3', 'g8f6', 'f3g1', 'f6g8'); // f3 mit charge=3 (1. Mal)
  assert.equal(e.result, null, 'Evo-Ladung zählt zum Stellungszustand');
  e = run(e, 'g1f3', 'g8f6', 'f3g1', 'f6g8'); // f3 voll (2. Mal)
  assert.equal(e.result, null);
  e = run(e, 'g1f3'); // f3 voll (3. Mal) -> Remis!
  assert.deepEqual(e.result, { winner: null, reason: 'Dreifache Stellungswiederholung' });

  // Mit Champion: vor CHAMP_FIRST_PLY noch keine Wiederholung, danach 3x identische bereite Stellung -> Remis
  let c = run(newGame({ evo: null, hero: null, champ: 'k' }, NONE),
    'g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8'); // ply=8
  assert.equal(c.result, null, 'Champion-Countdown unterscheidet Stellungen');
  c = run(c, 'g1f3', 'g8f6', 'f3g1', 'f6g8'); // ply=10 (f6 mit cw=0 1. Mal), ply=12 (Start mit cw=0 1. Mal)
  assert.equal(c.result, null);
  c = run(c, 'g1f3', 'g8f6', 'f3g1', 'f6g8'); // ply=14 (f6 2. Mal), ply=16 (Start 2. Mal)
  assert.equal(c.result, null);
  c = run(c, 'g1f3', 'g8f6'); // ply=18 (f6 mit cw=0 3. Mal -> Remis!)
  assert.deepEqual(c.result, { winner: null, reason: 'Dreifache Stellungswiederholung' });

  // En passant: 1. Stellung hatte legales ep -> zählt nicht als gleiche Stellung wie ohne ep
  let ep = run(newGame(NONE, NONE), 'e2e4', 'a7a6', 'e4e5', 'd7d5'); // ep d6 legal!
  ep = run(ep, 'g1f3', 'g8f6', 'f3g1', 'f6g8'); // 1. Mal ohne ep
  assert.equal(ep.result, null);
  ep = run(ep, 'g1f3', 'g8f6', 'f3g1', 'f6g8'); // 2. Mal ohne ep (wäre mit ep fälschlich 3x!)
  assert.equal(ep.result, null, 'Stellung mit legalem en passant zählt getrennt');
  ep = run(ep, 'g1f3'); // 3. Mal f3-Stellung -> Remis!
  assert.deepEqual(ep.result, { winner: null, reason: 'Dreifache Stellungswiederholung' });
});

test('Remis: 50-Züge-Regel (inkl. Reset und Matt-Vorrang)', () => {
  let s = empty(newGame({ evo: null, hero: 'r', champ: null }, NONE), []);
  s.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  s.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  s.board[sq('b2')] = { id: 3, c: 'w', k: 'r', charge: 0 };
  s.board[sq('g7')] = { id: 4, c: 'b', k: 'p', charge: 0 };
  s.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  s.halfmove = 98;
  s = run(s, 'b2b3'); // halfmove = 99
  assert.equal(s.halfmove, 99);
  assert.equal(s.result, null);
  // Bauernzug setzt halfmove zurück
  const resetByPawn = run(s, 'g7g6');
  assert.equal(resetByPawn.halfmove, 0);
  // Ruhiger 100. Halbzug -> Remis
  const draw50 = run(s, 'h8g8');
  assert.equal(draw50.halfmove, 100);
  assert.deepEqual(draw50.result, { winner: null, reason: '50-Züge-Regel' });

  // Fähigkeit setzt halfmove ebenfalls zurück
  let h = empty(newGame({ evo: null, hero: 'r', champ: null }, NONE), []);
  h.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  h.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  h.board[sq('b2')] = { id: 3, c: 'w', k: 'r', charge: 0 };
  h.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  h.halfmove = 99;
  h = run(h, { t: 'hero', from: sq('b2') });
  assert.equal(h.halfmove, 0);
  assert.equal(h.result, null);

  // Schachmatt am 100. Halbzug hat Vorrang vor 50-Züge-Regel
  let m = empty(newGame(NONE, NONE), []);
  m.board[sq('g6')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  m.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  m.board[sq('a1')] = { id: 3, c: 'w', k: 'r', charge: 0 };
  m.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  m.halfmove = 99;
  m = run(m, 'a1a8');
  assert.deepEqual(m.result, { winner: 'w', reason: 'Schachmatt' });
});

test('Fähigkeit im Schach nur, wenn sie das Schach aufhebt', () => {
  let s = run(newGame({ ...NONE, hero: 'p' }, NONE), 'f2f3', 'e7e5', 'g2g4');
  s = run(s, 'd8h4');
  assert.ok(s.result, 'Narrenmatt bleibt Matt');
});

test('Müll vom Netz wird abgelehnt (inkl. ungültiges hero.target)', () => {
  const s = newGame({ ...NONE, hero: 'p' }, NONE);
  for (const bad of [
    null, 1, 'x', {},
    { t: 'move', from: -1, to: 3 },
    { t: 'move', from: 12, to: 99 },
    { t: 'hero', from: sq('e2'), target: 99 }, // darf nicht als Schildträger ohne target durchgehen!
    { t: 'hero', from: sq('e2'), target: -1 },
    { t: 'move', from: 52, to: 36 },
  ]) assert.equal(play(s, bad), null, 'sollte abgelehnt werden: ' + JSON.stringify(bad));
});

console.log(count + ' Tests bestanden');
