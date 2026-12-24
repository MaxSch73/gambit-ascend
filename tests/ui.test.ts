// Tests der UI-Helfer: node --no-warnings tests/ui.test.ts
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import {
  CHAMPS, CHAMP_FIRST_PLY, EVOS, HEROES, createPosition, newGame, play, replayStates, legalActions,
  type Action, type Loadout, type State,
} from '../src/core/chess.ts';
import {
  ownTurnsUntil, champUnlockingSoon, pieceStatus, parseNotation, gameEvents,
  isEvoMove, abilityPreview, abilityHint, materialSummary, lastActionKind,
  squareLabel, squareAt, drawColor, toggleDrawing, previewDrawings, sameLoadout, moveAnnouncement, speakable, lastAbility, selection, abilityClick, premoveTargets, resolvePremove, puzzleTitle, opponentAbility, opponentEvolution, otherGist, type Drawing,
} from '../src/lib/ui.ts';
import { PIECE_SETS } from '../src/lib/looks.ts';

const NONE: Loadout = { evo: null, hero: null, champ: null };
const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
const mv = (s: State, a: string, b: string, promo?: 'q' | 'r' | 'b' | 'n') =>
  play(s, { t: 'move', from: sq(a), to: sq(b), ...(promo ? { promo } : {}) })!;

let count = 0;
const test = (name: string, fn: () => void) => { fn(); count++; console.log('ok', name); };

test('eigene Züge bis zur Bereitschaft & champUnlockingSoon-Telegraph', () => {
  assert.equal(ownTurnsUntil(0, CHAMP_FIRST_PLY, 'w'), 8);
  assert.equal(ownTurnsUntil(0, CHAMP_FIRST_PLY, 'b'), 8);
  assert.equal(ownTurnsUntil(2, CHAMP_FIRST_PLY, 'b'), 7);
  assert.equal(ownTurnsUntil(16, CHAMP_FIRST_PLY, 'w'), 0);

  const none = newGame(NONE, NONE);
  none.ply = 14;
  assert.equal(champUnlockingSoon(none, 'w'), false);

  const s = newGame({ ...NONE, champ: 'k' }, { ...NONE, champ: 'q' });
  assert.equal(champUnlockingSoon(s, 'w'), false);
  s.ply = 12;
  assert.equal(champUnlockingSoon(s, 'w'), false, 'noch 2 Züge entfernt');
  s.ply = 14;
  assert.equal(champUnlockingSoon(s, 'w'), true, 'Weiß 1 Zug vor Freischaltung');
  assert.equal(champUnlockingSoon(s, 'b'), true, 'Schwarz 1 Zug vor Freischaltung');
  s.ply = 15;
  assert.equal(champUnlockingSoon(s, 'w'), false, 'Weiß bereits bereit (wait=0)');
  assert.equal(champUnlockingSoon(s, 'b'), true, 'Schwarz noch 1 Zug');
  s.ply = 16;
  assert.equal(champUnlockingSoon(s, 'w'), false);
  assert.equal(champUnlockingSoon(s, 'b'), false);
});

test('Status zeigt Evo, Held und Champion für beide Seiten (inkl. Kampfladung)', () => {
  let s = newGame({ evo: 'n', hero: 'b', champ: 'k' }, { evo: null, hero: null, champ: 'q' });
  const knight = s.board[6]!;
  assert.deepEqual(pieceStatus(s, knight).evo, { need: EVOS.n!.need, charge: 0, full: false, near: false });
  assert.equal(pieceStatus(s, s.board[2]!).hero, true);
  assert.deepEqual(pieceStatus(s, s.board[4]!).champ, { ready: false, wait: 8 });
  assert.deepEqual(pieceStatus(s, s.board[59]!).champ, { ready: false, wait: 8 });
  // Zug auf eigene Hälfte (g1-f3) lädt NICHT auf
  s = play(s, { t: 'move', from: sq('g1'), to: sq('f3') })!;
  assert.equal(pieceStatus(s, s.board[sq('f3')]!).evo!.charge, 0);
  // Vorstoß in gegnerische Hälfte (f3-g5) gibt +1 Kampfladung
  s = play(s, { t: 'move', from: sq('a7'), to: sq('a6') })!;
  s = play(s, { t: 'move', from: sq('f3'), to: sq('g5') })!;
  assert.equal(pieceStatus(s, s.board[sq('g5')]!).evo!.charge, 1);
});

test('Champion gilt als bereit, wenn kein eigener Zug mehr dazwischen liegt', () => {
  const s = newGame({ ...NONE, champ: 'k' }, NONE);
  s.ply = 15; s.turn = 'b';
  assert.deepEqual(pieceStatus(s, s.board[4]!).champ, { ready: true, wait: 0 });
});

test('Schild zählt gegnerische Restzüge, Versteinerung eigene Restzüge, Evo-Vorwarnung', () => {
  const s = newGame({ evo: 'n', hero: null, champ: null }, NONE);
  const pawn = s.board[sq('e2')]!, black = s.board[sq('e7')]!;
  s.shield = [{ id: pawn.id, until: 4 }];
  s.frozen = [{ id: black.id, until: 4 }];
  assert.equal(pieceStatus(s, pawn).shield, 2, 'Schwarz zieht noch bei Halbzug 1 und 3');
  assert.equal(pieceStatus(s, black).frozen, 2, 'Schwarz setzt bei Halbzug 1 und 3 aus');
  assert.equal(pieceStatus(s, s.board[sq('d2')]!).shield, 0);
  s.ply = 4;
  assert.equal(pieceStatus(s, pawn).shield, 0, 'abgelaufen');
  const knight = s.board[sq('g1')]!;
  assert.equal(pieceStatus(s, knight).evo!.near, false);
  s.board[sq('g1')] = { ...knight, charge: EVOS.n!.need - 1 };
  assert.equal(pieceStatus(s, s.board[sq('g1')]!).evo!.near, true, 'ein Treffer fehlt');
});

test('Feldbeschriftung nennt Figur, Zielfeld und jeden sichtbaren Zustand', () => {
  const s = newGame({ evo: 'n', hero: 'r', champ: 'k' }, { ...NONE, champ: 'q' });
  const label = (n: string, target = false) => squareLabel(s, sq(n), 'de', target);
  assert.equal(label('e4'), 'e4');
  assert.equal(label('e4', true), 'e4, Zug möglich');
  assert.equal(label('d2'), 'd2, weißer Bauer');
  assert.equal(label('g1'), 'g1, weißer Springer, Ladung 0 von ' + EVOS.n!.need);
  assert.equal(label('h1'), 'h1, weißer Turm, Held verfügbar');
  assert.equal(label('e1'), 'e1, weißer König, Champion bereit in 8 Zügen');
  s.board[sq('g1')]!.charge = EVOS.n!.need;
  assert.equal(label('g1'), 'g1, weißer Springer, entwickelt');
  s.shield = [{ id: s.board[sq('h1')]!.id, until: 4 }];
  s.frozen = [{ id: s.board[sq('h1')]!.id, until: 3 }];
  s.heroUsed.w = true;
  assert.equal(label('h1', true), 'h1, weißer Turm, Schild noch 2 gegnerische Züge, versteinert noch 2 Züge, Zug möglich');
  s.ply = 15; s.turn = 'b';
  assert.equal(label('e1'), 'e1, weißer König, Champion bereit');
  s.queenLimit.b = 18;
  assert.equal(label('d8'), 'd8, schwarze Dame, Champion bereit in 1 Zug, zieht noch 2 Züge nur wie ein König');
  assert.equal(squareLabel(s, sq('h1'), 'en', false), 'h1, white Rook');
});

test('Feldbeschriftung nennt das Schach am König der Seite am Zug', () => {
  const s = createPosition({ pieces: [{ sq: sq('e1'), c: 'w', k: 'k' }, { sq: sq('e8'), c: 'b', k: 'r' }, { sq: sq('a8'), c: 'b', k: 'k' }] });
  assert.equal(squareLabel(s, sq('e1'), 'de', false), 'e1, weißer König, im Schach');
  assert.equal(squareLabel(s, sq('e1'), 'en', false), 'e1, white King, in check');
  assert.equal(squareLabel(s, sq('a8'), 'de', false), 'a8, schwarzer König');
});

test('Notation wird für die Anzeige zerlegt', () => {
  assert.deepEqual(parseNotation('★ Seher c1→f4'), { icon: 'hero', text: 'Seher c1→f4', evo: false });
  assert.deepEqual(parseNotation('♛ Kaiserin d1→e3+'), { icon: 'champ', text: 'Kaiserin d1→e3+', evo: false });
  assert.deepEqual(parseNotation('Sg1-f3 ⚡+'), { icon: null, text: 'Sg1-f3+', evo: true });
  assert.deepEqual(parseNotation('e2-e4'), { icon: null, text: 'e2-e4', evo: false });
});

test('isEvoMove erkennt nur reine Evolutionszüge (inkl. Veteran-7.-Reihe & Farbwechsler leer)', () => {
  // Veteran (Bauer): seitwärts auf leeres Feld, nicht auf 7. Reihe, nicht auf besetztes Feld
  const sp = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('e4'), c: 'w', k: 'p', charge: EVOS.p!.need },
      { sq: sq('d4'), c: 'b', k: 'p' },
      { sq: sq('e7'), c: 'w', k: 'p', charge: EVOS.p!.need },
    ],
    loadout: { w: { ...NONE, evo: 'p' } },
  });
  assert.equal(isEvoMove(sp, { t: 'move', from: sq('e4'), to: sq('f4') }), true);
  assert.equal(isEvoMove(sp, { t: 'move', from: sq('e4'), to: sq('d4') }), false, 'besetztes Feld kein Veteran-Zug');
  assert.equal(isEvoMove(sp, { t: 'move', from: sq('e4'), to: sq('e5') }), false);
  assert.equal(isEvoMove(sp, { t: 'move', from: sq('e7'), to: sq('f7') }), false, '7. Reihe kein Veteran-Zug');
  sp.board[sq('e4')]!.charge = EVOS.p!.need - 1;
  assert.equal(isEvoMove(sp, { t: 'move', from: sq('e4'), to: sq('f4') }), false);

  // Wilder Sprung (Springer)
  const sn = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('d4'), c: 'w', k: 'n', charge: EVOS.n!.need },
    ],
    loadout: { w: { ...NONE, evo: 'n' } },
  });
  assert.equal(isEvoMove(sn, { t: 'move', from: sq('d4'), to: sq('e7') }), true);
  assert.equal(isEvoMove(sn, { t: 'move', from: sq('d4'), to: sq('g5') }), true);
  assert.equal(isEvoMove(sn, { t: 'move', from: sq('d4'), to: sq('e6') }), false);

  // Farbwechsler (Läufer): 1 Feld gerade NUR auf leeres Feld
  const sb = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('d4'), c: 'w', k: 'b', charge: EVOS.b!.need },
      { sq: sq('c4'), c: 'b', k: 'p' },
    ],
    loadout: { w: { ...NONE, evo: 'b' } },
  });
  assert.equal(isEvoMove(sb, { t: 'move', from: sq('d4'), to: sq('d5') }), true);
  assert.equal(isEvoMove(sb, { t: 'move', from: sq('d4'), to: sq('c4') }), false, 'besetztes Feld kein Farbwechsler-Zug');
  assert.equal(isEvoMove(sb, { t: 'move', from: sq('d4'), to: sq('f6') }), false);

  // Rammbock (Turm)
  const sr = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('d1'), c: 'w', k: 'r', charge: EVOS.r!.need },
      { sq: sq('d3'), c: 'w', k: 'p' },
    ],
    loadout: { w: { ...NONE, evo: 'r' } },
  });
  assert.equal(isEvoMove(sr, { t: 'move', from: sq('d1'), to: sq('d2') }), false);
  assert.equal(isEvoMove(sr, { t: 'move', from: sq('d1'), to: sq('d5') }), true);
  assert.equal(isEvoMove(sr, { t: 'hero', from: sq('d1') }), false);
});

test('abilityPreview liefert Vorschaufelder für alle Helden und Champions (inkl. neue Regeln)', () => {
  // Schildträger
  const sp = createPosition({
    pieces: [
      { sq: sq('e2'), c: 'w', k: 'k' },
      { sq: sq('d2'), c: 'w', k: 'p' },
      { sq: sq('c2'), c: 'w', k: 'n' },
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, hero: 'p' } },
  });
  assert.deepEqual(abilityPreview(sp, sq('d2'), 'hero', legalActions(sp)), [sq('c2'), sq('d2')]);

  // Bollwerk
  const sr = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('d4'), c: 'w', k: 'r' },
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, hero: 'r' } },
  });
  assert.deepEqual(abilityPreview(sr, sq('d4'), 'hero', legalActions(sr)), [sq('d4')]);

  // Kundschafter: nur R/B/N, nicht Dame oder Bauer
  const sn = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('d4'), c: 'w', k: 'n' },
      { sq: sq('c2'), c: 'w', k: 'q' },
      { sq: sq('e2'), c: 'w', k: 'p' },
      { sq: sq('f3'), c: 'w', k: 'r' },
    ],
    loadout: { w: { ...NONE, hero: 'n' } },
  });
  assert.deepEqual(abilityPreview(sn, sq('d4'), 'hero', legalActions(sn)), [sq('f3')]);
  // Nach dem Tausch kennt das Brett die Karte aus den Karten des Ziehenden, nicht aus dem Springerabstand
  assert.equal(lastAbility(sn), null);
  const swapped = play(sn, { t: 'hero', from: sq('d4'), target: sq('f3') })!;
  assert.deepEqual(lastAbility(swapped), { slot: 'hero', kind: 'n' });

  // Seher
  const sb = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('c1'), c: 'w', k: 'b' },
      { sq: sq('f4'), c: 'b', k: 'p' },
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, hero: 'b' } },
  });
  assert.deepEqual(abilityPreview(sb, sq('c1'), 'hero', legalActions(sb)), [sq('f4')]);
  assert.deepEqual(lastAbility(play(sb, { t: 'hero', from: sq('c1'), target: sq('f4') })!), { slot: 'hero', kind: 'b' });
  // Hinweis und Aktionen lesen dieselbe Zielregel (heroTargets): ohne Gegner auf der Diagonale kein Seher-Ziel
  const sbEmpty = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('c1'), c: 'w', k: 'b' },
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, hero: 'b' } },
  });
  assert.equal(abilityHint(sbEmpty, sq('c1'), legalActions(sbEmpty)), 'Keine gegnerische Figur auf den Diagonalen');

  // Gegner hinter einer anderen Figur: die Diagonale ist blockiert, nicht leer
  const seerOn = (...extra: { sq: number; c: 'w' | 'b'; k: 'p' | 'r' }[]) => createPosition({
    pieces: [{ sq: sq('a1'), c: 'w', k: 'k' }, { sq: sq('c1'), c: 'w', k: 'b' }, { sq: sq('a8'), c: 'b', k: 'k' }, ...extra],
    loadout: { w: { ...NONE, hero: 'b' } },
  });
  const blocked = seerOn({ sq: sq('d2'), c: 'w', k: 'p' }, { sq: sq('f4'), c: 'b', k: 'r' });
  assert.equal(abilityHint(blocked, sq('c1'), legalActions(blocked)), 'Diagonale blockiert: Der Seher trifft nur die erste Figur');
  assert.equal(abilityHint(blocked, sq('c1'), legalActions(blocked), 'en'), 'Diagonal blocked: the Seer only reaches the first piece');

  // Nur der gegnerische König steht frei auf der Diagonale: er ist kein Ziel
  const kingOnly = createPosition({
    pieces: [{ sq: sq('a1'), c: 'w', k: 'k' }, { sq: sq('c1'), c: 'w', k: 'b' }, { sq: sq('h6'), c: 'b', k: 'k' }],
    loadout: { w: { ...NONE, hero: 'b' } },
  });
  assert.equal(abilityHint(kingOnly, sq('c1'), legalActions(kingOnly)), 'Den König kann der Seher nicht versteinern');
  assert.equal(abilityHint(kingOnly, sq('c1'), legalActions(kingOnly), 'en'), 'The Seer can’t petrify the king');

  // Monarch: nur freie 1-2-Feld-Gleitzüge (keine Sprünge über Figuren!)
  const sm = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('a2'), c: 'w', k: 'p' }, // blockiert a3
      { sq: sq('b2'), c: 'w', k: 'p' }, // blockiert c3
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, champ: 'k' } },
    ply: 16,
  });
  assert.deepEqual(abilityPreview(sm, sq('a1'), 'champ', legalActions(sm)).sort((a, b) => a - b), [sq('b1'), sq('c1')]);

  // Kaiserin: legale Springersprung-Felder ohne Schach
  const sqc = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('a8'), c: 'w', k: 'q' },
    ],
    loadout: { w: { ...NONE, champ: 'q' } },
    ply: 16,
  });
  const targets = abilityPreview(sqc, sq('a8'), 'champ', legalActions(sqc)).sort((a, b) => a - b);
  assert.deepEqual(targets, [sq('b6'), sq('c7')].sort((a, b) => a - b));
});

test('abilityHint erklärt präzise alle neuen Regeln (DE & EN)', () => {
  const s0 = newGame(NONE, NONE);
  assert.equal(abilityHint(s0, sq('e2'), legalActions(s0)), null);

  // Champion noch in Abklingzeit (8 Züge und 1 Zug)
  const mc = newGame({ ...NONE, champ: 'k' }, NONE);
  assert.equal(abilityHint(mc, sq('e1'), legalActions(mc)), 'Monarch bereit in 8 Zügen');
  assert.equal(abilityHint(mc, sq('e1'), legalActions(mc), 'en'), 'Monarch ready in 8 turns');
  mc.ply = 14;
  assert.equal(abilityHint(mc, sq('e1'), legalActions(mc)), 'Monarch bereit in 1 Zug');

  // Eingefrorene Figur
  const fr = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k', id: 1 },
      { sq: sq('h8'), c: 'b', k: 'k', id: 2 },
      { sq: sq('d4'), c: 'w', k: 'r', id: 3 },
    ],
    loadout: { w: { ...NONE, hero: 'r' } },
    frozen: [{ id: 3, until: 5 }],
  });
  assert.equal(abilityHint(fr, sq('d4'), legalActions(fr)), 'Versteinert, kann in diesem Zug nicht ziehen');

  // Kaiserin mit Königsschritt-Beschränkung
  const ql = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('d4'), c: 'w', k: 'q' },
    ],
    loadout: { w: { ...NONE, champ: 'q' } },
    ply: 18,
    queenLimit: { w: 21, b: 0 },
    champReady: { w: 32, b: 16 },
  });
  assert.equal(abilityHint(ql, sq('d4'), legalActions(ql)), 'Kaiserin zieht noch 2 Züge wie ein König');
  ql.ply = 20;
  assert.equal(abilityHint(ql, sq('d4'), legalActions(ql)), 'Kaiserin zieht noch 1 Zug wie ein König');

  // Kaiserin im Schach -> gesperrt!
  const qCheck = createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' },
      { sq: sq('d3'), c: 'w', k: 'q' },
      { sq: sq('e8'), c: 'b', k: 'r' },
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, champ: 'q' } },
    ply: 16,
  });
  assert.equal(abilityHint(qCheck, sq('d3'), legalActions(qCheck)), 'Du stehst im Schach, und die Fähigkeit hilft nicht dagegen');
  assert.equal(abilityHint(qCheck, sq('d3'), legalActions(qCheck), 'en'), 'You’re in check, and this ability doesn’t help');

  // Held bereits eingesetzt
  const hu = newGame({ ...NONE, hero: 'p' }, NONE);
  hu.heroUsed.w = true;
  assert.equal(abilityHint(hu, sq('e2'), legalActions(hu)), 'Heldenfähigkeit schon eingesetzt');

  // Held im Schach
  const hc = createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' },
      { sq: sq('a2'), c: 'w', k: 'p' },
      { sq: sq('e8'), c: 'b', k: 'r' },
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, hero: 'p' } },
  });
  assert.equal(abilityHint(hc, sq('a2'), legalActions(hc)), 'Du stehst im Schach, und die Fähigkeit hilft nicht dagegen');

  // Seher ohne Ziel / Kundschafter ohne R/B/N-Partner (Dame zählt nicht!)
  const se = newGame({ ...NONE, hero: 'b' }, NONE);
  assert.equal(abilityHint(se, sq('c1'), legalActions(se)), 'Keine gegnerische Figur auf den Diagonalen');
  const kuOnlyQ = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('d4'), c: 'w', k: 'n' },
      { sq: sq('c2'), c: 'w', k: 'q' },
    ],
    loadout: { w: { ...NONE, hero: 'n' } },
  });
  assert.equal(abilityHint(kuOnlyQ, sq('d4'), legalActions(kuOnlyQ)), 'Keine eigene Figur in Springer-Reichweite');

  // Kundschafter hat eigenen Turm, aber einziger Tausch gäbe Schach -> 'Kein legales Ziel'
  const kuCheck = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('e8'), c: 'b', k: 'k' },
      { sq: sq('e4'), c: 'w', k: 'n' },
      { sq: sq('c5'), c: 'w', k: 'r' },
    ],
    loadout: { w: { ...NONE, hero: 'n' } },
  });
  assert.equal(abilityHint(kuCheck, sq('e4'), legalActions(kuCheck)), 'Kein legales Ziel');

  // Monarch blockiert durch nur 3 Nachbarfiguren (Gleiten kann nicht springen!) -> 'Kein legales Ziel'
  const noT = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('a2'), c: 'w', k: 'p' },
      { sq: sq('b1'), c: 'w', k: 'p' },
      { sq: sq('b2'), c: 'w', k: 'p' },
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, champ: 'k' } },
    ply: 16,
  });
  assert.equal(abilityHint(noT, sq('a1'), legalActions(noT)), 'Kein legales Ziel');

  // Bereits nutzbare Fähigkeit -> null
  const ok = newGame({ ...NONE, hero: 'p' }, NONE);
  assert.equal(abilityHint(ok, sq('e2'), legalActions(ok)), null);
});

test('materialSummary berechnet geschlagene Figuren, Ordnung und Umwandlungen korrekt', () => {
  const s0 = newGame(NONE, NONE);
  assert.deepEqual(materialSummary(s0), { captured: { w: [], b: [] }, diff: { w: 0, b: 0 } });

  const s1 = newGame(NONE, NONE);
  s1.board[sq('d8')] = null;
  s1.board[sq('e7')] = null;
  s1.board[sq('g1')] = null;
  assert.deepEqual(materialSummary(s1), { captured: { w: ['q', 'p'], b: ['n'] }, diff: { w: 7, b: 0 } });

  const sp = newGame(NONE, NONE);
  sp.board[sq('a2')] = null;
  sp.board[sq('a3')] = { id: 99, c: 'w', k: 'q', charge: 0 };
  assert.deepEqual(materialSummary(sp), { captured: { w: [], b: [] }, diff: { w: 8, b: 0 } });
});

test('replayStates und lastActionKind für Partieverlauf', () => {
  const w: Loadout = { evo: null, hero: 'p', champ: null };
  const actions: Action[] = [
    { t: 'move', from: sq('e2'), to: sq('e4') },
    { t: 'move', from: sq('d7'), to: sq('d5') },
    { t: 'hero', from: sq('e4') },
  ];
  const states = replayStates(w, NONE, actions)!;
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
  assert.deepEqual(gameEvents(s0, s3), []);

  const c = mv(mv(mv(mv(mv(mv(s0, 'e2', 'e4'), 'a7', 'a6'), 'g1', 'f3'), 'a6', 'a5'), 'f1', 'e2'), 'a5', 'a4');
  assert.deepEqual(gameEvents(c, mv(c, 'e1', 'g1')), ['castle']);

  const pr = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h6'), c: 'b', k: 'k' },
      { sq: sq('e7'), c: 'w', k: 'p' },
      { sq: sq('f8'), c: 'b', k: 'r' },
    ],
  });
  assert.deepEqual(gameEvents(pr, mv(pr, 'e7', 'e8', 'q')), ['promote']);
  assert.deepEqual(gameEvents(pr, mv(pr, 'e7', 'f8', 'r')), ['capture', 'promote']);
  assert.deepEqual(gameEvents(pr, mv(pr, 'e7', 'f8', 'q')), ['capture', 'promote', 'check']);

  let f = mv(mv(mv(s0, 'f2', 'f3'), 'e7', 'e5'), 'g2', 'g4');
  const mate = mv(f, 'd8', 'h4');
  assert.deepEqual(gameEvents(f, mate), ['move', 'end']);
  const res = play(s1, { t: 'resign', c: 'b' })!;
  assert.deepEqual(gameEvents(s1, res), ['end']);
  f = mv(mv(s0, 'e2', 'e4'), 'f7', 'f6');
  assert.deepEqual(gameEvents(f, mv(f, 'd1', 'h5')), ['move', 'check']);
});

test('Zeichnen: Feld aus Koordinate, Farbe aus Modifier, Umschalten', () => {
  assert.equal(squareAt(0.01, 0.99, false), sq('a1'));
  assert.equal(squareAt(0.99, 0.01, false), sq('h8'));
  assert.equal(squareAt(0.01, 0.99, true), sq('h8'));
  assert.equal(squareAt(0.99, 0.01, true), sq('a1'));
  assert.equal(squareAt(0.3, 0.6, false), sq('c4'));
  assert.equal(squareAt(1, 0.5, false), -1);
  assert.equal(squareAt(-0.01, 0.5, true), -1);

  const no = { shiftKey: false, altKey: false, ctrlKey: false, metaKey: false };
  assert.equal(drawColor(no), 'green');
  assert.equal(drawColor({ ...no, shiftKey: true }), 'red');
  assert.equal(drawColor({ ...no, ctrlKey: true }), 'blue');
  assert.equal(drawColor({ ...no, altKey: true, shiftKey: true }), 'violet');

  const arrow: Drawing = { from: sq('e2'), to: sq('e4'), color: 'green' };
  let l = toggleDrawing([], arrow);
  assert.deepEqual(l, [arrow]);
  l = toggleDrawing(l, { ...arrow, color: 'red' });
  assert.deepEqual(l, [{ ...arrow, color: 'red' }]);
  l = toggleDrawing(l, { from: sq('e4'), to: sq('e4'), color: 'green' });
  assert.equal(l.length, 2);
  l = toggleDrawing(l, { ...arrow, color: 'red' });
  assert.deepEqual(l, [{ from: sq('e4'), to: sq('e4'), color: 'green' }]);
  assert.deepEqual(toggleDrawing(l, l[0]), []);
});

test('previewDrawings zeigt Pfeile live beim Ziehen, aber Kreise erst beim Loslassen', () => {
  const circleE4: Drawing = { from: sq('e4'), to: sq('e4'), color: 'green' };
  assert.deepEqual(previewDrawings([], null), []);

  // Rechtsklick gedrückt (pointerdown auf e4, from === to): noch KEIN Kreis sichtbar!
  assert.deepEqual(previewDrawings([], circleE4), []);
  // Auch ein bereits vorhandener Kreis auf e4 flackert beim Drücken für einen Pfeilstart nicht weg:
  assert.deepEqual(previewDrawings([circleE4], circleE4), [circleE4]);

  // Weiterziehen auf f6 (from !== to): Pfeil wird sofort live als Vorschau gezeigt
  const dragArrow: Drawing = { from: sq('e4'), to: sq('f6'), color: 'green' };
  assert.deepEqual(previewDrawings([circleE4], dragArrow), [circleE4, dragArrow]);

  // Vom Brett gezogen (to < 0) oder zurück aufs Startfeld (to === from): keine Vorschau
  assert.deepEqual(previewDrawings([circleE4], { from: sq('e4'), to: -1, color: 'green' }), [circleE4]);
  assert.deepEqual(previewDrawings([], { from: sq('e4'), to: sq('e4'), color: 'red' }), []);

  // Erst beim Loslassen (pointerup) setzt toggleDrawing den Kreis:
  assert.deepEqual(toggleDrawing([], circleE4), [circleE4]);
});

test('jedes Figuren-Set hat alle 12 Figuren und eine Lizenz', () => {
  assert.deepEqual(readdirSync(new URL('../src/assets/pieces/', import.meta.url)).sort(), PIECE_SETS.map((p) => p.id).sort(), 'Ordner und PIECE_SETS passen nicht zusammen');
  for (const { id: set } of PIECE_SETS) {
    const dir = new URL(`../src/assets/pieces/${set}/`, import.meta.url);
    const files = readdirSync(dir);
    for (const c of 'wb') for (const k of 'KQRBNP') assert.ok(files.includes(`${c}${k}.svg`), `${set}/${c}${k}.svg`);
    assert.ok(existsSync(new URL('LICENSE', dir)), `${set}/LICENSE`);
  }
});

test('sameLoadout erkennt die Spiegelpartie', () => {
  const lo: Loadout = { evo: 'n', hero: 'b', champ: 'q' };
  assert.equal(sameLoadout(lo, { ...lo }), true);
  assert.equal(sameLoadout(lo, { ...lo, hero: 'r' }), false);
  assert.equal(sameLoadout(NONE, NONE), true);
});

test('Ansagen ohne Symbole: Fähigkeiten, Figurinen und Entwicklung werden zu Wörtern', () => {
  assert.equal(moveAnnouncement(['♚ Monarch e1→e3'], 'b', false, 'en'), 'White: Monarch e1→e3');
  assert.equal(moveAnnouncement(['★ Bollwerk h1'], 'b', false, 'de'), 'Weiß: Bollwerk h1');
  assert.equal(speakable('♛ Kaiserin d1→d8', 'de'), 'Kaiserin d1→d8');
  assert.equal(speakable('♞f3+ ⚡', 'de'), 'Sf3+, entwickelt');
  assert.equal(speakable('e8=♛', 'en'), 'e8=Q');
});

test('moveAnnouncement: nennt die Seite, die gezogen hat, und das Partieende', () => {
  assert.equal(moveAnnouncement([], 'w', false, 'de'), '');
  assert.equal(moveAnnouncement(['e4'], 'b', false, 'de'), 'Weiß: e4');
  assert.equal(moveAnnouncement(['e4', 'e5'], 'w', false, 'en'), 'Black: e5');
  assert.equal(moveAnnouncement(['f3', 'e5', 'g4', 'Dh4#'], 'w', true, 'de'), 'Schwarz: Dh4#. Partie beendet');
});

test('selection: Auswahl, Evolutionsfelder, Vorschau und Zieltext (Partie und Rätsel)', () => {
  const s0 = newGame({ evo: 'n', hero: 'n', champ: 'q' }, NONE);
  const legal = legalActions(s0);
  const none = selection(s0, legal, null, null, null);
  assert.deepEqual([none.fromSel, none.heroHere, none.champHere, none.evoMoves, none.preview, none.aim], [[], [], [], undefined, null, null]);
  const g1 = selection(s0, legal, sq('g1'), null, null);
  assert.equal(g1.selKind, 'n');
  assert.ok(g1.fromSel.length >= 2 && g1.fromSel.every((a) => a.t !== 'resign' && a.from === sq('g1')));
  assert.equal(g1.heroHere.length > 0, legal.some((a) => a.t === 'hero' && a.from === sq('g1')));
  const hover = selection(s0, legal, sq('g1'), null, 'hero');
  assert.deepEqual(hover.preview?.squares ?? [], abilityPreview(s0, sq('g1'), 'hero', legal));
  assert.equal(selection(s0, legal, sq('g1'), 'hero', 'hero').preview, null, 'bei laufender Zielwahl keine Vorschau');
  assert.equal(selection(s0, legal, sq('g1'), 'hero', null).aim, 'aimHeroN');
  assert.equal(selection(s0, legal, sq('a1'), 'hero', null).aim, 'aimDefault');
});

test('abilityClick: Held ohne Ziel wirkt sofort, sonst Zielwahl umschalten', () => {
  const now = { t: 'hero', from: 0 } as const;
  assert.deepEqual(abilityClick([now], 'hero', null), { act: now });
  const aimed = [{ t: 'hero', from: 1, target: 18 } as const];
  assert.deepEqual(abilityClick(aimed, 'hero', null), { abil: 'hero' });
  assert.deepEqual(abilityClick(aimed, 'hero', 'hero'), { abil: null });
  assert.deepEqual(abilityClick(aimed, 'champ', 'hero'), { abil: 'champ' });
});

test('Vorzug: nur Figurenzüge vormerken, nach der Antwort einlösen oder verwerfen', () => {
  const s1 = mv(newGame(NONE, NONE), 'e2', 'e4'); // Schwarz am Zug, Weiß merkt vor
  const t = premoveTargets(s1, 'w');
  assert.ok(t.every((a) => a.t === 'move'));
  assert.ok(t.some((a) => a.from === sq('d2') && a.to === sq('d4')));
  // Eingelöst, wenn der Zug nach der Antwort noch legal ist
  const s2 = mv(s1, 'e7', 'e5');
  const d4 = resolvePremove(legalActions(s2), { t: 'move', from: sq('d2'), to: sq('d4') });
  assert.deepEqual(d4, { t: 'move', from: sq('d2'), to: sq('d4') });
  // Verworfen, wenn die Antwort ihn verbaut: e4-e5 ist nach ...e5 blockiert
  assert.equal(resolvePremove(legalActions(s2), { t: 'move', from: sq('e4'), to: sq('e5') }), null);
  // Kein En passant vormerken: Stellung mit möglichem En passant für Weiß
  const ep = mv(mv(mv(s1, 'a7', 'a6'), 'e4', 'e5'), 'd7', 'd5'); // Weiß am Zug, exd6 e.p. möglich
  const epOpp = { ...ep, turn: 'b' as const }; // so tun, als ob Schwarz am Zug wäre
  assert.ok(!premoveTargets(epOpp, 'w').some((a) => a.from === sq('e5') && a.to === sq('d6')), 'kein En passant');
  // Umwandlung ohne Angabe wird zur Dame, mit Angabe genau die gewählte Figur
  const pr = createPosition({ pieces: [{ sq: sq('a1'), c: 'w', k: 'k' }, { sq: sq('h1'), c: 'b', k: 'k' }, { sq: sq('b7'), c: 'w', k: 'p' }], turn: 'w' } as any);
  const L = legalActions(pr);
  assert.equal((resolvePremove(L, { t: 'move', from: sq('b7'), to: sq('b8') }) as any)?.promo, 'q');
  assert.equal((resolvePremove(L, { t: 'move', from: sq('b7'), to: sq('b8'), promo: 'n' }) as any)?.promo, 'n');
});

test('puzzleTitle: ungelöst nur der Kartenteil, gelöst und Kartenkurs voll, ohne Doppelpunkt ganz', () => {
  assert.equal(puzzleTitle('Veteran: Der Seitenschritt', 'all', false), 'Veteran');
  assert.equal(puzzleTitle('Taktik: Seher', 'rush', false), 'Taktik');
  assert.equal(puzzleTitle('Veteran: Der Seitenschritt', 'daily', false), 'Veteran');
  assert.equal(puzzleTitle('Veteran: Der Seitenschritt', 'all', true), 'Veteran: Der Seitenschritt');
  assert.equal(puzzleTitle('Veteran: Der Seitenschritt', 'tutorial', false), 'Veteran: Der Seitenschritt');
  assert.equal(puzzleTitle('Schlagen', 'basics', false), 'Schlagen');
  assert.equal(puzzleTitle('Kundschafter und Rammbock', 'all', false), 'Kundschafter und Rammbock');
});

test('opponentAbility: Held oder Champion des Gegners, nicht der eigene, nicht nach normalem Zug oder Partieende', () => {
  const lo: Loadout = { evo: null, hero: 'p', champ: null };
  const s0 = newGame(lo, NONE);
  assert.equal(opponentAbility(s0, 'b'), null);
  const used = play(s0, { t: 'hero', from: sq('e2') })!;
  const expected = { by: 'w', slot: 'hero', kind: 'p' } as const;
  assert.deepEqual(opponentAbility(used, 'b'), expected); // Online und gegen Bot
  assert.deepEqual(opponentAbility(used, null), expected); // zu zweit am Gerät: wer jetzt am Zug ist, liest es
  assert.equal(opponentAbility(used, 'w'), null);
  assert.equal(opponentAbility({ ...used, result: { winner: 'w', reason: 'resign' } }, 'b'), null);
  assert.equal(opponentAbility(mv(used, 'e7', 'e5')!, 'b'), null);
});

test('opponentEvolution: nur der Zug, der eine gegnerische Figur verwandelt', () => {
  const lo: Loadout = { evo: 'p', hero: null, champ: null };
  let s = newGame(lo, NONE);
  s = mv(s, 'e2', 'e4')!;
  s = mv(s, 'a7', 'a6')!;
  assert.equal(opponentEvolution(s, 'b'), null);
  const evolved = mv(s, 'e4', 'e5')!; // erstes Feld in der gegnerischen Hälfte: Veteran
  const expected = { by: 'w', slot: 'evo', kind: 'p' } as const;
  assert.deepEqual(opponentEvolution(evolved, 'b'), expected);
  assert.deepEqual(opponentEvolution(evolved, null), expected);
  assert.equal(opponentEvolution(evolved, 'w'), null); // eigene Verwandlung
  assert.equal(opponentEvolution({ ...evolved, result: { winner: 'b', reason: 'resign' } }, 'b'), null);
  const later = mv(mv(evolved, 'a6', 'a5')!, 'e5', 'e6')!; // dieselbe Figur zieht weiter
  assert.equal(opponentEvolution(later, 'b'), null);
});

test('otherGist: Evolutionen sprechen über den Gegner und meinen mit „eigene“ seine Figuren', () => {
  for (const card of Object.values(EVOS)) {
    assert.match(otherGist(card.gist.de, 'de'), /^Sein /);
    assert.match(otherGist(card.gist.en, 'en'), /^Their /);
    assert.doesNotMatch(otherGist(card.gist.de, 'de'), /eigene|dein/i);
    assert.doesNotMatch(otherGist(card.gist.en, 'en'), /your/i);
  }
  assert.equal(otherGist(EVOS.r!.gist.de, 'de'), 'Sein Turm darf über eine seiner Figuren hinwegziehen.');
  assert.equal(otherGist(EVOS.r!.gist.en, 'en'), 'Their rook may leap over one of their own pieces.');
});

test('otherGist: jeder Kurzsatz einer Helden- oder Champion-Karte spricht über den Gegner statt ihn anzusprechen', () => {
  for (const card of [...Object.values(HEROES), ...Object.values(CHAMPS)]) {
    assert.match(otherGist(card.gist.de, 'de'), /^Seine? /);
    assert.match(otherGist(card.gist.en, 'en'), /^Their /);
    // „gegnerisch“ hieße aus Sicht des Betroffenen die Figuren und Züge des Einsetzenden
    assert.doesNotMatch(otherGist(card.gist.de, 'de'), /gegner/i);
    assert.doesNotMatch(otherGist(card.gist.en, 'en'), /enemy|opponent/i);
  }
  assert.equal(otherGist(HEROES.b!.gist.de, 'de'), 'Sein Läufer versteinert eine deiner Figuren für 3 Züge.');
  assert.equal(otherGist(HEROES.b!.gist.en, 'en'), 'Their bishop petrifies one of your pieces for 3 turns.');
  assert.equal(otherGist(HEROES.r!.gist.de, 'de'), 'Sein Turm ist 2 deiner Züge lang unschlagbar.');
  assert.equal(otherGist(HEROES.r!.gist.en, 'en'), 'Their rook cannot be captured for 2 of your turns.');
});

console.log(count + ' UI-Tests bestanden');
