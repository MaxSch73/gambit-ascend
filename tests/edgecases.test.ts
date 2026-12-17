// Randfall-Tests für Schachregeln mit Karten (Prüfauftrag #87): node --no-warnings tests/edgecases.test.ts
import assert from 'node:assert/strict';
import { createPosition, newGame, play, legalActions, inCheck, evolved, type State, type Loadout, type Action } from '../src/core/chess.ts';

const NONE: Loadout = { evo: null, hero: null, champ: null };
const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
function run(s: State, ...steps: (string | Action)[]): State {
  for (const step of steps) {
    const a: Action = typeof step === 'string'
      ? { t: 'move', from: sq(step.slice(0, 2)), to: sq(step.slice(2, 4)), ...(step[4] ? { promo: step[4] as any } : {}) }
      : step;
    const n = play(s, a);
    assert.ok(n, 'nicht erlaubt: ' + JSON.stringify(step));
    s = n;
  }
  return s;
}
const illegal = (s: State, a: Action) => assert.equal(play(s, a), null, 'sollte verboten sein: ' + JSON.stringify(a));
const mv = (from: string, to: string): Action => ({ t: 'move', from: sq(from), to: sq(to) });
const K = (c: 'w' | 'b', n: string) => ({ sq: sq(n), c, k: 'k' as const });
let count = 0;
const test = (name: string, fn: () => void) => { fn(); count++; console.log('ok', name); };

// ---------- Rochade ----------

test('Rochade: Monarch-Gleiten vom Königsfeld und zurück kostet beide Rochaden (Weiß und Schwarz)', () => {
  const base = (c: 'w' | 'b') => createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' }, { sq: sq('a1'), c: 'w', k: 'r' }, { sq: sq('h1'), c: 'w', k: 'r' },
      { sq: sq('e8'), c: 'b', k: 'k' }, { sq: sq('a8'), c: 'b', k: 'r' }, { sq: sq('h8'), c: 'b', k: 'r' },
    ],
    loadout: { w: { ...NONE, champ: 'k' }, b: { ...NONE, champ: 'k' } },
    castle: { w: { k: true, q: true }, b: { k: true, q: true } },
    ply: 16, turn: c,
  });
  // Sicherheit: ohne Gleiten ist die Rochade erlaubt
  assert.ok(legalActions(base('w')).some((a) => a.t === 'move' && a.from === sq('e1') && a.to === sq('g1')));
  assert.ok(legalActions(base('b')).some((a) => a.t === 'move' && a.from === sq('e8') && a.to === sq('c8')));

  let w = run(base('w'), { t: 'champ', from: sq('e1'), to: sq('e2') });
  assert.deepEqual(w.castle.w, { k: false, q: false });
  assert.deepEqual(w.castle.b, { k: true, q: true }, 'Gegner behält sein Rochaderecht');
  w = run(w, mv('a8', 'a7'), mv('e2', 'e1'), mv('a7', 'a8'));
  illegal(w, mv('e1', 'g1')); illegal(w, mv('e1', 'c1'));

  let b = run(base('b'), { t: 'champ', from: sq('e8'), to: sq('f7') });
  assert.deepEqual(b.castle.b, { k: false, q: false });
  b = run(b, mv('a1', 'a2'), mv('f7', 'e8'), mv('a2', 'a1'));
  illegal(b, mv('e8', 'g8')); illegal(b, mv('e8', 'c8'));
});

test('Rochade: Monarch-Gleiten über die Rochade-Zielfelder ist keine Rochade (Turm bleibt, Recht weg)', () => {
  const s = createPosition({
    pieces: [{ sq: sq('e1'), c: 'w', k: 'k' }, { sq: sq('h1'), c: 'w', k: 'r' }, K('b', 'e8')],
    loadout: { w: { ...NONE, champ: 'k' } }, ply: 16,
    castle: { w: { k: true, q: true }, b: { k: false, q: false } },
  });
  const n = run(s, { t: 'champ', from: sq('e1'), to: sq('g1') });
  assert.equal(n.board[sq('g1')]?.k, 'k');
  assert.equal(n.board[sq('h1')]?.k, 'r', 'Turm wird nicht mitgezogen');
  assert.equal(n.board[sq('f1')], null);
  assert.equal(n.history.at(-1)!.includes('O-O'), false, 'Notation nicht als Rochade');
});

test('Rochade: Kundschafter-Tausch mit dem Eckturm beendet nur dieses Rochaderecht', () => {
  const s = createPosition({
    pieces: [
      K('w', 'e1'), { sq: sq('a1'), c: 'w', k: 'r' }, { sq: sq('h1'), c: 'w', k: 'r' }, { sq: sq('g3'), c: 'w', k: 'n' }, K('b', 'e8'),
    ],
    loadout: { w: { ...NONE, hero: 'n' } },
    castle: { w: { k: true, q: true }, b: { k: false, q: false } },
  });
  const n = run(s, { t: 'hero', from: sq('g3'), target: sq('h1') });
  assert.deepEqual(n.castle.w, { k: false, q: true });
  assert.equal(n.board[sq('h1')]?.k, 'n');
  assert.equal(n.board[sq('g3')]?.k, 'r');
});

// ---------- Patt, Matt, Versteinerung ----------

const FREEZE_BASE = (extraBlack: { sq: number; c: 'b'; k: 'p'; id?: number }[]) => createPosition({
  pieces: [
    K('w', 'a1'), { sq: sq('f7'), c: 'w', k: 'q' }, { sq: sq('e2'), c: 'w', k: 'b' },
    K('b', 'h8'), ...extraBlack,
  ],
  loadout: { w: { ...NONE, hero: 'b' } },
});

test('Patt: Seher versteinert die letzte bewegliche Figur, der König hat keinen Zug', () => {
  const s = FREEZE_BASE([{ sq: sq('b5'), c: 'b', k: 'p' }]);
  assert.equal(s.result, null);
  const n = run(s, { t: 'hero', from: sq('e2'), target: sq('b5') });
  assert.deepEqual(n.result, { winner: null, reason: 'stalemate' });
  assert.equal(inCheck(n, 'b'), false);
});

test('Matt: versteinerte Verteidigerin kann weder schlagen noch blocken', () => {
  const mk = (frozen: boolean) => createPosition({
    pieces: [
      K('b', 'g8'), { sq: sq('f7'), c: 'b', k: 'p' }, { sq: sq('g7'), c: 'b', k: 'p' }, { sq: sq('h7'), c: 'b', k: 'p' },
      { sq: sq('d5'), c: 'b', k: 'q', id: 50 },
      K('w', 'a1'), { sq: sq('a7'), c: 'w', k: 'r' },
    ],
    frozen: frozen ? [{ id: 50, until: 10 }] : [],
  });
  // Ra8+: Dame d5 schlägt (d5-a8) oder blockt, solange sie nicht versteinert ist
  assert.equal(run(mk(false), mv('a7', 'a8')).result, null);
  assert.deepEqual(run(mk(true), mv('a7', 'a8')).result, { winner: 'w', reason: 'mate' });
});

test('Schach: versteinerte Figur greift nicht an (kein Schach)', () => {
  const mk = (frozen: boolean) => createPosition({
    pieces: [K('w', 'a1'), { sq: sq('c3'), c: 'b', k: 'b', id: 60 }, K('b', 'h8')],
    frozen: frozen ? [{ id: 60, until: 10 }] : [],
  });
  assert.equal(inCheck(mk(false), 'w'), true);
  assert.equal(inCheck(mk(true), 'w'), false);
});

test('Schach: unschlagbarer (Bollwerk) Angreifer neben dem König macht Matt', () => {
  const mk = (shielded: boolean) => createPosition({
    pieces: [
      K('b', 'a8'), { sq: sq('a7'), c: 'w', k: 'r', id: 70 }, { sq: sq('b3'), c: 'w', k: 'r' }, K('w', 'h1'),
    ],
    shield: shielded ? [{ id: 70, until: 10 }] : [],
  });
  // Rb3-b1 deckt b7/b8; der König könnte Ra7 schlagen, wenn nicht unschlagbar
  assert.equal(run(mk(false), mv('b3', 'b1')).result, null);
  assert.deepEqual(run(mk(true), mv('b3', 'b1')).result, { winner: 'w', reason: 'mate' });
});

// ---------- Schach durch Karten-Züge ----------

test('Monarch: Gleiten darf Abzugsschach geben (kein Matt), Kundschafter-Tausch mit Schach ist verboten', () => {
  const m = createPosition({
    pieces: [K('w', 'e2'), { sq: sq('e1'), c: 'w', k: 'r' }, K('b', 'e8'), { sq: sq('a8'), c: 'b', k: 'r' }],
    loadout: { w: { ...NONE, champ: 'k' } }, ply: 16,
  });
  const n = run(m, { t: 'champ', from: sq('e2'), to: sq('c2') });
  assert.equal(inCheck(n, 'b'), true);
  assert.equal(n.result, null);
  assert.ok(n.history.at(-1)!.endsWith('+'));

  // Springer e4 tauscht mit Turm c3: der Turm landet auf e4 und gäbe Schach auf e8
  const k = createPosition({
    pieces: [K('w', 'a1'), { sq: sq('e4'), c: 'w', k: 'n' }, { sq: sq('c3'), c: 'w', k: 'r' }, K('b', 'e8')],
    loadout: { w: { ...NONE, hero: 'n' } },
  });
  illegal(k, { t: 'hero', from: sq('e4'), target: sq('c3') });
  // Gegenprobe: ohne Schach (König auf h8) ist derselbe Tausch erlaubt
  const ok = createPosition({
    pieces: [K('w', 'a1'), { sq: sq('e4'), c: 'w', k: 'n' }, { sq: sq('c3'), c: 'w', k: 'r' }, K('b', 'h8')],
    loadout: { w: { ...NONE, hero: 'n' } },
  });
  assert.ok(play(ok, { t: 'hero', from: sq('e4'), target: sq('c3') }));
});

// ---------- Ladungsregel ----------

const chargeAt = (s: State, at: string) => s.board[sq(at)]!.charge;

test('Ladung: nur Figuren der Evolution, nur der eigenen Farbe', () => {
  // Schwarz hat Evo Springer, Weiß keine: weißer Springer in Feindhälfte lädt nicht
  let s = newGame(NONE, { ...NONE, evo: 'n' });
  s = run(s, 'e2e4', 'e7e5', 'g1f3', 'b8c6', 'f3e5');
  assert.equal(chargeAt(s, 'e5'), 0);
  // Evo Bauer: ein Turm in der Feindhälfte lädt nicht
  const r = createPosition({
    pieces: [K('w', 'h1'), { sq: sq('a1'), c: 'w', k: 'r' }, K('b', 'h8')],
    loadout: { w: { ...NONE, evo: 'p' } },
  });
  assert.equal(chargeAt(run(r, 'a1a5'), 'a5'), 0);
});

test('Ladung: Schlagen in der eigenen Hälfte lädt +1 ohne visited; en passant genau +1', () => {
  const c = createPosition({
    pieces: [K('w', 'a1'), { sq: sq('d1'), c: 'w', k: 'n' }, { sq: sq('c3'), c: 'b', k: 'p' }, K('b', 'h8')],
    loadout: { w: { ...NONE, evo: 'n' } },
  });
  const n = run(c, 'd1c3');
  assert.equal(chargeAt(n, 'c3'), 1);
  assert.equal(n.board[sq('c3')]!.visited, undefined);

  const ep = createPosition({
    pieces: [K('w', 'a1'), { sq: sq('e5'), c: 'w', k: 'p' }, { sq: sq('d7'), c: 'b', k: 'p' }, K('b', 'h8')],
    loadout: { w: { ...NONE, evo: 'p' } },
    turn: 'b', ply: 1,
  });
  const e = run(ep, 'd7d5', 'e5d6');
  assert.equal(e.board[sq('d5')], null, 'en passant schlug');
  assert.equal(chargeAt(e, 'd6'), 1, 'Schlag und neues Feld zusammen nur +1');
});

test('Ladung: Schlag auf bereits besuchtem Feld lädt +1, visited bleibt gleich', () => {
  const s = createPosition({
    pieces: [K('w', 'a1'), { sq: sq('e5'), c: 'w', k: 'n', charge: 1, visited: [sq('f7')] }, { sq: sq('f7'), c: 'b', k: 'p' }, K('b', 'h8')],
    loadout: { w: { ...NONE, evo: 'n' } },
  });
  const n = run(s, 'e5f7');
  assert.equal(chargeAt(n, 'f7'), 2);
  assert.deepEqual(n.board[sq('f7')]!.visited, [sq('f7')]);
});

// ---------- Umwandlung ----------

test('Umwandlung: geladener Bauer mit Schlag und Schach ergibt eine frische Figur ohne Ladung und visited', () => {
  const s = createPosition({
    pieces: [K('w', 'a1'), { sq: sq('b7'), c: 'w', k: 'p', charge: 3, visited: [sq('b7')] }, { sq: sq('a8'), c: 'b', k: 'r' }, K('b', 'g8')],
    loadout: { w: { ...NONE, evo: 'p' } },
  });
  const q = run(s, 'b7a8r'); // schlägt Turm, Turm auf a8 gibt Schach entlang der 8. Reihe
  assert.equal(inCheck(q, 'b'), true);
  assert.equal(q.board[sq('a8')]!.k, 'r');
  assert.equal(chargeAt(q, 'a8'), 0);
  assert.equal(q.board[sq('a8')]!.visited, undefined);
  assert.equal(q.board[sq('b7')], null);
  // Unterverwandlung: kein Bauer bleibt, Evolution Turm erst nach 3 neuen Ladungen
  const r = createPosition({
    pieces: [K('w', 'a1'), { sq: sq('b7'), c: 'w', k: 'p', charge: 3 }, K('b', 'g8'), { sq: sq('a8'), c: 'b', k: 'r' }],
    loadout: { w: { ...NONE, evo: 'r' } },
  });
  const t = run(r, 'b7a8r');
  assert.equal(evolved(t, t.board[sq('a8')]!), false);
});

console.log(`${count} Randfall-Tests bestanden`);
