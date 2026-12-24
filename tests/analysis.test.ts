// Tests für SAN/PGN (src/lib/san.ts), Eröffnungsnamen (src/lib/openings.ts) und Partieanalyse (src/lib/analysis.ts, src/lib/review.ts).
// node --no-warnings tests/analysis.test.ts
import assert from 'node:assert/strict';
import { createPosition, legalActions, newGame, play, replayStates, sameAction, type Action, type Kind, type Loadout, type State } from '../src/core/chess.ts';
import { displaySan, pgnMovetext, pgnToken, sanList } from '../src/lib/san.ts';
import { detectOpening } from '../src/lib/openings.ts';
import {
  MARK_GLYPH, analysisJump, cardEvents, cardStats, evalLabel, markedSans, plyInsight, resolvedMoments, stepTurning, turningPlies, winChance,
} from '../src/lib/analysis.ts';
import { classify, reviewGame, reviewGameAsync } from '../src/lib/review.ts';
import { formatS27Pgn } from '../src/lib/replay.ts';
import { isEvoMove } from '../src/lib/ui.ts';

let count = 0;
const test = (name: string, fn: () => void) => {
  fn();
  count++;
  console.log('ok', name);
};
const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
const mv = (s: string): Action => ({ t: 'move', from: sq(s.slice(0, 2)), to: sq(s.slice(2, 4)), ...(s[4] ? { promo: s[4] as Kind } : {}) });
const NONE: Loadout = { evo: null, hero: null, champ: null };

function game(w: Loadout, b: Loadout, actions: Action[]): State[] {
  const states = replayStates(w, b, actions);
  assert.ok(states && states.length === actions.length + 1, 'alle Aktionen müssen erlaubt sein');
  return states;
}

test('SAN: Bauern, Figuren, Schlagen, Matt in drei Schreibweisen', () => {
  const acts = ['f2f3', 'e7e5', 'g2g4', 'd8h4'].map(mv);
  const st = game(NONE, NONE, acts);
  assert.deepEqual(sanList(st, acts, 'en', 'en'), ['f3', 'e5', 'g4', 'Qh4#']);
  assert.deepEqual(sanList(st, acts, 'de', 'de'), ['f3', 'e5', 'g4', 'Dh4#']);
  assert.deepEqual(sanList(st, acts, 'figurine', 'de'), ['f3', 'e5', 'g4', '♛h4#']);
});

test('SAN: Schlagen mit Bauer, Rochade, Schach', () => {
  const acts = ['e2e4', 'd7d5', 'e4d5', 'd8d5', 'g1f3', 'd5e4', 'f1e2', 'e4e2', 'e1e2'].map(mv);
  const st = game(NONE, NONE, acts);
  assert.deepEqual(sanList(st, acts, 'en', 'en'), ['e4', 'd5', 'exd5', 'Qxd5', 'Nf3', 'Qe4+', 'Be2', 'Qxe2+', 'Kxe2']);
  const castle = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'e1g1'].map(mv);
  assert.equal(sanList(game(NONE, NONE, castle), castle, 'en', 'en')[6], 'O-O');
});

test('SAN: Mehrdeutigkeit nach Linie, Reihe und Umwandlung', () => {
  const s = createPosition({
    pieces: [
      { sq: sq('h3'), c: 'w', k: 'k' }, { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('a1'), c: 'w', k: 'r' }, { sq: sq('h1'), c: 'w', k: 'r' },
      { sq: sq('a3'), c: 'w', k: 'r' }, { sq: sq('b7'), c: 'w', k: 'p' },
    ],
  });
  const one = (a: Action) => displaySan(s, a, play(s, a)!, 'en', 'en');
  assert.equal(one(mv('a1d1')), 'Rad1');
  assert.equal(one(mv('a3a2')), 'R3a2');
  assert.equal(one(mv('b7b8q')), 'b8=Q+');
});

test('SAN: Fähigkeiten in der Anzeige und als PGN-Erweiterung', () => {
  const w: Loadout = { evo: null, hero: 'r', champ: null };
  const acts: Action[] = [mv('a2a4'), mv('e7e5'), { t: 'hero', from: sq('a1') }];
  const st = game(w, NONE, acts);
  assert.equal(sanList(st, acts, 'figurine', 'de')[2], '★ Bollwerk a1');
  assert.equal(sanList(st, acts, 'figurine', 'en')[2], '★ Bulwark a1');
  assert.equal(pgnMovetext(st, acts), '1. a4 e5 2. H:a1');

  const sw: Loadout = { evo: null, hero: 'n', champ: null };
  const scout: Action[] = [{ t: 'hero', from: sq('b1'), target: sq('d2') }];
  // Kundschafter tauscht nur mit Turm/Läufer/Springer: d2 ist ein Bauer, also eine eigene Stellung bauen
  const s0 = createPosition({
    loadout: { w: sw },
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' }, { sq: sq('e8'), c: 'b', k: 'k' },
      { sq: sq('b1'), c: 'w', k: 'n' }, { sq: sq('d2'), c: 'w', k: 'b' },
    ],
  });
  const s1 = play(s0, scout[0])!;
  assert.ok(s1, 'Kundschafter-Tausch muss erlaubt sein');
  assert.equal(pgnMovetext([s0, s1], scout), '1. H:b1-d2');
});

test('PGN: Champion als C:-Token, Evolution als Kommentar', () => {
  const s0 = createPosition({
    loadout: { w: { evo: 'p', hero: null, champ: 'q' } },
    champReady: { w: 0, b: 999 },
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' }, { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('d1'), c: 'w', k: 'q' }, { sq: sq('e5'), c: 'w', k: 'p' }, { sq: sq('d6'), c: 'b', k: 'n' },
    ],
  });
  const champ: Action = { t: 'champ', from: sq('d1'), to: sq('e3') };
  const s1 = play(s0, champ);
  assert.ok(s1, 'Kaiserin-Sprung muss erlaubt sein');
  assert.equal(pgnMovetext([s0, s1!], [champ]), '1. C:d1-e3');
  // e5xd6: Schlagen lädt die Bauern-Evolution (need 1) auf
  const s2 = createPosition({
    loadout: { w: { evo: 'p', hero: null, champ: null } },
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' }, { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('e5'), c: 'w', k: 'p' }, { sq: sq('d6'), c: 'b', k: 'n' },
    ],
  });
  const cap = mv('e5d6');
  const s3 = play(s2, cap)!;
  assert.equal(pgnMovetext([s2, s3], [cap]), '1. exd6 {[%evo]}');
  assert.equal(displaySan(s2, cap, s3, 'figurine', 'de'), 'exd6 ⚡');
});

test('PGN-Export: Standard-SAN, Variante, Loadouts', () => {
  const w: Loadout = { evo: 'n', hero: 'b', champ: 'k' };
  const acts = ['f2f3', 'e7e5', 'g2g4', 'd8h4'].map(mv);
  const st = game(w, NONE, acts);
  const pgn = formatS27Pgn({ w, b: NONE, names: { w: 'A', b: 'B' }, finalState: st[st.length - 1], actions: acts, lang: 'de' });
  assert.ok(pgn.includes('[Variant "Gambit Ascend"]'));
  assert.ok(pgn.includes('[WhiteLoadout "Evo: Wilder Sprung | Held: Seher | Champion: Monarch"]'));
  assert.ok(pgn.endsWith('1. f3 e5 2. g4 Qh4# 0-1'));
});

test('Eröffnung: tiefster Treffer, Halt bei der ersten Fähigkeit', () => {
  assert.equal(detectOpening([]), null);
  assert.equal(detectOpening([mv('e2e4')])?.eco, 'B00');
  assert.equal(detectOpening(['f2f3', 'e7e5', 'g2g4', 'd8h4'].map(mv))?.name.de, 'Narrenmatt');
  const withHero: Action[] = [mv('e2e4'), { t: 'hero', from: sq('a1') }, mv('e7e5')];
  assert.equal(detectOpening(withHero)?.eco, 'B00');
});

test('Analyse: Gewinnchance und Einstufung aus Sicht des Ziehenden', () => {
  assert.equal(winChance(0), 0);
  assert.ok(winChance(400) > 0.5 && winChance(-400) < -0.5);
  assert.equal(classify(0, 0, 'w'), null);
  assert.equal(classify(50, -900, 'w'), 'blunder');
  assert.equal(classify(-50, 900, 'b'), 'blunder');
  assert.equal(classify(0, -120, 'w'), 'mistake');
  assert.equal(classify(0, -90, 'w'), 'inaccuracy');
  assert.equal(classify(0, 300, 'w'), null);
});

test('Analyse: Bewertung je Stellung, Patzer markiert, beste Alternative', () => {
  // 3. Dh5?? verliert nicht, aber 3... Sf6?? lässt Matt zu: 4. Dxf7#
  const acts = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7'].map(mv);
  const st = game(NONE, NONE, acts);
  const r = reviewGame(st);
  assert.equal(r.evals.length, st.length);
  assert.equal(r.best.length, st.length);
  assert.equal(r.marks.length, acts.length);
  assert.ok(r.evals[st.length - 1] > 5000, 'Matt für Weiß');
  assert.equal(r.marks[5], 'blunder', '...Sf6 ist ein grober Fehler');
  assert.notDeepEqual(r.best[5], acts[5], 'beste Alternative ist ein anderer Zug');
  // Schlüsselmomente nutzen dieselben Bewertungen wie Graph und Markierungen
  const m5 = r.moments.find((m) => m.ply === st[6].ply);
  assert.ok(m5, '...Sf6 ist ein Schlüsselmoment');
  assert.equal(m5.scoreAfter, r.evals[6]);
  assert.equal(r.best[st.length - 1], null, 'nach Partieende kein Zug');
});

/** Weiß spielt ohne den Springer g1 und steht damit die ganze Partie über verloren. */
function lostGame(): { states: State[]; actions: Action[] } {
  const start = newGame(NONE, NONE);
  start.board[sq('g1')] = null;
  const actions = ('h1g1 a7a6 d2d4 h7h6 c1f4 g7g5 f4e3 d7d5 c2c4 g8f6 b2b3 d5c4 b3c4 c8f5 d1b3 b7b6 d4d5 d8d6 h2h3 e7e6 b1c3 b8d7 e1c1 d6h2 f2f3 d7c5 b3b2 e6d5 c4d5 e8c8 c3e4 f5e4 b2f6 c5d7 f6c3 e4g6 e3d4 f8c5 e2e3 b6b5 f1b5 a6b5 d4h8 b5b4').split(' ').map(mv);
  const states = [start];
  for (const a of actions) {
    const n = play(states[states.length - 1], a);
    assert.ok(n, 'alle Züge müssen erlaubt sein');
    states.push(n);
  }
  return { states, actions };
}

test('Analyse: verlorene Stellungsfolge ohne Kette von Patzer-Marken', () => {
  const { states, actions } = lostGame();
  const r = reviewGame(states);
  const blunders = r.marks.flatMap((m, i) => (m === 'blunder' ? [i] : []));
  assert.ok(blunders.length <= 1, 'Patzer bei Halbzug ' + blunders.join(', '));
  r.marks.forEach((m, i) => {
    if (m) assert.ok(r.best[i] && !sameAction(r.best[i], actions[i]), `Halbzug ${i}: gespielter Zug als bessere Alternative`);
  });
  for (const m of r.moments) assert.ok(r.marks[m.ply - 1], `Schlüsselmoment ohne Marke bei Halbzug ${m.ply}`);
});

/** Partie ohne Karten bis einschließlich Halbzug `ply` (Zählung ab 0), davon die Stellung davor und danach. */
const around = (moves: string, ply: number): State[] => game(NONE, NONE, moves.split(' ').map(mv)).slice(ply, ply + 2);

// Partie, in der die flache Suche "??" setzt, der Zug aber fast so gut ist wie der beste (mit Stockfish geprüft)
const QUIET_MOVE_GAME = 'e2e3 e7e6 g1f3 b8c6 b1c3 g8e7 f1d3 c6b4 d3e4 b4a6 e1f1 a6b4 a1b1 c7c5 f1e1 e6e5 f3e5 h7h5 c3b5 d8b6 h1f1 b6b5 c2c4 b5a5 e1e2 a7a6 f1h1 e8d8 e5f7 d8e8 f7h8 b4a2 d2d3 a2c1 b1c1 a8b8 h1f1 b8a8 e4g6 e7g6 h8g6 f8d6 h2h4 b7b6 e3e4 a8a7 f2f3 e8f7 g6h8 f7f6 f1f2 a5a2 e2f1 a6a5 d1e1 a7a6 e4e5 d6e5 e1e4 e5d6 e4g6';

test('Analyse: kein "??", wenn die tiefere Nachrechnung den Verlust nicht bestätigt', () => {
  const r = reviewGame(around(QUIET_MOVE_GAME, 53));
  assert.notEqual(r.marks[0], 'blunder');
});

// Auch die tiefere Nachrechnung sieht einen Verlust, aber keinen so großen, dass er "??" verdient
const CLOSE_CALL_GAME = 'e2e4 b8c6 f1e2 c6d4 e2g4 g8f6 b1c3 e7e5 e1f1 f8b4 g4h5 f6h5 c3d5 d4c2 d1c2 b4a5 c2a4 c7c6 d5e3 a5b6 e3c4 d7d5 e4d5 h5f6 g1e2 e8g8 a4b4 f6d5 b4a3 d8d7 c4b6 d5b6 a3a5 d7g4 f2f3 g4g5 d2d3 g5f6 a5b4 c8e6 h2h3 f6h6 c1h6 g7h6 h3h4 e6f5 g2g4 f5d3 f1g1 d3e2 a1e1 e2f3 h1h3 b6d5 b4b7 f3g4 h3d3 f8b8 b7c6 d5e7 c6e4 h6h5 e4e5 e7f5 e1c1 b8e8 e5d5 a8d8 d5d8 e8d8 d3d8 g8g7 d8d7 h7h6 c1c4 a7a5 d7d5';

test('Analyse: "??" braucht nach der Nachrechnung einen klaren Verlust, sonst bleibt "?"', () => {
  assert.equal(reviewGame(around(CLOSE_CALL_GAME, 76)).marks[0], 'mistake');
});

test('Analyse: Schlüsselmoment heißt nur dann Patzer, wenn der Zug "??" trägt', () => {
  // Halbzug 60 verpasst ein Matt, steht aber weiter klar besser: großer Sprung, trotzdem nur "?"
  const r = reviewGame(around(QUIET_MOVE_GAME, 60));
  assert.equal(r.marks[0], 'mistake');
  assert.deepEqual(r.moments.map((m) => m.kind), ['mistake']);
});

test('Analyse: gleiches Ergebnis auf schnellem und langsamem Gerät, ganz oder häppchenweise', () => {
  const { states } = lostGame();
  const part = states.slice(26, 36);
  const fast = reviewGame(part);
  const real = performance.now;
  let clock = 0;
  performance.now = () => (clock += 1000);
  try {
    assert.deepEqual(reviewGame(part), fast);
  } finally {
    performance.now = real;
  }
});

test('SAN: Veteran-Seitenschritt eindeutig und nie als Schlag (Fuzz-Befund)', () => {
  const VET: Loadout = { evo: 'p', hero: null, champ: null };
  const kings = [{ sq: sq('h1'), c: 'w' as const, k: 'k' as const }, { sq: sq('h8'), c: 'b' as const, k: 'k' as const }];
  const san = (st: State, m: string) => { const a = mv(m); const n = play(st, a); assert.ok(n, 'Zug muss erlaubt sein: ' + m); return [displaySan(st, a, n!, 'en', 'en'), pgnToken(st, a, n!)]; };
  // Zwei Veteranen und ein normaler Bauernzug erreichen c5
  const s1 = createPosition({
    pieces: [...kings, { sq: sq('b5'), c: 'w', k: 'p', charge: 1 }, { sq: sq('d5'), c: 'w', k: 'p', charge: 1 }, { sq: sq('c4'), c: 'w', k: 'p' }],
    loadout: { w: VET, b: NONE },
  });
  const all = ['b5c5', 'd5c5', 'c4c5'].map((m) => san(s1, m));
  for (const i of [0, 1]) assert.equal(new Set(all.map((x) => x[i])).size, 3, 'drei verschiedene Züge, drei Notationen: ' + all.map((x) => x[i]).join(' '));
  assert.deepEqual(all[0], ['b5-c5', 'b5-c5']);
  assert.deepEqual(all[2].map((x) => x.split(' ')[0]), ['c5', 'c5'], 'normaler Bauernzug bleibt Standard-SAN');
  // Seitenschritt auf das En-passant-Feld ist kein Schlag
  const s2 = createPosition({
    pieces: [...kings, { sq: sq('d6'), c: 'w', k: 'p', charge: 1 }, { sq: sq('e5'), c: 'b', k: 'p' }],
    loadout: { w: VET, b: NONE }, ep: sq('e6'),
  });
  assert.deepEqual(san(s2, 'd6e6'), ['d6-e6', 'd6-e6']);
});

const rv = (marks: (null | 'inaccuracy' | 'mistake' | 'blunder')[], moments: { ply: number; swing: number }[]) =>
  ({ marks, moments: moments.map((m) => ({ ...m, mover: 'w' as const, scoreBefore: 0, scoreAfter: 0, kind: 'turning' as const })) });
const idle = Array.from({ length: 9 }, (_, i) => ({ ply: i })) as State[];

test('Partieanalyse: Wendepunkte, Sprung, Schlüsselmomente und Bewertungstext', () => {
  assert.deepEqual(turningPlies(rv([null, 'mistake', null, null, 'blunder', null], [{ ply: 5, swing: 300 }, { ply: 2, swing: 200 }]), idle), [2, 5]);
  assert.deepEqual(turningPlies(rv([null, 'mistake', null, 'blunder'], []), idle), [2, 4]);
  assert.deepEqual(turningPlies(rv([], [{ ply: 99, swing: 1 }]), idle), []);
  assert.deepEqual(resolvedMoments(rv([], [{ ply: 3, swing: 200 }, { ply: 99, swing: 900 }]), idle), [{ idx: 3, kind: 'turning', swing: 200 }]);

  const pts = [2, 5, 7];
  assert.equal(stepTurning(pts, 0, 1), 2);
  assert.equal(stepTurning(pts, 7, 1), null);
  assert.equal(stepTurning(pts, 7, -1), 5);
  assert.equal(stepTurning(pts, 2, -1), null);

  const jumpRev = rv([], [{ ply: 3, swing: 200 }, { ply: 6, swing: 500 }, { ply: 7, swing: 500 }]);
  assert.equal(analysisJump(jumpRev, idle, false), 6);
  assert.equal(analysisJump(jumpRev, idle, true), null);
  assert.equal(analysisJump(null, idle, false), null);

  assert.equal(evalLabel(40, 'de'), 'Weiß +0,4');
  assert.equal(evalLabel(-120, 'en'), 'Black +1.2');
  assert.equal(evalLabel(0, 'de'), '0,0');
  assert.match(evalLabel(-10000, 'en'), /^Black .*[Mm]ate/);
});

test('Partieanalyse: plyInsight liefert konsistente SAN-Alternative, Pfeil (inkl. Held ohne Ziel) und markedSans', () => {
  const w: Loadout = { evo: null, hero: 'p', champ: null };
  const acts: Action[] = [mv('e2e4'), mv('e7e5')];
  const st = game(w, NONE, acts);
  const bestHero: Action = { t: 'hero', from: sq('e2') };
  const rev = { marks: ['blunder' as const, 'inaccuracy' as const], best: [bestHero, acts[1]] };

  // Held ohne Ziel: Kreis auf dem eigenen Feld + SAN-Alternative
  const ins1 = plyInsight(rev, st, acts, 1, 'en', 'en');
  assert.equal(ins1?.mark, 'blunder');
  assert.ok(ins1?.altSan && ins1.altSan.includes('e2'));
  assert.deepEqual(ins1?.hintArrow, { from: sq('e2'), to: sq('e2'), color: 'blue' });

  // Identischer Zug wie best: keine Alternative, kein Pfeil
  assert.deepEqual(plyInsight(rev, st, acts, 2, 'en', 'en'), { mark: 'inaccuracy', altSan: null, hintArrow: null });

  // Aufgabe als best: kein Pfeil, keine Alternative
  assert.deepEqual(
    plyInsight({ marks: ['blunder'], best: [{ t: 'resign', c: 'w' }] }, st, acts, 1, 'en', 'en'),
    { mark: 'blunder', altSan: null, hintArrow: null },
  );

  // markedSans nutzt kanonisches MARK_GLYPH
  assert.deepEqual(markedSans(['e4', 'e5'], rev), ['e4' + MARK_GLYPH.blunder, 'e5' + MARK_GLYPH.inaccuracy]);
  assert.deepEqual(markedSans(['e4', 'e5'], null), ['e4', 'e5']);
});

test('Partieanalyse: cardEvents und cardStats zählen Held, Champion und Evolution konsistent', () => {
  const lo = { evo: 'p' as const, hero: 'b' as const, champ: 'k' as const };
  const s0 = newGame(lo, lo);
  const acts = legalActions(s0).filter((x) => x.t === 'move').slice(0, 1);
  const st = game(lo, lo, acts);
  assert.deepEqual(cardEvents(st, acts), [null]);
  const cs = cardStats(st, acts);
  assert.equal(cs.w.heroPly, null);
  assert.equal(cs.w.champUses + cs.b.champUses, 0);

  const fake: Action[] = [{ t: 'hero', from: 0 }, { t: 'champ', from: 4, to: 5 }, { t: 'resign', c: 'w' }];
  assert.deepEqual(cardEvents([s0, { ...s0, turn: 'b', ply: 1 }, s0], fake), ['hero', 'champ', null]);
  const cs2 = cardStats([s0, { ...s0, turn: 'b', ply: 1 }], fake.slice(0, 2));
  assert.equal(cs2.w.heroPly, 0);
  assert.equal(cs2.b.champUses, 1);

  const evoPos = createPosition({ pieces: [{ sq: sq('e1'), c: 'w', k: 'k' }, { sq: sq('e8'), c: 'b', k: 'k' }, { sq: sq('d4'), c: 'w', k: 'p', charge: 1 }], loadout: { w: { evo: 'p', hero: null, champ: null } } });
  const sideways: Action = { t: 'move', from: sq('d4'), to: sq('e4') };
  assert.equal(isEvoMove(evoPos, sideways), true);
  assert.deepEqual(cardEvents([evoPos], [sideways]), ['evo']);
});

console.log(`\n${count} Tests ok`);
