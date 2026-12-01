// Tests der UI-Helfer: node tests/ui.test.ts
import assert from 'node:assert/strict';
import { newGame, play, legalActions, type Action, type Loadout, type State } from '../src/core/chess.ts';
import {
  ownTurnsUntil, pieceStatus, parseNotation, gameEvents,
  isEvoMove, abilityPreview, abilityHint, materialSummary, replayStates, lastActionKind,
} from '../src/lib/ui.ts';

const NONE: Loadout = { evo: null, hero: null, champ: null };
const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
const mv = (s: State, a: string, b: string, promo?: 'q' | 'r' | 'b' | 'n') =>
  play(s, { t: 'move', from: sq(a), to: sq(b), ...(promo ? { promo } : {}) })!;
const empty = (s: State) => { s.board.fill(null); s.castle = { w: { k: false, q: false }, b: { k: false, q: false } }; return s; };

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

test('isEvoMove erkennt nur reine Evolutionszüge', () => {
  // Veteran (Bauer)
  const sp = empty(newGame({ ...NONE, evo: 'p' }, NONE));
  sp.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  sp.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  sp.board[sq('e4')] = { id: 3, c: 'w', k: 'p', charge: 2 };
  assert.equal(isEvoMove(sp, { t: 'move', from: sq('e4'), to: sq('f4') }), true);
  assert.equal(isEvoMove(sp, { t: 'move', from: sq('e4'), to: sq('e5') }), false);
  sp.board[sq('e4')]!.charge = 1;
  assert.equal(isEvoMove(sp, { t: 'move', from: sq('e4'), to: sq('f4') }), false);

  // Wilder Sprung (Springer)
  const sn = empty(newGame({ ...NONE, evo: 'n' }, NONE));
  sn.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  sn.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  sn.board[sq('d4')] = { id: 3, c: 'w', k: 'n', charge: 3 };
  assert.equal(isEvoMove(sn, { t: 'move', from: sq('d4'), to: sq('e7') }), true);
  assert.equal(isEvoMove(sn, { t: 'move', from: sq('d4'), to: sq('g5') }), true);
  assert.equal(isEvoMove(sn, { t: 'move', from: sq('d4'), to: sq('e6') }), false);

  // Farbwechsler (Läufer)
  const sb = empty(newGame({ ...NONE, evo: 'b' }, NONE));
  sb.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  sb.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  sb.board[sq('d4')] = { id: 3, c: 'w', k: 'b', charge: 3 };
  assert.equal(isEvoMove(sb, { t: 'move', from: sq('d4'), to: sq('d5') }), true);
  assert.equal(isEvoMove(sb, { t: 'move', from: sq('d4'), to: sq('f6') }), false);

  // Rammbock (Turm)
  const sr = empty(newGame({ ...NONE, evo: 'r' }, NONE));
  sr.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  sr.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  sr.board[sq('d1')] = { id: 3, c: 'w', k: 'r', charge: 4 };
  sr.board[sq('d3')] = { id: 4, c: 'w', k: 'p', charge: 0 };
  assert.equal(isEvoMove(sr, { t: 'move', from: sq('d1'), to: sq('d2') }), false);
  assert.equal(isEvoMove(sr, { t: 'move', from: sq('d1'), to: sq('d5') }), true);
  assert.equal(isEvoMove(sr, { t: 'hero', from: sq('d1') }), false);
});

test('abilityPreview liefert Vorschaufelder für alle Helden und Champions', () => {
  // Schildträger: Bauer + linke/rechte Nicht-Königs-Verbündete
  const sp = empty(newGame({ ...NONE, hero: 'p' }, NONE));
  sp.board[sq('e2')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  sp.board[sq('d2')] = { id: 2, c: 'w', k: 'p', charge: 0 };
  sp.board[sq('c2')] = { id: 3, c: 'w', k: 'n', charge: 0 };
  sp.board[sq('h8')] = { id: 4, c: 'b', k: 'k', charge: 0 };
  assert.deepEqual(abilityPreview(sp, sq('d2'), 'hero', legalActions(sp)), [sq('c2'), sq('d2')]);

  // Bollwerk: nur eigenes Feld
  const sr = empty(newGame({ ...NONE, hero: 'r' }, NONE));
  sr.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  sr.board[sq('d4')] = { id: 2, c: 'w', k: 'r', charge: 0 };
  sr.board[sq('h8')] = { id: 3, c: 'b', k: 'k', charge: 0 };
  assert.deepEqual(abilityPreview(sr, sq('d4'), 'hero', legalActions(sr)), [sq('d4')]);

  // Seher: gegnerische Diagonalziele
  const sb = empty(newGame({ ...NONE, hero: 'b' }, NONE));
  sb.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  sb.board[sq('c1')] = { id: 2, c: 'w', k: 'b', charge: 0 };
  sb.board[sq('f4')] = { id: 3, c: 'b', k: 'p', charge: 0 };
  sb.board[sq('h8')] = { id: 4, c: 'b', k: 'k', charge: 0 };
  assert.deepEqual(abilityPreview(sb, sq('c1'), 'hero', legalActions(sb)), [sq('f4')]);

  // Kaiserin: legale Springersprung-Felder
  const sqc = empty(newGame({ ...NONE, champ: 'q' }, NONE));
  sqc.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  sqc.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  sqc.board[sq('a8')] = { id: 3, c: 'w', k: 'q', charge: 0 };
  sqc.ply = 10;
  const targets = abilityPreview(sqc, sq('a8'), 'champ', legalActions(sqc)).sort((a, b) => a - b);
  assert.deepEqual(targets, [sq('b6'), sq('c7')].sort((a, b) => a - b));
});

test('abilityHint erklärt präzise, warum keine Fähigkeit nutzbar ist', () => {
  // Gewöhnliche Figur -> null
  const s0 = newGame(NONE, NONE);
  assert.equal(abilityHint(s0, sq('e2'), legalActions(s0)), null);

  // Champion noch in Abklingzeit (5 Züge und 1 Zug)
  const mc = newGame({ ...NONE, champ: 'k' }, NONE);
  assert.equal(abilityHint(mc, sq('e1'), legalActions(mc)), 'Monarch bereit in 5 Zügen');
  mc.ply = 8;
  assert.equal(abilityHint(mc, sq('e1'), legalActions(mc)), 'Monarch bereit in 1 Zug');

  // Eingefrorene Figur
  const fr = empty(newGame({ ...NONE, hero: 'r' }, NONE));
  fr.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  fr.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  fr.board[sq('d4')] = { id: 3, c: 'w', k: 'r', charge: 0 };
  fr.frozen = [{ id: 3, until: 5 }];
  assert.equal(abilityHint(fr, sq('d4'), legalActions(fr)), 'Eingefroren — kann diesen Zug nicht handeln');

  // Kaiserin mit Königsschritt-Beschränkung (2 Züge und 1 Zug)
  const ql = empty(newGame({ ...NONE, champ: 'q' }, NONE));
  ql.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  ql.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  ql.board[sq('d4')] = { id: 3, c: 'w', k: 'q', charge: 0 };
  ql.ply = 12; ql.queenLimit.w = 15; ql.champReady.w = 22;
  assert.equal(abilityHint(ql, sq('d4'), legalActions(ql)), 'Kaiserin zieht noch 2 Züge wie ein König');
  ql.ply = 14;
  assert.equal(abilityHint(ql, sq('d4'), legalActions(ql)), 'Kaiserin zieht noch 1 Zug wie ein König');

  // Held bereits eingesetzt
  const hu = newGame({ ...NONE, hero: 'p' }, NONE);
  hu.heroUsed.w = true;
  assert.equal(abilityHint(hu, sq('e2'), legalActions(hu)), 'Held-Fähigkeit bereits eingesetzt');

  // Held im Schach
  const hc = empty(newGame({ ...NONE, hero: 'p' }, NONE));
  hc.board[sq('e1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  hc.board[sq('a2')] = { id: 2, c: 'w', k: 'p', charge: 0 };
  hc.board[sq('e8')] = { id: 3, c: 'b', k: 'r', charge: 0 };
  hc.board[sq('h8')] = { id: 4, c: 'b', k: 'k', charge: 0 };
  assert.equal(abilityHint(hc, sq('a2'), legalActions(hc)), 'Im Schach — Fähigkeit hebt das Schach nicht auf');

  // Seher ohne Ziel / Kundschafter ohne Ziel
  const se = newGame({ ...NONE, hero: 'b' }, NONE);
  assert.equal(abilityHint(se, sq('c1'), legalActions(se)), 'Kein gegnerisches Ziel auf den Diagonalen');
  const ku = newGame({ ...NONE, hero: 'n' }, NONE);
  assert.equal(abilityHint(ku, sq('g1'), legalActions(ku)), 'Keine eigene Figur in Springer-Reichweite');

  // Bereits nutzbare Fähigkeit -> null
  const ok = newGame({ ...NONE, hero: 'p' }, NONE);
  assert.equal(abilityHint(ok, sq('e2'), legalActions(ok)), null);

  // Champion bereit aber ohne legales Ziel
  const noT = empty(newGame({ ...NONE, champ: 'k' }, NONE));
  noT.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  noT.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  // Alle Felder im Abstand <=2 von a1 blockieren
  let id = 10;
  for (const f of ['a2', 'a3', 'b1', 'b2', 'b3', 'c1', 'c2', 'c3']) noT.board[sq(f)] = { id: id++, c: 'w', k: 'p', charge: 0 };
  noT.ply = 10;
  assert.equal(abilityHint(noT, sq('a1'), legalActions(noT)), 'Kein legales Ziel');
});

test('materialSummary berechnet geschlagene Figuren, Ordnung und Umwandlungen korrekt', () => {
  const s0 = newGame(NONE, NONE);
  assert.deepEqual(materialSummary(s0), { captured: { w: [], b: [] }, diff: { w: 0, b: 0 } });

  // Weiß schlägt Dame und Bauern, Schwarz schlägt Springer
  const s1 = newGame(NONE, NONE);
  s1.board[sq('d8')] = null; // schwarze Dame weg
  s1.board[sq('e7')] = null; // schwarzer Bauer weg
  s1.board[sq('g1')] = null; // weißer Springer weg
  assert.deepEqual(materialSummary(s1), { captured: { w: ['q', 'p'], b: ['n'] }, diff: { w: 7, b: 0 } });

  // Umwandlung erzeugt keine negativen Werte und keinen falschen geschlagenen Bauern
  const sp = newGame(NONE, NONE);
  sp.board[sq('a2')] = null;
  sp.board[sq('a3')] = { id: 99, c: 'w', k: 'q', charge: 0 }; // 2. weiße Dame statt a2-Bauer
  assert.deepEqual(materialSummary(sp), { captured: { w: [], b: [] }, diff: { w: 8, b: 0 } });
});

test('replayStates und lastActionKind für Partieverlauf', () => {
  const w: Loadout = { evo: null, hero: 'p', champ: null };
  const actions: Action[] = [
    { t: 'move', from: sq('e2'), to: sq('e4') },
    { t: 'move', from: sq('d7'), to: sq('d5') },
    { t: 'hero', from: sq('e4') },
  ];
  const states = replayStates(w, NONE, actions);
  assert.equal(states.length, 4);
  assert.equal(lastActionKind(states[0]), null);
  assert.equal(lastActionKind(states[1]), 'move');
  assert.equal(lastActionKind(states[3]), 'hero');
  assert.equal(states[3].ply, 3);
  assert.equal(states[3].heroUsed.w, true);
});

test('Ereignisse für Klänge (inkl. Rochade, Umwandlung, Evo, Remis)', () => {
  const s0 = newGame(NONE, NONE);
  const s1 = mv(s0, 'e2', 'e4');
  assert.deepEqual(gameEvents(s0, s1), ['move']);
  const s2 = mv(s1, 'd7', 'd5');
  const s3 = mv(s2, 'e4', 'd5');
  assert.deepEqual(gameEvents(s2, s3), ['capture']);
  assert.deepEqual(gameEvents(s0, s3), [], 'Sprung über mehrere Züge');

  // Rochade -> 'castle'
  let c = mv(mv(mv(mv(mv(mv(s0, 'e2', 'e4'), 'a7', 'a6'), 'g1', 'f3'), 'a6', 'a5'), 'f1', 'e2'), 'a5', 'a4');
  assert.deepEqual(gameEvents(c, mv(c, 'e1', 'g1')), ['castle']);

  // Stille Umwandlung -> 'promote', Schlag-Umwandlung -> ['capture', 'promote'] (+ 'check' bei Schach)
  const pr = empty(newGame(NONE, NONE));
  pr.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  pr.board[sq('h6')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  pr.board[sq('e7')] = { id: 3, c: 'w', k: 'p', charge: 0 };
  pr.board[sq('f8')] = { id: 4, c: 'b', k: 'r', charge: 0 };
  assert.deepEqual(gameEvents(pr, mv(pr, 'e7', 'e8', 'q')), ['promote']);
  assert.deepEqual(gameEvents(pr, mv(pr, 'e7', 'f8', 'r')), ['capture', 'promote']);
  assert.deepEqual(gameEvents(pr, mv(pr, 'e7', 'f8', 'q')), ['capture', 'promote', 'check']);

  // Matt, Aufgabe, Schach
  let f = mv(mv(mv(s0, 'f2', 'f3'), 'e7', 'e5'), 'g2', 'g4');
  const mate = mv(f, 'd8', 'h4');
  assert.deepEqual(gameEvents(f, mate), ['move', 'end']);
  const res = play(s1, { t: 'resign', c: 'b' })!;
  assert.deepEqual(gameEvents(s1, res), ['end']);
  f = mv(mv(s0, 'e2', 'e4'), 'f7', 'f6');
  assert.deepEqual(gameEvents(f, mv(f, 'd1', 'h5')), ['move', 'check']);
});

console.log(count + ' UI-Tests bestanden');
