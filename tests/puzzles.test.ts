// Tests für die Karten-Puzzles: node --no-warnings tests/puzzles.test.ts
import assert from 'node:assert/strict';
import {
  CHAMP_FIRST_PLY,
  covers,
  EVOS,
  fileOf,
  inCheck,
  isFrozen,
  isShielded,
  legalActions,
  other,
  play,
  rankOf,
  sameAction,
  searchStep,
  type Action,
  type Color,
  type State,
} from '../src/core/chess.ts';
import {
  PUZZLES,
  buildPuzzleState,
  judgeStep,
  parseSq,
  solve,
  TUTORIAL_PUZZLES,
  taskMarks,
  demoAction,
} from '../src/lib/puzzles.ts';
import { MARGIN, actionValue, forcesMate, rival } from './solver.ts';
import { BASICS_TASKS } from '../src/lib/basics.ts';
import { POOL, dailyPuzzle, nextStreak, rushOrder } from '../src/lib/rushPuzzles.ts';

const getPuzzle = (id: string) => PUZZLES.find((p) => p.id === id);

let count = 0;
const test = (name: string, fn: () => void) => {
  fn();
  count++;
  console.log('ok', name);
};

const isRebalancedEngine = CHAMP_FIRST_PLY === 16;

test('Vollständige Kartenabdeckung: jede Karte (4 Evo, 4 Held, 2 Champion) hat mindestens ein Puzzle', () => {
  const ids = new Set(PUZZLES.map((p) => p.id));
  assert.equal(ids.size, PUZZLES.length, 'eindeutige Puzzle-IDs');

  const keys = new Set(PUZZLES.map((p) => `${p.slot}:${p.kind}`));
  const expected = [
    'evo:p', 'evo:n', 'evo:b', 'evo:r',
    'hero:p', 'hero:n', 'hero:b', 'hero:r',
    'champ:k', 'champ:q',
  ];
  assert.deepEqual([...keys].sort(), [...expected].sort());

  for (const p of PUZZLES) {
    assert.equal(getPuzzle(p.id), p, `${p.id}: ID doppelt`);
    assert.equal(p.setup.loadout[p.setup.turn][p.slot], p.kind, `${p.id}: Loadout passt zur Karte`);
  }
});

test('Zweisprachige Texte (de & en) vollständig und nicht leer', () => {
  for (const p of PUZZLES) {
    for (const field of ['title', 'prompt', 'hint', 'success'] as const) {
      assert.ok(p[field].de.trim().length >= 8, `${p.id}.${field}.de zu kurz`);
      assert.ok(p[field].en.trim().length >= 8, `${p.id}.${field}.en zu kurz`);
    }
  }
});

test('Stellungs-Integrität: gültige Felder, keine Überlappung, Könige legal, kein illegales Start-Schach', () => {
  for (const p of PUZZLES) {
    const seen = new Set<number>();
    let wk = -1;
    let bk = -1;
    for (const piece of p.setup.pieces) {
      assert.ok(Number.isInteger(piece.sq) && piece.sq >= 0 && piece.sq < 64, `${p.id}: Feld ${piece.sq} ungültig`);
      assert.ok(!seen.has(piece.sq), `${p.id}: doppeltes Feld ${piece.sq}`);
      seen.add(piece.sq);
      if (piece.k === 'p') {
        const r = rankOf(piece.sq);
        assert.ok(r >= 1 && r <= 6, `${p.id}: Bauer auf Grundreihe ${piece.sq}`);
      }
      if (piece.k === 'k') {
        if (piece.c === 'w') {
          assert.equal(wk, -1, `${p.id}: doppelter weißer König`);
          wk = piece.sq;
        } else {
          assert.equal(bk, -1, `${p.id}: doppelter schwarzer König`);
          bk = piece.sq;
        }
      }
    }
    assert.ok(wk >= 0 && bk >= 0, `${p.id}: beide Könige vorhanden`);
    const kingDist = Math.max(Math.abs(fileOf(wk) - fileOf(bk)), Math.abs(rankOf(wk) - rankOf(bk)));
    assert.ok(kingDist >= 2, `${p.id}: Könige dürfen nicht nebeneinander stehen`);

    assert.ok(p.steps.length >= 1, `${p.id}: mindestens 1 Lösungsschritt`);
    for (let i = 0; i < p.steps.length; i++) {
      const step = p.steps[i];
      assert.ok(step.accept.length >= 1, `${p.id} step ${i}: mindestens eine akzeptierte Aktion`);
      if (i < p.steps.length - 1) {
        assert.ok(step.reply, `${p.id} step ${i}: mehrzügiges Puzzle braucht Gegnerantwort`);
      }
    }

    const s = buildPuzzleState(p.setup);
    assert.equal(inCheck(s, other(s.turn)), false, `${p.id}: Gegner darf nicht bereits im Schach stehen`);
    const startsInCheck = p.id === 'monarch' || p.id === 'colorchanger-block';
    assert.equal(inCheck(s, s.turn), startsInCheck, `${p.id}: Schach der Seite am Zug zu Beginn`);
  }
});

test('Regelkonformität der 10 Karten-Puzzles gemäß Grandmaster-Rebalance', () => {
  // 1. Veteran: 5. Reihe (nicht 7.), charge >= 2, leeres Nachbarfeld, e6 gefesselt
  {
    const p = getPuzzle('veteran')!;
    const s = buildPuzzleState(p.setup);
    const a = p.steps[0].accept[0];
    if (a.t !== 'move') assert.fail('erwartet move');
    assert.equal(rankOf(a.from), 4, 'Veteran steht auf der 5. Reihe (nicht 7.)');
    assert.equal(rankOf(a.to), 4);
    assert.equal(Math.abs(fileOf(a.to) - fileOf(a.from)), 1);
    assert.equal(s.board[a.to], null, 'Veteran-Zielfeld leer');
    assert.ok((s.board[a.from]?.charge ?? 0) >= 2);
    const after = play(s, a)!;
    assert.ok(after, 'Veteran-Zug legal');
    // Gabel: der Bauer greift von d5 aus Springer c6 und Turm e6 an
    assert.ok(covers(after, a.to, parseSq('c6')) && covers(after, a.to, parseSq('e6')), 'Bauer greift zwei Figuren an');
    // Falle e5-f5 verliert gegen g6xf5
    const trap = play(s, { t: 'move', from: parseSq('e5'), to: parseSq('f5') })!;
    assert.ok(play(trap, { t: 'move', from: parseSq('g6'), to: parseSq('f5') }), 'e5-f5 wird von g6 geschlagen');
  }

  // 2. Wilder Sprung: 3+1 Kamel-Gabel + Damengewinn
  {
    const p = getPuzzle('wild-leap')!;
    const s = buildPuzzleState(p.setup);
    const a1 = p.steps[0].accept[0];
    if (a1.t !== 'move') assert.fail('erwartet move');
    const df = Math.abs(fileOf(a1.to) - fileOf(a1.from));
    const dr = Math.abs(rankOf(a1.to) - rankOf(a1.from));
    assert.ok((df === 3 && dr === 1) || (df === 1 && dr === 3), '3+1 Kamel-Sprung');
    assert.ok((s.board[a1.from]?.charge ?? 0) >= 3);
    const s1 = play(s, a1)!;
    assert.ok(s1 && inCheck(s1, 'b'), 'Kamel-Sprung gibt Schach');
    const s2 = play(s1, p.steps[0].reply!)!;
    assert.ok(s2);
    const s3 = play(s2, p.steps[1].accept[0])!;
    assert.ok(s3);
    assert.equal(s3.board.some((x) => x?.c === 'b' && x.k === 'q'), false, 'schwarze Dame erobert');
  }

  // 3. Farbwechsler: 1 Feld gerade auf LEERES Feld anderer Farbe, kein Schlagschritt
  {
    const p = getPuzzle('colorchanger')!;
    const s = buildPuzzleState(p.setup);
    const a1 = p.steps[0].accept[0];
    if (a1.t !== 'move') assert.fail('erwartet move');
    assert.equal((fileOf(a1.from) + rankOf(a1.from)) % 2, 0, 'startet auf dunklem Feld');
    assert.equal((fileOf(a1.to) + rankOf(a1.to)) % 2, 1, 'landet auf hellem Feld');
    assert.equal(Math.abs(fileOf(a1.to) - fileOf(a1.from)) + Math.abs(rankOf(a1.to) - rankOf(a1.from)), 1);
    assert.equal(s.board[a1.to], null, 'Farbwechsler zieht nur auf leeres Feld');
    assert.ok((s.board[a1.from]?.charge ?? 0) >= EVOS.b!.need);
    const s1 = play(s, a1)!;
    assert.ok(s1 && inCheck(s1, 'b'), 'diagonales Schach nach Farbwechsel');
    const s2 = play(s1, p.steps[0].reply!)!;
    assert.ok(s2);
    const s3 = play(s2, p.steps[1].accept[0])!;
    assert.ok(s3);
    assert.equal(s3.board.some((x) => x?.c === 'b' && x.k === 'r'), false, 'schwarzer Turm erobert');
  }

  // 4. Rammbock: need 2, springt über genau 1 eigene Figur zum Grundreihenmatt
  {
    const p = getPuzzle('battering-ram')!;
    const s = buildPuzzleState(p.setup);
    const a1 = p.steps[0].accept[0];
    if (a1.t !== 'move') assert.fail('erwartet move');
    assert.equal(s.board[a1.from]?.k, 'r');
    assert.ok((s.board[a1.from]?.charge ?? 0) >= 2, 'Rammbock charge >= 2');
    assert.equal(fileOf(a1.from), fileOf(a1.to), 'gleiche Linie');
    let ownBetween = 0;
    let enemyBetween = 0;
    for (let r = rankOf(a1.from) + 1; r < rankOf(a1.to); r++) {
      const q = s.board[r * 8 + fileOf(a1.from)];
      if (q?.c === 'w') ownBetween++;
      if (q?.c === 'b') enemyBetween++;
    }
    assert.equal(ownBetween, 1, 'genau 1 eigene Figur übersprungen');
    assert.equal(enemyBetween, 0, 'keine gegnerische Figur dazwischen');
    if (isRebalancedEngine) {
      const s1 = play(s, a1)!;
      assert.ok(s1);
      assert.deepEqual(s1.result, { winner: 'w', reason: 'mate' });
    }
  }

  // 5. Schildträger: schützt Bauer und beide Nachbarn gegen die Bauerngabel
  {
    const p = getPuzzle('shieldbearer')!;
    const s = buildPuzzleState(p.setup);
    const a1 = p.steps[0].accept[0];
    if (a1.t !== 'hero') assert.fail('erwartet hero');
    assert.equal(s.board[a1.from]?.k, 'p');
    const s1 = play(s, a1)!;
    assert.ok(s1);
    for (const name of ['d6', 'e6', 'f6']) assert.ok(isShielded(s1, s1.board[parseSq(name)]!), `${name} geschützt`);
    for (const name of ['d6', 'f6']) assert.equal(play(s1, { t: 'move', from: parseSq('e7'), to: parseSq(name) }), null, `e7 darf ${name} nicht schlagen`);
  }

  // 6. Kundschafter: Tausch mit eigenem Turm (R/B/N), ohne Schach, gefolgt von Tc8#
  {
    const p = getPuzzle('scout')!;
    const s = buildPuzzleState(p.setup);
    const a1 = p.steps[0].accept[0];
    if (a1.t !== 'hero' || a1.target === undefined) assert.fail('erwartet hero mit target');
    const targetPiece = s.board[a1.target]!;
    assert.equal(targetPiece.c, 'w');
    assert.ok(targetPiece.k === 'r' || targetPiece.k === 'b' || targetPiece.k === 'n', 'Kundschafter nur mit R/B/N');
    const df = Math.abs(fileOf(a1.target) - fileOf(a1.from));
    const dr = Math.abs(rankOf(a1.target) - rankOf(a1.from));
    assert.ok((df === 2 && dr === 1) || (df === 1 && dr === 2), 'Springer-Reichweite');
    const s1 = play(s, a1)!;
    assert.ok(s1);
    assert.equal(inCheck(s1, 'b'), false, 'Kundschafter-Tausch gibt kein Schach');
    assert.equal(s1.board[parseSq('c2')]?.k, 'r', 'Turm steht auf c2');
    const s2 = play(s1, p.steps[0].reply!)!;
    assert.ok(s2);
    const s3 = play(s2, p.steps[1].accept[0])!;
    assert.ok(s3);
    assert.deepEqual(s3.result, { winner: 'w', reason: 'mate' });
  }

  // 7. Seher (Versteinerung): freie Diagonale auf Tc8 (blockiert Ta8), Matt im 2. Zug
  {
    const p = getPuzzle('seer')!;
    const s = buildPuzzleState(p.setup);
    const a1 = p.steps[0].accept[0];
    if (a1.t !== 'hero' || a1.target === undefined) assert.fail('erwartet hero mit target');
    assert.equal(s.board[a1.from]?.k, 'b');
    assert.equal(s.board[a1.target]?.c, 'b');
    assert.notEqual(s.board[a1.target]?.k, 'k');
    // Diagonale f5 -> e6 -> d7 -> c8 muss frei sein
    const df = fileOf(a1.target) - fileOf(a1.from);
    const dr = rankOf(a1.target) - rankOf(a1.from);
    assert.equal(Math.abs(df), Math.abs(dr), 'Ziel liegt auf Diagonale');
    const sf = Math.sign(df);
    const sr = Math.sign(dr);
    for (let i = 1; i < Math.abs(df); i++) {
      const mid: number = (rankOf(a1.from) + sr * i) * 8 + (fileOf(a1.from) + sf * i);
      assert.equal(s.board[mid], null, 'erste Figur auf Diagonale');
    }
    const s1 = play(s, a1)!;
    assert.ok(s1);
    assert.equal(inCheck(s1, 'b'), false, 'Seher gibt kein Schach');
    assert.ok(isFrozen(s1, s1.board[a1.target]!), 'Ziel eingefroren');
    if (isRebalancedEngine) {
      assert.ok(isShielded(s1, s1.board[a1.target]!), 'Ziel in Stasis auch unschlagbar');
      const s2 = play(s1, p.steps[0].reply!)!;
      assert.ok(s2);
      const s3 = play(s2, p.steps[1].accept[0])!;
      assert.ok(s3);
      assert.deepEqual(s3.result, { winner: 'w', reason: 'mate' });
    }
  }

  // 8. Bollwerk: 2 gegnerische Züge unschlagbar, 1 eigener Zug unbeweglich -> König entfesselt
  {
    const p = getPuzzle('bulwark')!;
    const s = buildPuzzleState(p.setup);
    const a1 = p.steps[0].accept[0];
    if (a1.t !== 'hero') assert.fail('erwartet hero');
    assert.equal(s.board[a1.from]?.k, 'r');
    const s1 = play(s, a1)!;
    assert.ok(s1);
    assert.equal(play(s1, { t: 'move', from: parseSq('g6'), to: parseSq('e4') }), null, 'Lg6 darf Bollwerk-Turm nicht schlagen');
    const s2 = play(s1, p.steps[0].reply!)!;
    assert.ok(s2);
    assert.ok(isShielded(s2, s2.board[parseSq('e4')]!), 'Turm weiter geschützt');
    for (const unpin of p.steps[1].accept) {
      const s3 = play(s2, unpin)!;
      assert.ok(s3, 'Entfesselungszug legal');
      assert.ok(isShielded(s3, s3.board[parseSq('e4')]!), 'Turm auch im 2. gegnerischen Zug noch geschützt');
      assert.equal(play(s3, { t: 'move', from: parseSq('g6'), to: parseSq('e4') }), null, 'Lg6 kann auch im 2. Zug nicht schlagen');
    }
  }

  // 9. Monarch: ab ply 16, 2-Felder-Gleitbewegung ohne Springen, einziger Ausweg aus dem Schach
  {
    const p = getPuzzle('monarch')!;
    const s = buildPuzzleState(p.setup);
    assert.ok(s.ply >= 16, 'Monarch ab Halbzug 16');
    assert.ok((s.champReady.w ?? 0) <= s.ply);
    assert.equal(inCheck(s, 'w'), true, 'König steht im Schach');
    // Im normalen Schach hätte Weiß keinen einzigen Zug
    const normalMoves = legalActions(s).filter((act) => act.t === 'move');
    assert.equal(normalMoves.length, 0, 'ohne Monarch wäre es Schachmatt');
    const a1 = p.steps[0].accept[0];
    if (a1.t !== 'champ') assert.fail('erwartet champ');
    // Unblockierte Gleitlinie e1 -> f2 -> g3
    const df = fileOf(a1.to) - fileOf(a1.from);
    const dr = rankOf(a1.to) - rankOf(a1.from);
    assert.ok(Math.abs(df) <= 2 && Math.abs(dr) <= 2 && (df === 0 || dr === 0 || Math.abs(df) === Math.abs(dr)), 'gerade oder diagonale Gleitlinie');
    const mid: number = (rankOf(a1.from) + Math.sign(dr)) * 8 + (fileOf(a1.from) + Math.sign(df));
    assert.equal(s.board[mid], null, 'Zwischenfeld f2 frei (kein Springen)');
    assert.equal(s.board[a1.to], null, 'Zielfeld g3 frei');
    const s1 = play(s, a1)!;
    assert.ok(s1);
    assert.equal(inCheck(s1, 'w'), false, 'nach Monarch-Gleitbewegung sicher aus dem Schach');
    assert.equal(inCheck(s1, 'b'), false, 'Monarch gibt kein Matt');
  }

  // 10. Kaiserin: ab ply 16, Rösselsprung über Bauernwall, kein Schach, schlägt Dame
  {
    const p = getPuzzle('empress')!;
    const s = buildPuzzleState(p.setup);
    assert.ok(s.ply >= 16, 'Kaiserin ab Halbzug 16');
    assert.ok((s.champReady.w ?? 0) <= s.ply);
    const a1 = p.steps[0].accept[0];
    if (a1.t !== 'champ') assert.fail('erwartet champ');
    assert.equal(s.board[a1.from]?.k, 'q');
    const df = Math.abs(fileOf(a1.to) - fileOf(a1.from));
    const dr = Math.abs(rankOf(a1.to) - rankOf(a1.from));
    assert.ok((df === 2 && dr === 1) || (df === 1 && dr === 2), 'Rösselsprung');
    const s1 = play(s, a1)!;
    assert.ok(s1);
    assert.equal(inCheck(s1, 'b'), false, 'Kaiserin darf kein Schach geben');
    assert.equal(s1.board.some((x) => x?.c === 'b' && x.k === 'q'), false, 'schwarze Dame erobert');
  }
});

test('parseSq Hilfsfunktion', () => {
  assert.equal(parseSq('a1'), 0);
  assert.equal(parseSq('h8'), 63);
  assert.equal(parseSq('e5'), 36);
  assert.throws(() => parseSq('i1'));
  assert.throws(() => parseSq('a9'));
});

// Eindeutigkeit über die echte Engine: Jeder Lösungsschritt akzeptiert genau die Züge, die das Ziel erreichen.
type Goal = 'mate' | 'defend' | 'winQueen';
const GOALS: Record<string, Goal> = {
  'veteran-discovery': 'mate',
  'camel-smother': 'mate',
  'colorchanger-block': 'defend',
  'ram-skewer': 'winQueen',
  'seer-pinned': 'defend',
  'bulwark-guard': 'mate',
  'monarch-march': 'mate',
  'scout-ram': 'mate',
};
const key = (a: Action) => JSON.stringify(a.t === 'move' ? [a.t, a.from, a.to, a.promo ?? null] : a.t === 'hero' ? [a.t, a.from, a.target ?? null] : a.t === 'champ' ? [a.t, a.from, a.to] : [a.t]);
const keys = (xs: Action[]) => xs.map(key).sort();
const mates = (s: State | null, c: Color) => !!s?.result && s.result.reason === 'mate' && s.result.winner === c;
const mateIn1 = (s: State) => legalActions(s).filter((a) => mates(play(s, a), s.turn));
const mateIn2 = (s: State) => legalActions(s).filter((a) => {
  const n = play(s, a)!;
  return !n.result && legalActions(n).every((r) => mateIn1(play(n, r)!).length > 0);
});
/** Kann die Seite am Zug spätestens im 2. Zug mattsetzen? */
const hasMate = (s: State) => mateIn1(s).length > 0 || mateIn2(s).length > 0;
const queenSq = (s: State, c: Color) => s.board.findIndex((x) => x?.c === c && x.k === 'q');
const takesQueen = (s: State) => {
  const q = queenSq(s, other(s.turn));
  return legalActions(s).filter((a) => (a.t === 'move' || a.t === 'champ') && a.to === q);
};
const winsQueenIn2 = (s: State) => legalActions(s).filter((a) => {
  const n = play(s, a)!;
  return !n.result && legalActions(n).every((r) => takesQueen(play(n, r)!).length > 0);
});

test('Neue Motive: jede Lösung ist über play() eindeutig', () => {
  for (const id of Object.keys(GOALS)) assert.ok(getPuzzle(id), `${id}: Puzzle fehlt`);
  for (const p of PUZZLES) {
    const goal = GOALS[p.id];
    if (!goal) continue;
    let s: State = buildPuzzleState(p.setup);
    for (let i = 0; i < p.steps.length; i++) {
      const left = p.steps.length - i;
      let good: Action[];
      if (goal === 'defend') {
        assert.equal(left, 1, `${p.id}: Verteidigung hat genau einen Schritt`);
        good = legalActions(s).filter((a) => { const n = play(s, a)!; return n.result ? n.result.winner === s.turn : !hasMate(n); });
      } else if (goal === 'winQueen') {
        good = left === 1 ? takesQueen(s) : winsQueenIn2(s);
      } else {
        assert.ok(left <= 2, `${p.id}: höchstens Matt in 2`);
        if (left === 2) assert.deepEqual(mateIn1(s), [], `${p.id}: kein Matt in 1 als Abkürzung`);
        good = left === 1 ? mateIn1(s) : mateIn2(s);
      }
      assert.deepEqual(keys(p.steps[i].accept), keys(good), `${p.id} Schritt ${i}: akzeptierte Züge = Gewinnzüge`);
      s = play(s, p.steps[i].accept[0])!;
      if (goal === 'mate' && left === 1) assert.deepEqual(s.result, { winner: p.setup.turn, reason: 'mate' }, `${p.id}: endet matt`);
      if (goal === 'winQueen' && left === 1) assert.equal(queenSq(s, other(p.setup.turn)), -1, `${p.id}: Dame erobert`);
      const reply = p.steps[i].reply;
      if (reply) s = play(s, reply)!;
    }
  }
});

// Kursaufgaben, deren Ziel die Suche aus tests/solver.ts prüft: Die Karte leistet, was der Text sagt.
const course = (id: string) => {
  const p = getPuzzle(id)!;
  return { s: buildPuzzleState(p.setup), accept: p.steps[0].accept };
};
const DEPTH = 6; // reicht bis zum dritten eigenen Zug samt Antwort
const best = (s: State, actions: Action[]) => Math.max(...actions.map((a) => actionValue(s, a, DEPTH)));
const others = (s: State, accept: Action[]) => legalActions(s).filter((a) => !accept.some((ok) => sameAction(ok, a)));
const onlyAccepted = (s: State, accept: Action[]) =>
  assert.equal(rival(s, accept, best(s, accept) - MARGIN + 1, DEPTH), undefined, 'jeder andere Zug ist klar schlechter');

test('Schildträger: die Lösung ist klar besser als jeder Zug ohne Karte', () => {
  const { s, accept } = course('shieldbearer');
  const without = others(s, accept).filter((a) => a.t !== 'hero');
  assert.ok(best(s, accept) >= best(s, without) + MARGIN, `${best(s, accept)} gegen ${best(s, without)}`);
});

test('Veteran: die Lösung ist klar besser als jeder andere Zug', () => {
  const { s, accept } = course('veteran');
  onlyAccepted(s, accept);
});

test('Kaiserin-Rettung: die Dame ist angegriffen, danach nicht mehr schlagbar und bleibt erhalten', () => {
  const { s, accept } = course('empress-rescue');
  const attacked = (st: State, by: Color) => covers(st, st.board.findIndex((x) => x?.c === by && x.k === 'n'), queenSq(st, other(by)));
  assert.ok(attacked(s, 'b'), 'die Dame steht im Angriff');
  const n = play(s, accept[0])!;
  assert.ok(!legalActions(n).some((a) => a.t !== 'resign' && a.t !== 'hero' && a.to === queenSq(n, 'w')), 'Dame nicht sofort schlagbar');
  onlyAccepted(s, accept);
});

test('Shield wall: akzeptiert genau den Zug, nach dem kein erzwungenes Matt folgt', () => {
  const { s, accept } = course('shield-wall');
  const holds = legalActions(s).filter((a) => !forcesMate(searchStep(s, a), 3));
  assert.deepEqual(keys(accept), keys(holds));
});

if (isRebalancedEngine) {
  test('Live-Engine Vollprüfung: alle Puzzles komplett spielbar', () => {
    for (const p of PUZZLES) {
      let s: State = buildPuzzleState(p.setup);
      for (const step of p.steps) {
        for (const candidate of step.accept) {
          const next = play(s, candidate);
          assert.ok(next, `${p.id}: akzeptierter Zug nicht legal: ${JSON.stringify(candidate)}`);
        }
        s = play(s, step.accept[0])!;
        if (step.reply) {
          const replied = play(s, step.reply);
          assert.ok(replied, `${p.id}: Gegnerantwort nicht legal: ${JSON.stringify(step.reply)}`);
          s = replied;
        }
      }
    }
  });
}

test('Pool: generierte Rätsel sind legal, Tagesrätsel stabil, Serie zählt richtig', () => {
  for (const p of POOL) {
    const s = buildPuzzleState(p.setup);
    for (const a of p.steps[0].accept) assert.ok(play(s, a), `${p.id}: Lösung nicht legal`);
  }
  const d = new Date(2026, 11, 2, 9);
  assert.equal(dailyPuzzle(d).id, dailyPuzzle(new Date(2026, 11, 2, 23)).id);
  assert.equal(nextStreak({ day: 10, streak: 4 }, 11).streak, 5);
  assert.equal(nextStreak({ day: 10, streak: 4 }, 10).streak, 4);
  assert.equal(nextStreak({ day: 8, streak: 4 }, 11).streak, 1);
  assert.equal(nextStreak(null, 11).streak, 1);
  assert.equal(new Set(rushOrder(POOL).map((p) => p.id)).size, POOL.length);
});

test('Jedes Rätsel (Liste, Tutorial, Grundkurs, Rush-Pool) ist über judgeStep lösbar, wie in der Oberfläche', () => {
  for (const p of [...POOL, ...TUTORIAL_PUZZLES, ...BASICS_TASKS]) {
    assert.ok(solve(p), `${p.id}: Musterlösung endet nicht mit „gelöst“`);
  }
});

test('judgeStep: falsche Aktion bleibt ohne Folgen, Antwort vor dem nächsten Schritt, letzter Schritt löst', () => {
  const multi = PUZZLES.find((p) => p.steps.length > 1 && p.steps[0].reply)!;
  const s0 = buildPuzzleState(multi.setup);
  const wrong = legalActions(s0).find((a) => !multi.steps[0].accept.some((ok) => sameAction(ok, a)))!;
  assert.deepEqual(judgeStep(multi, 0, s0, wrong), { kind: 'wrong' });
  const r = judgeStep(multi, 0, s0, multi.steps[0].accept[0]);
  assert.equal(r.kind, 'reply');
  assert.ok(r.kind === 'reply' && sameAction(r.reply, multi.steps[0].reply!));
  assert.deepEqual(judgeStep(multi, multi.steps.length, s0, wrong), { kind: 'wrong' }, 'Schritt außerhalb der Aufgabe');
  const one = PUZZLES.find((p) => p.steps.length === 1)!;
  assert.equal(judgeStep(one, 0, buildPuzzleState(one.setup), one.steps[0].accept[0]).kind, 'solved');
});

test('Kartenkurs: jede Aufgabe hat mindestens zwei Fehlzüge mit Grund (de, en), die in der Ausgangsstellung legal und falsch sind', () => {
  for (const p of TUTORIAL_PUZZLES) {
    const s = buildPuzzleState(p.setup);
    const wrong = p.steps[0].wrong ?? [];
    if (legalActions(s).length === 1) {
      // Nur der Monarch: Im Schach gibt es genau einen legalen Zug, einen Fehlzug kann es nicht geben.
      assert.equal(p.id, 'monarch');
      assert.equal(wrong.length, 0);
      continue;
    }
    assert.ok(wrong.length >= 2, p.id + ': mindestens zwei Fehlzüge');
    for (const w of wrong) {
      assert.ok(legalActions(s).some((a) => sameAction(a, w.action)), p.id + ': Fehlzug nicht legal');
      const r = judgeStep(p, 0, s, w.action);
      assert.ok(r.kind === 'wrong' && r.why === w.why, p.id + ': Grund wird geliefert');
      assert.ok(w.why.de.trim().length >= 20 && w.why.en.trim().length >= 20, p.id + ': Grund de/en');
    }
  }
});

test('Aufgabenmarkierung: für jede Aufgabe in Grundkurs und Kartenkurs mindestens eine Figur und ein Zielfeld aus der Musterlösung', () => {
  for (const p of [...BASICS_TASKS, ...TUTORIAL_PUZZLES]) {
    p.steps.forEach((_, i) => {
      const m = taskMarks(p, i);
      assert.ok(m.pieces.length >= 1 && m.targets.length >= 1, p.id + ': Figur und Ziel');
    });
    const s = buildPuzzleState(p.setup);
    const m = taskMarks(p, 0);
    for (const sq of m.pieces) assert.equal(s.board[sq]?.c, p.setup.turn, p.id + ': markierte Figur gehört dem Spieler am Zug');
    assert.deepEqual(taskMarks(p, 99), { pieces: [], targets: [] });
  }
  const king = BASICS_TASKS.find((t) => t.id === 'basics-pieces-king')!;
  assert.deepEqual(taskMarks(king, 0), { pieces: [parseSq('e4')], targets: [parseSq('d5')] });
});

test('Kartenkurs-Vorführung: die Aktion ist die erste akzeptierte der Musterlösung und in der Ausgangsstellung legal', () => {
  for (const p of TUTORIAL_PUZZLES) {
    const s = buildPuzzleState(p.setup);
    const a = demoAction(p);
    assert.ok(sameAction(a, p.steps[0].accept[0]), p.id + ': erste akzeptierte Aktion');
    assert.ok(legalActions(s).some((l) => sameAction(l, a)), p.id + ': legal in der Ausgangsstellung');
    assert.ok(play(s, a), p.id + ': play() nimmt sie an');
    assert.deepEqual(buildPuzzleState(p.setup).board, s.board, p.id + ': Ausgangsstellung bleibt unberührt');
  }
});

console.log(`ALLE ${count} Puzzle-Tests bestanden.`);
