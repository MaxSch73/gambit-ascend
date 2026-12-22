// Bot, Evaluation, Worker & Key-Moment Tests: node --no-warnings tests/bot.test.ts
import assert from 'node:assert/strict';
import {
  newGame, play, legalActions, createPosition, positionKey,
  type State, type Loadout, type Action, type Kind,
} from '../src/core/chess.ts';
import {
  evaluate, pickBotMove, findKeyMoments, positionHash,
  type BotLevel,
} from '../src/lib/bot.ts';
import { humanThinkMs } from '../src/lib/ui.ts';
import { handleBotWorkerRequest } from '../src/lib/botWorker.ts';
import { createBotClient } from '../src/lib/botClient.ts';
import { botById, botOptions } from '../src/lib/bots.ts';

const NONE: Loadout = { evo: null, hero: null, champ: null };
const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
const sameAction = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);

function run(s: State, ...steps: (string | Action)[]): State {
  for (const step of steps) {
    const a: Action = typeof step === 'string'
      ? { t: 'move', from: sq(step.slice(0, 2)), to: sq(step.slice(2, 4)), ...(step[4] ? { promo: step[4] as Kind } : {}) }
      : step;
    const n = play(s, a);
    assert.ok(n, 'nicht erlaubt: ' + JSON.stringify(step) + ' nach ' + s.history.join(' '));
    s = n;
  }
  return s;
}

function emptyBoard(white: Loadout = NONE, black: Loadout = NONE): State {
  const s = newGame(white, black);
  for (let i = 0; i < 64; i++) s.board[i] = null;
  s.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  return s;
}

/** Ohne Uhr rechnen: Ergebnisse hängen an der Tiefe, nicht an der Rechnerlast. Stufe 3 begrenzt sonst nur die Zeit. */
const fest = (level: BotLevel) => ({ timeBudgetMs: 1e9, ...(level === 3 ? { maxDepth: 4 } : {}) });

let count = 0;
const test = (name: string, fn: () => void) => {
  fn();
  count++;
  console.log('ok', name);
};
const testAsync = async (name: string, fn: () => Promise<void>) => {
  await fn();
  count++;
  console.log('ok', name);
};

// ---------- 1. Evaluation ----------

test('evaluate: Startstellung nahezu ausgeglichen', () => {
  const s = newGame(NONE, NONE);
  const ev = evaluate(s);
  assert.ok(ev >= -25 && ev <= 25, `expected near 0, got ${ev}`);
});

test('evaluate: Materialvorteil und Terminalzustände (Matt / Remis)', () => {
  const s = newGame(NONE, NONE);
  // Remove Black's queen -> White is up ~900cp
  s.board[sq('d8')] = null;
  const evUpQ = evaluate(s);
  assert.ok(evUpQ >= 800, `expected >= 800 with extra Queen, got ${evUpQ}`);

  // Scholar's mate terminal score
  const mateW = run(newGame(NONE, NONE), 'e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7');
  assert.equal(evaluate(mateW), 30000 - mateW.ply);

  // Stalemate returns 0
  const stale = emptyBoard();
  stale.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  stale.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  stale.board[sq('b1')] = { id: 3, c: 'w', k: 'q', charge: 0 };
  const drawn = run(stale, 'b1g6');
  assert.equal(drawn.result?.winner, null);
  assert.equal(evaluate(drawn), 0);
});

test('evaluate: Gambit-Ascend Fähigkeiten (Evo, Hero, Shield, Frozen, Stasis, QueenLimit, Champ)', () => {
  // Evo bonus: evolved Knight vs unevolved Knight
  const sUnevo = emptyBoard({ evo: 'n', hero: null, champ: null }, NONE);
  sUnevo.board[sq('e1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  sUnevo.board[sq('e8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  sUnevo.board[sq('d4')] = { id: 3, c: 'w', k: 'n', charge: 0 };
  const sEvo: State = JSON.parse(JSON.stringify(sUnevo));
  sEvo.board[sq('d4')]!.charge = 5;
  assert.ok(evaluate(sEvo) - evaluate(sUnevo) >= 60, 'evolved Knight should add >= 60cp');

  // Unused Hero (Seher hält 10 cp zurück) vs spent Hero
  const sHeroUnused = emptyBoard({ evo: null, hero: 'b', champ: null }, NONE);
  sHeroUnused.board[sq('e1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  sHeroUnused.board[sq('e8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  sHeroUnused.board[sq('c4')] = { id: 3, c: 'w', k: 'b', charge: 0 };
  sHeroUnused.board[sq('a2')] = { id: 4, c: 'w', k: 'p', charge: 0 }; // sonst totes Material
  const sHeroSpent: State = JSON.parse(JSON.stringify(sHeroUnused));
  sHeroSpent.heroUsed.w = true;
  assert.equal(evaluate(sHeroUnused) - evaluate(sHeroSpent), 10);

  // Shield (+), Frozen (-), Stasis (Frozen + Shield: less severe than pure Frozen)
  const base = emptyBoard();
  base.board[sq('e1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  base.board[sq('e8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  base.board[sq('d4')] = { id: 3, c: 'w', k: 'r', charge: 0 };
  const evBase = evaluate(base);

  const sShield: State = JSON.parse(JSON.stringify(base));
  sShield.shield = [{ id: 3, until: 4 }];
  assert.ok(evaluate(sShield) > evBase + 20, 'shielded Rook should get positive bonus');

  const sFrozen: State = JSON.parse(JSON.stringify(base));
  sFrozen.frozen = [{ id: 3, until: 4 }];
  assert.ok(evaluate(sFrozen) < evBase - 40, 'frozen Rook should get negative penalty');

  const sStasis: State = JSON.parse(JSON.stringify(base));
  sStasis.shield = [{ id: 3, until: 4 }];
  sStasis.frozen = [{ id: 3, until: 4 }];
  assert.ok(
    evaluate(sStasis) < evBase && evaluate(sStasis) > evaluate(sFrozen),
    'stasis (shield+frozen) penalty should be smaller than pure frozen',
  );

  // Empress queenLimit (Abzug 30 cp je gesperrtem eigenem Zug)
  const sQueen = emptyBoard({ evo: null, hero: null, champ: 'q' }, NONE);
  sQueen.board[sq('e1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  sQueen.board[sq('e8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  sQueen.board[sq('d4')] = { id: 3, c: 'w', k: 'q', charge: 0 };
  sQueen.ply = 12;
  sQueen.champReady = { w: 24, b: 24 };
  const sLimited: State = JSON.parse(JSON.stringify(sQueen));
  sLimited.queenLimit.w = 17;
  assert.equal(evaluate(sQueen) - evaluate(sLimited), 90);
  sLimited.queenLimit.w = 13; // nur noch ein eigener Zug gesperrt
  assert.equal(evaluate(sQueen) - evaluate(sLimited), 30);

  // Champion readiness bonus (+35 when ready vs far cooldown)
  const sReady: State = JSON.parse(JSON.stringify(sQueen));
  sReady.champReady.w = 10;
  assert.equal(evaluate(sReady) - evaluate(sQueen), 35);
});

// ---------- 2. Legality Across All 3 Levels ----------

test('pickBotMove: legale Züge aus Startstellung auf allen 3 Stufen', () => {
  const s = newGame({ evo: 'n', hero: 'b', champ: 'q' }, { evo: 'r', hero: 'p', champ: 'k' });
  const legal = legalActions(s);

  for (const level of [1, 2, 3] as BotLevel[]) {
    const res = pickBotMove(s, level, { seed: 42 });
    assert.ok(res, `level ${level} must return a move`);
    assert.ok(legal.some((a) => sameAction(a, res.action)), `level ${level} returned illegal action`);
    assert.ok(play(s, res.action) !== null, `play() rejected level ${level} move`);
    assert.ok(res.depth >= 1 && res.nodes >= 1);
  }
});

test('pickBotMove: Level 1 deterministisch bei gleichem Seed', () => {
  const s = newGame(NONE, NONE);
  const a = pickBotMove(s, 1, { seed: 1337, maxDepth: 1, timeBudgetMs: 1e9 });
  const b = pickBotMove(s, 1, { seed: 1337, maxDepth: 1, timeBudgetMs: 1e9 });
  assert.ok(a && b);
  assert.deepEqual(a.action, b.action);
  assert.equal(a.score, b.score);
});

test('pickBotMove: extremer Zeitdruck (1ms) liefert immer einen legalen Zug', () => {
  const s = newGame({ evo: 'r', hero: 'n', champ: 'k' }, { evo: 'b', hero: 'r', champ: 'q' });
  const res = pickBotMove(s, 3, { timeBudgetMs: 1 });
  assert.ok(res, 'must fallback cleanly even at 1ms budget');
  assert.ok(play(s, res.action) !== null, 'fallback move must be legal');
});

// ---------- 3. Tactics: Mate-in-1 & Hanging Queen ----------

test('pickBotMove: findet erzwungenes Matt in 1 (Schäfermatt) auf allen 3 Stufen', () => {
  const s = run(newGame(NONE, NONE), 'e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6');
  const mateMove: Action = { t: 'move', from: sq('h5'), to: sq('f7') };

  for (const level of [1, 2, 3] as BotLevel[]) {
    const res = pickBotMove(s, level, { ...fest(level), seed: 99 });
    assert.ok(res, `level ${level} must find mate`);
    assert.deepEqual(res.action, mateMove, `level ${level} missed Scholar's mate Qxf7#`);
    const next = play(s, res.action);
    assert.equal(next?.result?.reason, 'mate');
    assert.ok(res.score > 28000, `expected mate score, got ${res.score}`);
  }
});

test('pickBotMove: findet Grundreihenmatt in 1', () => {
  const s = emptyBoard();
  s.board[sq('g1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  s.board[sq('g8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  s.board[sq('f7')] = { id: 3, c: 'b', k: 'p', charge: 0 };
  s.board[sq('g7')] = { id: 4, c: 'b', k: 'p', charge: 0 };
  s.board[sq('h7')] = { id: 5, c: 'b', k: 'p', charge: 0 };
  s.board[sq('a1')] = { id: 6, c: 'w', k: 'r', charge: 0 };

  const res = pickBotMove(s, 2, fest(2));
  assert.ok(res);
  assert.deepEqual(res.action, { t: 'move', from: sq('a1'), to: sq('a8') });
  assert.equal(play(s, res.action)?.result?.reason, 'mate');
});

test('pickBotMove: schlägt ungedeckte hängende Dame auf allen 3 Stufen', () => {
  const s = emptyBoard();
  s.board[sq('e1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  s.board[sq('e8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  s.board[sq('a2')] = { id: 3, c: 'w', k: 'p', charge: 0 };
  s.board[sq('h7')] = { id: 4, c: 'b', k: 'p', charge: 0 };
  s.board[sq('c3')] = { id: 5, c: 'w', k: 'n', charge: 0 };
  // Undefended Black Queen on d5 — White Knight can capture Nxc3xd5!
  s.board[sq('d5')] = { id: 6, c: 'b', k: 'q', charge: 0 };

  const captureQ: Action = { t: 'move', from: sq('c3'), to: sq('d5') };
  for (const level of [1, 2, 3] as BotLevel[]) {
    const res = pickBotMove(s, level, { ...fest(level), seed: 7 });
    assert.ok(res);
    assert.deepEqual(res.action, captureQ, `level ${level} failed to capture hanging Queen on d5`);
  }
});

test('pickBotMove: verschenkt eigene Dame nicht in 1 Zug (Horizont-Sicherheit)', () => {
  const s = emptyBoard();
  s.board[sq('e1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  s.board[sq('g8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  // White Queen on d5 is attacked by Black Rook on d8! White must save it.
  s.board[sq('d5')] = { id: 3, c: 'w', k: 'q', charge: 0 };
  s.board[sq('d8')] = { id: 4, c: 'b', k: 'r', charge: 0 };
  s.board[sq('a2')] = { id: 5, c: 'w', k: 'p', charge: 0 };

  const res = pickBotMove(s, 2, fest(2));
  assert.ok(res);
  assert.equal(res.action.t, 'move');
  if (res.action.t === 'move') {
    // Either White captures the rook (Qxd8) or moves the Queen off the d-file safely.
    assert.equal(res.action.from, sq('d5'), 'bot should move/save the attacked Queen');
    assert.notEqual(res.action.to, sq('d6'));
    assert.notEqual(res.action.to, sq('d7'));
  }
});

// ---------- 4. Finished Games Return Null ----------

test('totes Material: Bewertung 0, und der Bot tauscht seinen Vorteil nicht dorthin ab', () => {
  // Weiß: König und Läufer gegen König und Bauer. Lxc7 ließe nur König und Läufer gegen König übrig, also remis.
  const s = emptyBoard(NONE, NONE);
  const put = (at: string, c: 'w' | 'b', k: Kind) => { s.board[sq(at)] = { id: s.nextId++, c, k, charge: 0 }; };
  put('a1', 'w', 'k'); put('e5', 'w', 'b'); put('a8', 'b', 'k'); put('c7', 'b', 'p');
  const res = pickBotMove(s, 2, { timeBudgetMs: 1e9, maxDepth: 3, seed: 0 });
  assert.ok(res);
  assert.ok(!(res.action.t === 'move' && res.action.to === sq('c7')), JSON.stringify(res.action));
  s.board[sq('c7')] = null;
  assert.equal(evaluate(s), 0);
});

test('Wiederholung: Stellung aus der Partiegeschichte zählt auch unterhalb der Wurzel als Remis', () => {
  // Weiß hat Dame gegen zwei Türme und droht Grundreihenmatt zu bekommen: Dauerschach Qf7+ Kh8 erreicht
  // eine Stellung, die in der Partie schon einmal stand. Bei Tiefe 2 liegt sie am Horizont.
  const sqn = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
  let s = createPosition({
    pieces: [
      { sq: sqn('g1'), c: 'w', k: 'k' }, { sq: sqn('f7'), c: 'w', k: 'q' },
      { sq: sqn('f2'), c: 'w', k: 'p' }, { sq: sqn('g2'), c: 'w', k: 'p' }, { sq: sqn('h2'), c: 'w', k: 'p' },
      { sq: sqn('h8'), c: 'b', k: 'k' }, { sq: sqn('a3'), c: 'b', k: 'r' }, { sq: sqn('b3'), c: 'b', k: 'r' },
      { sq: sqn('g6'), c: 'b', k: 'p' }, { sq: sqn('h6'), c: 'b', k: 'p' },
    ],
  });
  s = play(s, { t: 'move', from: sqn('f7'), to: sqn('f8') })!;
  s = play(s, { t: 'move', from: sqn('h8'), to: sqn('h7') })!;
  const r = pickBotMove(s, 3, { timeBudgetMs: 1e9, maxDepth: 2, maxQDepth: 0 });
  assert.deepEqual(r?.action, { t: 'move', from: sqn('f8'), to: sqn('f7') });
  assert.equal(r?.score, 0);
});

test('pickBotMove: gibt null bei beendeten Partien zurück (Matt, Patt, Aufgabe)', () => {
  const mated = run(newGame(NONE, NONE), 'e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7');
  assert.equal(pickBotMove(mated, 1), null);
  assert.equal(pickBotMove(mated, 2), null);
  assert.equal(pickBotMove(mated, 3), null);

  const resigned = play(newGame(NONE, NONE), { t: 'resign', c: 'w' })!;
  assert.equal(pickBotMove(resigned, 2), null);
});

// ---------- 5. Key-Moment Analysis ----------

test('findKeyMoments: erkennt groben Damen-Einsteller präzise auf dem Fehler-Halbzug', () => {
  const states: State[] = [newGame(NONE, NONE)];
  // 1. e4 e5 2. Nc3 Nf6 3. Qh5?? (hangs Queen cleanly to Nxh5!)
  const moves = ['e2e4', 'e7e5', 'b1c3', 'g8f6', 'd1h5', 'f6h5', 'f1c4', 'b8c6'];
  for (const m of moves) {
    const next = run(states[states.length - 1], m);
    states.push(next);
  }

  const moments = findKeyMoments(states, 3);
  assert.ok(moments.length >= 1, 'should detect at least one key moment');
  const blunder = moments.find((m) => m.ply === 5);
  assert.ok(blunder, `expected blunder on ply 5 (d1h5), got ${JSON.stringify(moments)}`);
  assert.equal(blunder.mover, 'w');
  assert.equal(blunder.kind, 'blunder');
  assert.ok(blunder.swing >= 600, `expected major Queen blunder swing >= 600, got ${blunder.swing}`);
  assert.ok(blunder.scoreAfter < blunder.scoreBefore - 500);
});

test('findKeyMoments: ruhige Eröffnung hat keine Key-Moments, 60-Halbzug-Partie höchstens 3, chronologisch', () => {
  // Quiet balanced opening
  const quiet: State[] = [newGame(NONE, NONE)];
  for (const m of ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6']) {
    quiet.push(run(quiet[quiet.length - 1], m));
  }
  assert.equal(findKeyMoments(quiet, 3).length, 0, 'quiet opening should not trigger false blunders');

  // Generate a 60-ply game using fast deterministic depth-1 moves for findKeyMoments
  const gameStates: State[] = [
    newGame({ evo: 'n', hero: 'b', champ: 'q' }, { evo: 'r', hero: 'p', champ: 'k' }),
  ];
  while (gameStates.length < 61) {
    const curr = gameStates[gameStates.length - 1];
    if (curr.result) break;
    const legal = legalActions(curr);
    if (!legal.length) break;
    // Fast deterministic pick to build a realistic 60-ply sequence quickly
    const pick = legal[(gameStates.length * 7 + curr.ply * 3) % legal.length];
    const next = play(curr, pick);
    if (!next) break;
    gameStates.push(next);
  }

  const moments = findKeyMoments(gameStates, 3);

  assert.ok(moments.length <= 3, 'must respect maxMoments');
  for (let i = 1; i < moments.length; i++) {
    assert.ok(moments[i].ply > moments[i - 1].ply, 'moments must be chronologically ordered');
  }
});

// ---------- 6. Worker Handler & BotClient Fallback ----------

await testAsync('botWorker & botClient: Request-Handler und Node-Fallback funktionieren sauber', async () => {
  const s = run(newGame(NONE, NONE), 'e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6');

  const moveResp = handleBotWorkerRequest({ id: 1, type: 'move', state: s, level: 1, seed: 5, timeBudgetMs: 1e9 });
  assert.equal(moveResp.id, 1);
  assert.equal(moveResp.type, 'move');
  assert.deepEqual(moveResp.result?.action, { t: 'move', from: sq('h5'), to: sq('f7') });

  const analyzeResp = handleBotWorkerRequest({ id: 2, type: 'analyze', states: [newGame(NONE, NONE), s] });
  assert.equal(analyzeResp.id, 2);
  assert.equal(analyzeResp.type, 'analyze');
  assert.ok(Array.isArray(analyzeResp.review.moments));
  assert.equal(analyzeResp.review.evals.length, 2);

  const client = createBotClient();
  const clientRes = await client.requestMove(s, 1, { seed: 5, timeBudgetMs: 1e9 });
  assert.deepEqual(clientRes?.action, { t: 'move', from: sq('h5'), to: sq('f7') });

  // Cancel resolves pending gracefully without throwing
  const pending = client.requestMove(newGame(NONE, NONE), 1);
  client.cancel();
  assert.equal(await pending, null);

  // Analyse ohne Worker: läuft in Häppchen, liefert ein Ergebnis und lässt sich mittendrin abbrechen
  const states = [newGame(NONE, NONE), s];
  const review = await client.analyzeGame(states, 1);
  assert.equal(review?.evals.length, 2);
  const longStates = Array.from({ length: 30 }, () => newGame(NONE, NONE));
  const running = client.analyzeGame(longStates, 1);
  await new Promise((r) => setTimeout(r, 0)); // erst nach dem Start des Ersatzlaufs ohne Worker abbrechen
  client.cancel();
  assert.equal(await running, null, 'abgebrochene Analyse liefert null');

  // Eine neue Anfrage (nächste Partie, anderes Replay) wartet nicht hinter einer laufenden Analyse
  const stale = client.analyzeGame(longStates, 1);
  const move = client.requestMove(s, 1);
  assert.equal(await stale, null, 'überholte Analyse liefert null');
  assert.ok((await move)?.action);
  const older = client.analyzeGame(longStates, 1);
  const newer = client.analyzeGame(states, 1);
  assert.equal(await older, null);
  assert.equal((await newer)?.evals.length, 2);

  client.dispose();
  assert.equal(await client.requestMove(s, 1), null);
});

test('Bot-Denkzeit: kurz bei erzwungenem Zug, länger im Schach, gedeckelt', () => {
  const start = newGame(NONE, NONE);
  const mid = (s: State) => humanThinkMs(s, 3, 0.5);
  assert.ok(humanThinkMs(start, 3, 0.5) < mid(run(newGame(NONE, NONE), 'e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'd2d3', 'f8c5')), 'Eröffnung schneller');
  const check = run(newGame(NONE, NONE), 'e2e4', 'f7f6', 'd2d4', 'g7g5', 'd1h5');
  assert.equal(legalActions(check).filter((a) => a.t !== 'resign').length, 0, 'Narrenmatt-Stellung: keine Züge');
  const checked = run(newGame(NONE, NONE), 'e2e4', 'e7e5', 'f1c4', 'd7d6', 'c4f7');
  const quiet = run(newGame(NONE, NONE), 'e2e4', 'e7e5', 'f1c4', 'd7d6', 'b1c3');
  assert.ok(mid(checked) > mid(quiet), 'Schach dauert länger');
  const forced = emptyBoard();
  forced.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  forced.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  forced.board[sq('b8')] = { id: 3, c: 'b', k: 'r', charge: 0 };
  forced.board[sq('h2')] = { id: 4, c: 'b', k: 'r', charge: 0 };
  forced.ply = 40;
  assert.ok(humanThinkMs(forced, 3, 0.5) <= 500, 'erzwungen: kurz');
  for (const r of [0, 0.99]) assert.ok(humanThinkMs(checked, 3, r) <= 2500, 'Deckel');
  assert.ok(humanThinkMs(quiet, 3, 0) < humanThinkMs(quiet, 3, 0.99), 'gestreut');
});

// ---------- Zobrist-Hash und Suche ----------

test('positionHash: Zugumstellung gleich, Zugrecht/Ladung/Schild unterscheiden', () => {
  const a = run(newGame(NONE, NONE), 'g1f3', 'g8f6', 'b1c3', 'b8c6');
  const b = run(newGame(NONE, NONE), 'b1c3', 'b8c6', 'g1f3', 'g8f6');
  assert.deepEqual(positionHash(a), positionHash(b), 'gleiche Stellung über andere Zugfolge');
  const c = run(newGame(NONE, NONE), 'g1f3', 'g8f6', 'b1c3');
  const d = run(newGame(NONE, NONE), 'b1c3', 'g8f6', 'g1f3');
  assert.deepEqual(positionHash(c), positionHash(d));
  assert.notDeepEqual(positionHash(a), positionHash(c), 'andere Stellung');
  const turn = { ...a, turn: 'b' as const };
  assert.notDeepEqual(positionHash(a), positionHash(turn), 'Zugrecht zählt');
  const shield = { ...a, shield: [{ id: a.board[sq('a2')]!.id, until: a.ply + 2 }] };
  assert.notDeepEqual(positionHash(a), positionHash(shield), 'Schild zählt');
  // Seher: 6 Halbzüge Restdauer, 5 und 6 müssen sich unterscheiden (sonst teilen sie sich Tabelleneinträge)
  const f = (left: number) => ({ ...a, frozen: [{ id: a.board[sq('a7')]!.id, until: a.ply + left }] });
  assert.notDeepEqual(positionHash(f(5)), positionHash(f(6)), 'Restdauer 5 und 6 unterscheiden');
  const evo = run(newGame({ evo: 'n', hero: null, champ: null }, NONE), 'g1f3', 'g8f6', 'b1c3', 'b8c6');
  const charged = { ...evo, board: evo.board.slice() };
  charged.board[sq('f3')] = { ...charged.board[sq('f3')]!, charge: 2 };
  assert.notDeepEqual(positionHash(evo), positionHash(charged), 'Ladung zählt');
});

test('pickBotMove: tiefe Suche (Tabelle, Null-Move, LMR) liefert legale Züge und findet Matt in 2', () => {
  // Weiß: Td1-d8+ Txd8, Txd8# (Grundreihe, beide Türme)
  const s = emptyBoard();
  s.board[sq('g1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  s.board[sq('f2')] = { id: 2, c: 'w', k: 'p', charge: 0 };
  s.board[sq('g2')] = { id: 3, c: 'w', k: 'p', charge: 0 };
  s.board[sq('h2')] = { id: 4, c: 'w', k: 'p', charge: 0 };
  s.board[sq('d1')] = { id: 5, c: 'w', k: 'r', charge: 0 };
  s.board[sq('d2')] = { id: 6, c: 'w', k: 'r', charge: 0 };
  s.board[sq('g8')] = { id: 7, c: 'b', k: 'k', charge: 0 };
  s.board[sq('f7')] = { id: 8, c: 'b', k: 'p', charge: 0 };
  s.board[sq('g7')] = { id: 9, c: 'b', k: 'p', charge: 0 };
  s.board[sq('h7')] = { id: 10, c: 'b', k: 'p', charge: 0 };
  s.board[sq('c8')] = { id: 11, c: 'b', k: 'r', charge: 0 };
  s.board[sq('a6')] = { id: 12, c: 'b', k: 'q', charge: 0 };
  const res = pickBotMove(s, 3, { maxDepth: 6, timeBudgetMs: 1e9 });
  assert.ok(res);
  assert.deepEqual(res.action, { t: 'move', from: sq('d2'), to: sq('d8') });
  assert.ok(res.score > 28000, `Mattwert erwartet, war ${res.score}`);
});

test('pickBotMove: Stufe 3 rechnet Tiefe 6 vollständig', () => {
  const s = run(newGame(NONE, NONE), 'e2e4', 'e7e5');
  const res = pickBotMove(s, 3, { timeBudgetMs: 1e9, maxDepth: 6 });
  assert.ok(res && res.depth === 6, `Tiefe 6 erwartet, war ${res?.depth}`);
});

test('pickBotMove: verbraucht den Monarchen nicht für einen Schritt, den der König auch ohne ihn machen kann', () => {
  // Weißer König h1 im Schach durch Th8: g1 und g2 erreicht er mit einem gewöhnlichen Zug, f1 und f3 nur gleitend.
  // Ein Gleiten nach g1/g2 ergäbe dieselbe Stellung, aber ohne bereiten Monarchen (Abklingzeit).
  const s = emptyBoard({ evo: null, hero: null, champ: 'k' }, NONE);
  s.board[sq('h1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  s.board[sq('a2')] = { id: 2, c: 'w', k: 'p', charge: 0 };
  s.board[sq('a8')] = { id: 3, c: 'b', k: 'k', charge: 0 };
  s.board[sq('h8')] = { id: 4, c: 'b', k: 'r', charge: 0 };
  s.champReady = { w: 0, b: 0 };
  const steps = [sq('g1'), sq('g2')];
  assert.ok(legalActions(s).some((a) => a.t === 'champ' && steps.includes(a.to)), 'Gleiten nach g1/g2 ist erlaubt');
  const simWeights = { evo: 1, hero: 0, safety: 1, attack: 0, champ: 0 }; // Simulation: kein Haltewert, Gleiten kostet in der Bewertung nichts
  const runs: { level: BotLevel; maxDepth: number; seed: number }[] = [
    ...Array.from({ length: 40 }, (_, seed) => ({ level: 1 as BotLevel, maxDepth: 1, seed })),
    { level: 2, maxDepth: 3, seed: 0 },
  ];
  for (const r of runs) {
    const res = pickBotMove(s, r.level, { timeBudgetMs: 1e9, maxDepth: r.maxDepth, weights: simWeights, seed: r.seed });
    assert.ok(res);
    assert.ok(!(res.action.t === 'champ' && steps.includes(res.action.to)), `Stufe ${r.level}, Seed ${r.seed}: ${JSON.stringify(res.action)}`);
  }
});

test('pickBotMove: verschwendet den Monarchen nicht an der 50-Züge-Grenze', () => {
  // Halbzug 99, Kh1 im Schach durch Th8: Gleiten nach g1/g2 zählt wie der Königszug und endet ebenso remis.
  const s = emptyBoard({ evo: null, hero: null, champ: 'k' }, NONE);
  const put = (at: string, c: 'w' | 'b', k: Kind) => { s.board[sq(at)] = { id: s.nextId++, c, k, charge: 0 }; };
  put('h1', 'w', 'k'); put('f1', 'w', 'n'); put('f3', 'w', 'p'); put('a3', 'w', 'q');
  for (const f of ['a4', 'b4', 'c4', 'd4']) put(f, 'w', 'p');
  put('a8', 'b', 'k'); put('h8', 'b', 'r');
  s.champReady = { w: 0, b: 0 };
  s.halfmove = 99;
  const simWeights = { evo: 1, hero: 0, safety: 1, attack: 0, champ: 0 };
  for (let seed = 0; seed < 40; seed++) {
    const res = pickBotMove(s, 1, { timeBudgetMs: 1e9, maxDepth: 1, weights: simWeights, seed });
    assert.ok(res);
    assert.notEqual(res.action.t, 'champ', `Seed ${seed}: ${JSON.stringify(res.action)}`);
  }
});

test('pickBotMove: alte Wiederholungen schalten den Monarchen-Filter nicht ab', () => {
  // Stellung aus dem ersten Monarchen-Test; eine früher zweimal gesehene, nicht mehr erreichbare Stellung ändert nichts.
  const s = emptyBoard({ evo: null, hero: null, champ: 'k' }, NONE);
  s.board[sq('h1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  s.board[sq('a2')] = { id: 2, c: 'w', k: 'p', charge: 0 };
  s.board[sq('a8')] = { id: 3, c: 'b', k: 'k', charge: 0 };
  s.board[sq('h8')] = { id: 4, c: 'b', k: 'r', charge: 0 };
  s.champReady = { w: 0, b: 0 };
  s.posCounts = { ...s.posCounts, 'alte Stellung vor einem Bauernzug': 2 };
  const steps = [sq('g1'), sq('g2')];
  const simWeights = { evo: 1, hero: 0, safety: 1, attack: 0, champ: 0 };
  for (let seed = 0; seed < 40; seed++) {
    const res = pickBotMove(s, 1, { timeBudgetMs: 1e9, maxDepth: 1, weights: simWeights, seed });
    assert.ok(res);
    assert.ok(!(res.action.t === 'champ' && steps.includes(res.action.to)), `Seed ${seed}: ${JSON.stringify(res.action)}`);
  }
});

test('pickBotMove: gleitet, wenn der gewöhnliche Königszug eine Stellung wiederholt', () => {
  // Weiß steht klar besser. Kh1 im Schach durch Th8, f1 (Turm) und f3 (Bauer) besetzt: nur Kg1/Kg2 oder Gleiten dorthin.
  // Die Stellungen nach Kg1 und Kg2 standen schon auf dem Brett: die Suche wertet den Königszug als Remis.
  const s = emptyBoard({ evo: null, hero: null, champ: 'k' }, NONE);
  const put = (at: string, c: 'w' | 'b', k: Kind) => { s.board[sq(at)] = { id: s.nextId++, c, k, charge: 0 }; };
  put('h1', 'w', 'k'); put('f1', 'w', 'r'); put('f3', 'w', 'p'); put('a3', 'w', 'q');
  for (const f of ['a4', 'b4', 'c4', 'd4']) put(f, 'w', 'p');
  put('a8', 'b', 'k'); put('h8', 'b', 'r');
  s.champReady = { w: 0, b: 0 };
  s.halfmove = 10;
  for (const to of ['g1', 'g2']) s.posCounts[positionKey(run(s, 'h1' + to), false)] = 1;
  const simWeights = { evo: 1, hero: 0, safety: 1, attack: 0, champ: 0 };
  for (const r of [{ level: 1 as BotLevel, maxDepth: 1, seed: 0 }, { level: 2 as BotLevel, maxDepth: 3, seed: 0 }]) {
    const res = pickBotMove(s, r.level, { timeBudgetMs: 1e9, maxDepth: r.maxDepth, weights: simWeights, seed: r.seed });
    assert.ok(res);
    assert.equal(res.action.t, 'champ', `Stufe ${r.level}: nimmt das Remis mit ${JSON.stringify(res.action)}`);
    assert.ok(res.score > 500, `Stufe ${r.level}: Gewinnstellung als ${res.score} bewertet`);
  }
});

test('pickBotMove: rechnet, wenn nach dem Monarchen-Filter nur ein Zug bleibt', () => {
  // Kh1 im Schach durch Th8 und Le4: legal sind nur Kg1 und das Gleiten nach g1. Der Filter lässt Kg1 übrig,
  // das Ergebnis muss trotzdem aus der Suche kommen (Partieanalyse nutzt score), nicht aus der Abkürzung für einen Zug.
  const s = emptyBoard({ evo: null, hero: null, champ: 'k' }, NONE);
  const put = (at: string, c: 'w' | 'b', k: Kind) => { s.board[sq(at)] = { id: s.nextId++, c, k, charge: 0 }; };
  put('h1', 'w', 'k'); put('f1', 'w', 'r');
  put('a8', 'b', 'k'); put('h8', 'b', 'r'); put('e4', 'b', 'b');
  s.champReady = { w: 0, b: 0 };
  assert.equal(legalActions(s).length, 2, JSON.stringify(legalActions(s)));
  const res = pickBotMove(s, 2, { timeBudgetMs: 1e9, maxDepth: 3, seed: 0 });
  assert.ok(res && res.depth > 1, `Suche erwartet, war Tiefe ${res?.depth}`);
});

test('pickBotMove: Nova setzt ohne Bedrohung des Turms kein Bollwerk ein', () => {
  const at = (p: string) => ({ c: p[0] as 'w' | 'b', k: p[1] as Kind, sq: sq(p.slice(2)) });
  const lo: Loadout = { evo: null, hero: 'r', champ: null };
  const s = createPosition({
    pieces: 'wkc1 wrd1 wrc7 wpa3 wpb2 wpc3 wph3 bkg8 brg2 brf8 bpc6 bpf7 bpg7 bph7'.split(' ').map(at),
    turn: 'b', loadout: { w: lo, b: lo },
  });
  const r = pickBotMove(s, 3, { ...botOptions(botById('nova')), timeBudgetMs: 1e9, seed: 1 });
  assert.notEqual(r?.action.t, 'hero', JSON.stringify(r?.action));
});

test('pickBotMove: Nova setzt das Bollwerk ein, wenn der Turm angegriffen ist', () => {
  const at = (p: string) => ({ c: p[0] as 'w' | 'b', k: p[1] as Kind, sq: sq(p.slice(2)) });
  const lo: Loadout = { evo: null, hero: 'r', champ: null };
  // Turm e4 ist durch den Läufer g6 an den König b1 gefesselt (Kartenkurs-Stellung).
  const s = createPosition({ pieces: 'wkb1 wre4 bkh8 bbg6'.split(' ').map(at), loadout: { w: lo, b: lo } });
  const r = pickBotMove(s, 3, { ...botOptions(botById('nova')), timeBudgetMs: 1e9, seed: 1 });
  assert.deepEqual(r?.action, { t: 'hero', from: sq('e4') });
});

console.log(`${count} Bot-Tests bestanden`);
