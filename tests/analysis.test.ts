// Tests für SAN/PGN (src/lib/san.ts), Eröffnungsnamen (src/lib/openings.ts) und Partieanalyse (src/lib/review.ts).
// node --no-warnings tests/analysis.test.ts
import assert from 'node:assert/strict';
import { createPosition, newGame, play, type Action, type Kind, type Loadout, type State } from '../src/core/chess.ts';
import { displaySan, pgnMovetext, pgnToken, sanList } from '../src/lib/san.ts';
import { detectOpening } from '../src/lib/openings.ts';
import { classify, reviewGame, winChance } from '../src/lib/review.ts';
import { formatS27Pgn } from '../src/lib/replay.ts';
import { replayStates } from '../src/lib/ui.ts';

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
  assert.equal(states.length, actions.length + 1, 'alle Aktionen müssen erlaubt sein');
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
  const r = reviewGame(st, { msPerPly: 40, maxDepth: 3 });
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

console.log(`\n${count} Tests ok`);
