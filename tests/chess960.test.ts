// Chess960: Startstellungen, Rochade nach 960-Regeln, Perft und Wechselwirkung mit den Karten.
//   node --no-warnings tests/chess960.test.ts   (PERFT_DEPTH=4 für den langen Lauf)
import assert from 'node:assert/strict';
import {
  backRank960, createPosition, legalActions, newGame, play, playKnown, pos960, replayStates, searchStep,
  type Action, type Color, type Kind, type Loadout, type State,
} from '../src/core/chess.ts';
import { readReplay, encodeReplay, fen960 as startFen, formatS27Pgn } from '../src/lib/replay.ts';
import { replaySync } from '../src/lib/protocol.ts';
import { makeWatchPayload, readWatchPayload } from '../src/lib/watch.ts';
import { seed960 } from '../src/lib/modes.ts';

/** Wie `readReplay`, aber `null` statt des Grundes. */
const decodeReplay = (input: string) => { const r = readReplay(input); return typeof r === 'string' ? null : r; };

let count = 0;
const test = (name: string, fn: () => void) => { fn(); count++; console.log('ok', name); };
const sq = (n: string) => n.charCodeAt(0) - 97 + (Number(n[1]) - 1) * 8;
const mv = (u: string): Action => ({ t: 'move', from: sq(u.slice(0, 2)), to: sq(u.slice(2, 4)) });
const NONE: Loadout = { evo: null, hero: null, champ: null };
const rank = (n: number) => backRank960(n).join('');

/** Stellung aus X-FEN mit Shredder-Rochadebuchstaben (z. B. `HFhf`); Linien für alle 960-Rochaden gleich. */
function fen960(fen: string, loadout?: Partial<Record<Color, Loadout>>): State {
  const [rows, turn, ca, ep] = fen.split(' ');
  const pieces: { sq: number; c: Color; k: Kind }[] = [];
  rows.split('/').forEach((row, i) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { f += Number(ch); continue; }
      pieces.push({ sq: (7 - i) * 8 + f, c: ch === ch.toUpperCase() ? 'w' : 'b', k: ch.toLowerCase() as Kind });
      f++;
    }
  });
  const castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  let king = -1, k = -1, q = -1;
  for (const ch of ca === '-' ? '' : ca) {
    const c: Color = ch === ch.toUpperCase() ? 'w' : 'b';
    const file = ch.toLowerCase().charCodeAt(0) - 97;
    const kf = pieces.find((p) => p.c === c && p.k === 'k')!.sq & 7;
    king = kf;
    if (file > kf) { castle[c].k = true; k = file; } else { castle[c].q = true; q = file; }
  }
  const s = createPosition({ pieces, turn: turn as Color, castle, ep: ep === '-' ? -1 : sq(ep), loadout });
  s.c960 = { n: 0, king, k, q };
  return s;
}

function perft(s: State, legal: Action[], d: number): number {
  if (d === 1) return legal.length;
  let n = 0;
  for (const a of legal) { const c = playKnown(s, a, legal)!; n += perft(c.state, c.legal, d - 1); }
  return n;
}
function perftSearch(s: State, d: number): number {
  const legal = legalActions(s);
  if (d === 1) return legal.length;
  let n = 0;
  for (const a of legal) n += perftSearch(searchStep(s, a), d - 1);
  return n;
}

test('Startstellungen: 518 ist die normale Aufstellung, Nummern 0 und 959, alle 960 verschieden und gültig', () => {
  assert.equal(rank(518), 'rnbqkbnr');
  assert.equal(rank(0), 'bbqnnrkr');
  assert.equal(rank(959), 'rkrnnqbb');
  const seen = new Set<string>();
  for (let n = 0; n < 960; n++) {
    const r = rank(n);
    seen.add(r);
    const b = [...r].flatMap((x, i) => (x === 'b' ? [i] : []));
    assert.equal((b[0] + b[1]) % 2, 1, 'Läufer auf verschiedenen Farben');
    const [r1, kk, r2] = [r.indexOf('r'), r.indexOf('k'), r.lastIndexOf('r')];
    assert.ok(r1 < kk && kk < r2, 'König zwischen den Türmen');
  }
  assert.equal(seen.size, 960);
  assert.equal(pos960(518), undefined);
  assert.equal(pos960(960), undefined);
  assert.equal(pos960('3'), undefined);
  assert.equal(newGame(NONE, NONE, 518).c960, undefined, '518 = normale Partie');
  const s = newGame(NONE, NONE, 0);
  assert.deepEqual(s.c960, { n: 0, king: 6, k: 7, q: 5 });
  assert.equal(s.board[sq('a8')]?.k, 'b');
  assert.equal(legalActions(s).length, perftSearch(s, 1));
});

// Perft-Zahlen aus der Chess960-Liste von chessprogramming.org (Tiefe 1–4)
const PERFT: [string, number[]][] = [
  ['bqnb1rkr/pp3ppp/3ppn2/2p5/5P2/P2P4/NPP1P1PP/BQ1BNRKR w HFhf - 2 9', [21, 528, 12189, 326672]],
  ['2nnrbkr/p1qppppp/8/1ppb4/6PP/3PP3/PPP2P2/BQNNRBKR w HEhe - 1 9', [21, 807, 18002, 667366]],
  ['b1q1rrkb/pppppppp/3nn3/8/P7/1PPP4/4PPPP/BQNNRKRB w GE - 1 9', [20, 479, 10471, 273318]],
  ['qbbnnrkr/2pp2pp/p7/1p2pp2/8/P3PP2/1PPP1KPP/QBBNNR1R w hf - 0 9', [22, 593, 13440, 382958]],
  ['1nbbnrkr/p1p1ppp1/3p4/1p3P1p/3Pq2P/8/PPP1P1P1/QNBBNRKR w HFhf - 0 9', [28, 1120, 31058, 1171749]],
];
const DEPTH = Number(process.env.PERFT_DEPTH ?? 3);

test('Perft auf 960-Stellungen (Partieweg und Suchweg gleich)', () => {
  for (const [fen, want] of PERFT) {
    const s = fen960(fen);
    for (let d = 1; d <= DEPTH; d++) {
      assert.equal(perft(s, legalActions(s), d), want[d - 1], `${fen}: perft(${d})`);
      if (d <= 3) assert.equal(perftSearch(s, d), want[d - 1], `${fen}: perftSearch(${d})`);
    }
  }
});

test('Rochade: König auf Turmfeld, landet auf g/c, Turm auf f/d, Rechte weg', () => {
  // König b1, Turm a1 und h1: lange Rochade bewegt den König nach rechts (b1→c1), den Turm a1→d1
  const s = fen960('4k3/8/8/8/8/8/8/RK5R w HA - 0 1');
  const acts = legalActions(s).filter((a) => a.t === 'move' && a.from === sq('b1') && s.board[a.to]?.c === 'w');
  assert.equal(acts.length, 2);
  const long = play(s, mv('b1a1'))!;
  assert.equal(long.board[sq('c1')]?.k, 'k');
  assert.equal(long.board[sq('d1')]?.k, 'r');
  assert.equal(long.board[sq('a1')], null);
  assert.deepEqual(long.castle.w, { k: false, q: false });
  assert.equal(long.history[0], 'O-O-O', 'Notation O-O-O');
  assert.equal(long.halfmove, 1, 'Rochade ist kein Schlag');
  const short = play(s, mv('b1h1'))!;
  assert.equal(short.board[sq('g1')]?.k, 'k');
  assert.equal(short.board[sq('f1')]?.k, 'r');
  assert.equal(short.history[0], 'O-O');
});

test('Rochade, bei der König oder Turm stehen bleibt, und Sperren', () => {
  // König g1, Turm h1: kurze Rochade lässt den König stehen, nur der Turm geht nach f1
  let s = fen960('4k3/8/8/8/8/8/8/4R1KR w HE - 0 1');
  let n = play(s, mv('g1h1'))!;
  assert.equal(n.board[sq('g1')]?.k, 'k');
  assert.equal(n.board[sq('f1')]?.k, 'r');
  assert.equal(n.board[sq('h1')], null);
  // Lange Rochade: Turm e1 → d1, König g1 → c1 (f1, d1 frei, e1 nur vom Turm besetzt)
  n = play(s, mv('g1e1'))!;
  assert.equal(n.board[sq('c1')]?.k, 'k');
  assert.equal(n.board[sq('d1')]?.k, 'r');
  // Durchgangsfeld d1 angegriffen: lange Rochade verboten, kurze erlaubt
  s = fen960('3rk3/8/8/8/8/8/8/4R1KR w HE - 0 1');
  assert.equal(play(s, mv('g1e1')), null);
  assert.ok(play(s, mv('g1h1')));
  // König steht auf dem Turmzielfeld? König c1, Turm a1: Rochade lässt den König auf c1, Turm a1 → d1 (b1 frei nötig)
  s = fen960('4k3/8/8/8/8/8/8/R1K4R w HA - 0 1');
  n = play(s, mv('c1a1'))!;
  assert.equal(n.board[sq('c1')]?.k, 'k');
  assert.equal(n.board[sq('d1')]?.k, 'r');
  s = fen960('4k3/8/8/8/8/8/8/RNK4R w HA - 0 1');
  assert.equal(play(s, mv('c1a1')), null, 'b1 besetzt');
  // Turm hinter dem König gefesselt: b1-Turm schützt vor Turm a1? König c1, Turm b1, gegn. Turm a1
  s = fen960('4k3/8/8/8/8/8/8/rRK4R w HB - 0 1');
  assert.equal(play(s, mv('c1b1')), null, 'nach Rochade stünde der König im Schach (a1 sieht c1/d1)');
  // Normaler Königsschritt auf g1 bleibt ein Zug, keine Rochade
  s = fen960('4k3/8/8/8/8/8/8/R4K1R w HA - 0 1');
  n = play(s, mv('f1g1'))!;
  assert.equal(n.board[sq('h1')]?.k, 'r');
  assert.deepEqual(n.castle.w, { k: false, q: false });
});

test('Turm zieht oder wird geschlagen: nur dieses Recht weg (Linien aus c960)', () => {
  const s = fen960('4k3/8/8/8/8/8/8/1R1K2R1 w GB - 0 1');
  const n = play(s, mv('g1g2'))!;
  assert.deepEqual(n.castle.w, { k: false, q: true });
});

test('Monarch: Gleiten des Königs kostet in 960 die Rochade', () => {
  const lo: Loadout = { ...NONE, champ: 'k' };
  let s = newGame(lo, lo, 0); // bbqnnrkr: König g1
  // Felder frei räumen, damit der Monarch gleiten kann
  s = createPosition({
    pieces: [{ sq: sq('g1'), c: 'w', k: 'k' }, { sq: sq('f1'), c: 'w', k: 'r' }, { sq: sq('h1'), c: 'w', k: 'r' }, { sq: sq('g8'), c: 'b', k: 'k' }],
    loadout: { w: lo }, castle: { w: { k: true, q: true }, b: { k: false, q: false } }, champReady: { w: 0, b: 0 },
  });
  s.c960 = { n: 0, king: 6, k: 7, q: 5 };
  const slide = legalActions(s).find((a) => a.t === 'champ');
  assert.ok(slide, 'Monarch kann gleiten');
  const n = play(s, slide!)!;
  assert.deepEqual(n.castle.w, { k: false, q: false });
});

test('Kundschafter-Tausch mit dem Turm kostet das Recht dieses Turms', () => {
  const lo: Loadout = { ...NONE, hero: 'n' };
  const s = fen960('4k3/8/8/8/8/8/5N2/R1K4R w HA - 0 1', { w: lo });
  const swap = legalActions(s).find((a) => a.t === 'hero' && a.target === sq('h1'));
  assert.ok(swap, 'Tausch Springer f2 ↔ Turm h1');
  const n = play(s, swap!)!;
  assert.deepEqual(n.castle.w, { k: false, q: true });
});

test('Evolution: Rammbock-Turm rochiert in 960, Ladung bleibt, keine neue', () => {
  const lo: Loadout = { ...NONE, evo: 'r' };
  const s = fen960('4k3/8/8/8/8/8/8/4R1KR w HE - 0 1', { w: lo });
  s.board[sq('h1')]!.charge = 2;
  const n = play(s, mv('g1h1'))!;
  assert.equal(n.board[sq('f1')]?.k, 'r');
  assert.equal(n.board[sq('f1')]?.charge, 2);
  assert.equal(n.board[sq('g1')]?.k, 'k');
  // bbqnnrkr: König g1, Turm h1, f1 vom anderen Turm besetzt → kurze Rochade nicht frei
  let t: State = newGame(lo, NONE, 0);
  for (const a of ['g2g3', 'g7g6'].map(mv)) t = play(t, a)!;
  assert.equal(play(t, mv('g1h1')), null);
});

test('Weitergabe: Replay-Link, PGN, Online-Sync, Zuschauer und Seed tragen die Stellung', () => {
  // Stellung 0: bbqnnrkr, Springer auf d/e, König g1
  let s = newGame(NONE, NONE, 0);
  const first = legalActions(s).find((a) => a.t === 'move' && a.from === sq('e1') && a.to === sq('f3'))!;
  s = play(s, first)!;
  const second = legalActions(s).find((a) => a.t === 'move' && a.from === sq('e8') && a.to === sq('f6'))!;
  s = play(s, second)!;
  const actions = [first, second];
  const rep = decodeReplay(encodeReplay({ w: NONE, b: NONE, actions, p960: 0 }))!;
  assert.equal(rep.states.at(-1)!.c960?.n, 0);
  assert.equal(decodeReplay(encodeReplay({ w: NONE, b: NONE, actions })), null, 'ohne 960 sind die Züge ungültig');
  const pgn = formatS27Pgn({ w: NONE, b: NONE, names: { w: 'A', b: 'B' }, finalState: s, actions });
  assert.ok(pgn.includes('[Variant "Chess960"]') && pgn.includes('[SetUp "1"]'));
  assert.ok(pgn.includes('[FEN "bbqnnrkr/pppppppp/8/8/8/8/PPPPPPPP/BBQNNRKR w HFhf - 0 1"]'), pgn);
  assert.equal(startFen(518).split(' ')[2], 'HAha');
  const start = { w: { name: 'A', loadout: NONE }, b: { name: 'B', loadout: NONE }, hostColor: 'w', p960: 0 };
  const sync = replaySync(start, actions)!;
  assert.equal(sync.p960, 0);
  assert.equal(sync.state.c960?.n, 0);
  assert.equal(replaySync({ ...start, p960: 518 }, actions), null, '518 = normale Partie, Züge passen nicht');
  const view = readWatchPayload(JSON.parse(JSON.stringify(makeWatchPayload({ s, actions, names: null, tc: 'none', format: 'free' }, null))))!;
  assert.equal(view.state.c960?.n, 0);
  assert.equal(replayStates(NONE, NONE, actions, 0)?.length, 3);
  const a = seed960('x'.repeat(32), 'y'.repeat(32));
  assert.equal(a, seed960('y'.repeat(32), 'x'.repeat(32)), 'Reihenfolge der Nonces egal');
  assert.ok(Number.isInteger(a) && a >= 0 && a < 960);
});

console.log(`\n${count} Tests ok`);
