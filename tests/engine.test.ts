// Tests der Spiellogik: node --no-warnings tests/engine.test.ts
import assert from 'node:assert/strict';
import {
  CHAMP_FIRST_PLY, CHAMPS, EVOS, HEROES,
  cloneState, createPosition, newGame, parseAction, play, replayStates, sameAction, legalActions, evolved, inCheck, isShielded, isFrozen, covers,
  type State, type Loadout, type Action,
} from '../src/core/chess.ts';
import { heroCopy } from '../src/lib/i18n.ts';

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

let count = 0;
const test = (name: string, fn: () => void) => { fn(); count++; console.log('ok', name); };

test('Startstellung & Balance-Konstanten', () => {
  assert.equal(legalActions(newGame(NONE, NONE)).length, 20);
  assert.equal(CHAMP_FIRST_PLY, 16);
  assert.equal(EVOS.p!.need, 1);
  assert.equal(EVOS.n!.need, 4);
  assert.equal(EVOS.b!.need, 2);
  assert.equal(EVOS.r!.need, 3);
  assert.equal(CHAMPS.k.cooldown, 10);
  assert.equal(CHAMPS.q.cooldown, 14);
  assert.ok(heroCopy('n', 'de')!.text.includes('Turm, Läufer oder Springer'));
  assert.ok(heroCopy('b', 'de')!.text.includes('Versteinert'));
});

test('Die beiden Angriffsberechnungen (Züge und covers) stimmen auf Zufallsstellungen überein', () => {
  // Ohne eigenen König filtert legalActions nichts aus: die Züge zeigen direkt, was die Zugerzeugung angreift.
  let a = 1;
  const rnd = (n: number) => { a = (a * 48271) % 2147483647; return a % n; };
  const KINDS = ['p', 'n', 'b', 'r', 'q'] as const;
  const seen = new Set<string>();
  for (let round = 0; round < 3000; round++) {
    const turn = rnd(2) ? 'w' as const : 'b' as const;
    const other = turn === 'w' ? 'b' as const : 'w' as const;
    const free = Array.from({ length: 64 }, (_, i) => i);
    const pieces = Array.from({ length: 6 + rnd(18) }, (_, i) => {
      const at = free.splice(rnd(free.length), 1)[0];
      const c = rnd(2) ? turn : other;
      const k = KINDS[rnd(KINDS.length)];
      return { id: i + 1, sq: at, c, k, charge: rnd(2) ? 9 : 0 };
    });
    const evo = KINDS[rnd(4)];
    const timed = () => pieces.filter(() => rnd(8) === 0).map((p) => ({ id: p.id, until: 100 }));
    const s = createPosition({
      pieces, turn, ply: 20,
      loadout: { w: { evo, hero: null, champ: rnd(2) ? 'q' : null }, b: { evo, hero: null, champ: rnd(2) ? 'q' : null } },
      queenLimit: { w: rnd(4) ? 0 : 30, b: rnd(4) ? 0 : 30 },
      shield: timed(), frozen: timed(),
    });
    const moves = legalActions(s).filter((x) => x.t === 'move');
    for (let from = 0; from < 64; from++) {
      const p = s.board[from];
      if (!p || p.c !== turn) continue;
      const expected: number[] = [], actual = new Set<number>();
      for (let to = 0; to < 64; to++) {
        const q = s.board[to];
        // Bauern ziehen anders, als sie schlagen: bei ihnen zählen nur die Schläge
        if (covers(s, from, to) && q?.c !== turn && !(q && isShielded(s, q)) && (p.k !== 'p' || q)) expected.push(to);
      }
      for (const m of moves) {
        if (m.from !== from) continue;
        const straight = (m.to & 7) === (from & 7) || (m.to >> 3) === (from >> 3);
        if (p.k === 'p' && !s.board[m.to]) continue;
        // Farbwechsler: der Schritt geradeaus auf ein leeres Feld greift nicht an
        if (p.k === 'b' && evolved(s, p) && straight) continue;
        actual.add(m.to);
      }
      assert.deepEqual([...actual].sort((x, y) => x - y), expected, `Stellung ${round}: ${p.c} ${p.k} auf Feld ${from}`);
      if (expected.length) seen.add(p.k + (evolved(s, p) ? '+' : ''));
    }
  }
  assert.deepEqual([...seen].sort(), ['b', 'b+', 'n', 'n+', 'p', 'p+', 'q', 'r', 'r+'], 'jede Figurenart kam vor');
});

test('Schäfermatt', () => {
  const s = run(newGame(NONE, NONE), 'e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7');
  assert.deepEqual(s.result, { winner: 'w', reason: 'mate' });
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
  const s = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('b1'), c: 'w', k: 'q' },
    ],
  });
  const n = run(s, 'b1g6');
  assert.deepEqual(n.result, { winner: null, reason: 'stalemate' });
});

test('createPosition: saubere Defaults, Optionen und sofort spielbar', () => {
  const s = createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' },
      { sq: sq('e8'), c: 'b', k: 'k' },
      { sq: sq('d4'), c: 'w', k: 'n', charge: 4 },
      { sq: sq('g5'), c: 'b', k: 'p' },
    ],
    loadout: { w: { evo: 'n', hero: null, champ: 'k' } },
    ply: 16,
  });
  assert.equal(s.turn, 'w');
  assert.equal(s.ply, 16);
  assert.deepEqual(s.castle, { w: { k: false, q: false }, b: { k: false, q: false } });
  assert.equal(s.champReady.w, CHAMP_FIRST_PLY);
  assert.equal(s.loadout.b.evo, null);
  assert.ok(evolved(s, s.board[sq('d4')]!));
  assert.equal(s.board[sq('d4')]!.visited, undefined);
  assert.equal(Object.keys(s.posCounts).length, 1);

  const sb = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
    turn: 'b',
  });
  assert.equal(sb.turn, 'b');
  assert.equal(sb.ply, 1);
});

test('Kampfladung: kein Grundreihen-Shuffling, Petroff 3. Nxe5 nur 1/3, neues Feld/Schlagen/Schach max +1', () => {
  // Grundreihen-Shuffling auf eigener Hälfte gibt 0 Ladung!
  let sh = newGame({ ...NONE, evo: 'n' }, NONE);
  sh = run(sh, 'g1f3', 'a7a6', 'f3g1', 'a6a5', 'g1f3', 'h7h6', 'f3g1', 'h6h5');
  assert.equal(sh.board[sq('g1')]!.charge, 0, 'Pendeln in eigener Hälfte lädt nicht');
  assert.equal(sh.board[sq('g1')]!.visited, undefined, 'visited bleibt undefined ohne Feindhälfte');

  // Petroff: 1. e4 e5 2. Nf3 Nf6 3. Nxe5 -> e5 ist Feindhälfte UND Schlagzug, aber max +1 (NICHT 2 oder 3!)
  let pet = newGame({ ...NONE, evo: 'n' }, NONE);
  pet = run(pet, 'e2e4', 'e7e5', 'g1f3', 'g8f6', 'f3e5');
  const knight = pet.board[sq('e5')]!;
  assert.equal(knight.charge, 1, 'Petroff 3. Nxe5 gibt genau 1/3 Ladung');
  assert.deepEqual(knight.visited, [sq('e5')]);
  assert.equal(evolved(pet, knight), false, 'Springer nach 3. Nxe5 noch NICHT entwickelt');
  assert.equal(pet.board[sq('e4')]!.visited, undefined, 'Nicht-Evo-Bauer bekommt kein visited');

  // Rückkehr auf bereits besuchtes Feld in Feindhälfte ohne Schlag/Schach -> +0
  pet = run(pet, 'd7d6', 'e5f3', 'a7a6', 'f3e5', 'a6a5');
  assert.equal(pet.board[sq('e5')]!.charge, 1, 'erneuter Besuch von e5 ohne Schlag/Schach gibt 0');

  // Neues Feld in Feindhälfte (c6) -> +1 (charge=2), Schach in eigener Hälfte -> +1 (charge=3 -> entwickelt!)
  let chk = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('e5'), c: 'b', k: 'k' },
      { sq: sq('f2'), c: 'w', k: 'n', charge: 1, visited: [sq('c6')] },
    ],
    loadout: { w: { ...NONE, evo: 'n' } },
  });
  // f2 -> d3 ist eigene Hälfte (rank 2), kein Schlag, aber Schach auf e5 -> +1!
  chk = run(chk, 'f2d3');
  assert.equal(chk.board[sq('d3')]!.charge, 2, 'Schach in eigener Hälfte gibt +1 Ladung');
  assert.deepEqual(chk.board[sq('d3')]!.visited, [sq('c6')], 'eigene Hälfte verändert visited nicht');

  // Schwarze Feindhälfte (rank <= 3): symmetrische Prüfung
  let blk = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('e5'), c: 'b', k: 'n', charge: 0 },
    ],
    loadout: { b: { ...NONE, evo: 'n' } },
    turn: 'b',
    ply: 1,
  });
  blk = run(blk, 'e5d3'); // d3 = rank 2 <= 3 (Feindhälfte für Schwarz)
  assert.equal(blk.board[sq('d3')]!.charge, 1);
  assert.deepEqual(blk.board[sq('d3')]!.visited, [sq('d3')]);
  blk = run(blk, 'a1b1', 'd3e5', 'b1a1', 'e5d3'); // Rückkehr auf d3 -> 0
  assert.equal(blk.board[sq('d3')]!.charge, 1);
});

test('Evo-Bauer (Veteran): 1x Seitwärtsschritt setzt Ladung zurück, verboten auf 7. Reihe, Fesselung & ep', () => {
  // Aufladung über 2 neue Felder in Feindhälfte (e5, e6) -> Veteran entwickelt
  let s = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('e4'), c: 'w', k: 'p', charge: 0 },
    ],
    loadout: { w: { ...NONE, evo: 'p' } },
  });
  illegal(s, { t: 'move', from: sq('e4'), to: sq('f4') });
  s = run(s, 'e4e5', 'h8g8', 'e5e6', 'g8h8');
  assert.equal(s.board[sq('e6')]!.charge, 2);
  assert.ok(evolved(s, s.board[sq('e6')]!));
  // Seitwärtsschritt e6-f6 erlaubt, setzt Ladung auf 0 und leert visited!
  s = run(s, 'e6f6');
  assert.equal(s.board[sq('f6')]!.charge, 0, 'Veteran-Seitwärtsschritt verbraucht Ladung');
  assert.equal(s.board[sq('f6')]!.visited, undefined, 'Veteran-Seitwärtsschritt leert visited');
  assert.equal(evolved(s, s.board[sq('f6')]!), false);
  // Kein sofortiger zweiter Seitwärtsschritt
  s = run(s, 'h8g8');
  illegal(s, { t: 'move', from: sq('f6'), to: sq('e6') });

  // Verboten auf der 7. Reihe (Weiß Reihe 7, Schwarz Reihe 2)
  const w7 = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('e7'), c: 'w', k: 'p', charge: 2 },
    ],
    loadout: { w: { ...NONE, evo: 'p' } },
  });
  illegal(w7, { t: 'move', from: sq('e7'), to: sq('d7') });
  illegal(w7, { t: 'move', from: sq('e7'), to: sq('f7') });

  const b2 = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('e2'), c: 'b', k: 'p', charge: 2 },
    ],
    loadout: { b: { ...NONE, evo: 'p' } },
    turn: 'b',
    ply: 1,
  });
  illegal(b2, { t: 'move', from: sq('e2'), to: sq('d2') });
  illegal(b2, { t: 'move', from: sq('e2'), to: sq('f2') });

  // Kein Seitwärtsschlag auf besetztes Feld
  const occ = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('e4'), c: 'w', k: 'p', charge: 2 },
      { sq: sq('f4'), c: 'b', k: 'p' },
    ],
    loadout: { w: { ...NONE, evo: 'p' } },
  });
  illegal(occ, { t: 'move', from: sq('e4'), to: sq('f4') });

  // Fesselung: Seitwärtszug darf eigenen König nicht ins Schach stellen
  const pin = createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' },
      { sq: sq('e4'), c: 'w', k: 'p', charge: 2 },
      { sq: sq('e8'), c: 'b', k: 'r' },
      { sq: sq('a8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, evo: 'p' } },
  });
  illegal(pin, { t: 'move', from: sq('e4'), to: sq('f4') });

  // Seitwärtszug auf s.ep darf KEIN en passant auslösen und kein 'x' schreiben
  let epCase = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('e2'), c: 'w', k: 'p' },
      { sq: sq('d3'), c: 'b', k: 'p', charge: 2 },
    ],
    loadout: { b: { ...NONE, evo: 'p' } },
  });
  epCase = run(epCase, 'e2e4');
  assert.equal(epCase.ep, sq('e3'));
  epCase = run(epCase, 'd3e3');
  assert.equal(epCase.board[sq('e4')]?.k, 'p', 'weißer Bauer auf e4 bleibt stehen');
  assert.equal(epCase.history.at(-1), 'd3-e3', 'kein Schlagzeichen bei Seitwärtszug auf ep-Feld');
  assert.equal(epCase.board[sq('e3')]!.charge, 0, 'Ladung nach Seitwärtsschritt zurückgesetzt');
});

test('Evo-Springer (Wilder Sprung): 3+1 Kamelsprung, Schach, Schlagen und Schild-Sperre', () => {
  let t = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('e8'), c: 'b', k: 'k' },
      { sq: sq('d5'), c: 'w', k: 'n', charge: 4 },
      { sq: sq('g6'), c: 'b', k: 'p' },
    ],
    loadout: { w: { ...NONE, evo: 'n' }, b: { ...NONE, hero: 'p' } },
  });
  assert.ok(inCheck(t, 'b'), 'Evo-Springer d5 gibt Schach auf e8 (+1, +3)');

  let cap = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('d5'), c: 'w', k: 'n', charge: 4 },
      { sq: sq('g6'), c: 'b', k: 'p', id: 4 },
    ],
    loadout: { w: { ...NONE, evo: 'n' } },
    shield: [{ id: 4, until: 10 }],
  });
  illegal(cap, { t: 'move', from: sq('d5'), to: sq('g6') }); // geschützter Bauer
  cap.shield = [];
  cap = run(cap, 'd5g6'); // (+3, +1)
  assert.equal(cap.board[sq('g6')]?.c, 'w');
});

test('Evo-Läufer (Farbwechsler): 1 Feld gerade NUR auf leeres Feld, kein Schlagen, kein orthogonales Schach', () => {
  let s = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('e5'), c: 'b', k: 'k' },
      { sq: sq('e4'), c: 'w', k: 'b', charge: 3 },
      { sq: sq('d4'), c: 'b', k: 'n' },
      { sq: sq('e3'), c: 'w', k: 'p' },
    ],
    loadout: { w: { ...NONE, evo: 'b' } },
  });
  assert.equal(inCheck(s, 'b'), false, 'Farbwechsler gibt KEIN orthogonales Schach (e4 -> e5)');
  // covers: gerade Nachbarn sind nie gedeckt, die Diagonale schon
  assert.equal(covers(s, sq('e4'), sq('d4')), false);
  assert.equal(covers(s, sq('e4'), sq('e3')), false);
  assert.equal(covers(s, sq('e4'), sq('f5')), true);
  illegal(s, { t: 'move', from: sq('e4'), to: sq('d4') }); // kein orthogonales Schlagen!
  illegal(s, { t: 'move', from: sq('e4'), to: sq('e3') }); // nicht auf eigene Figur
  // Leeres orthogonales Feld f4 ist legal und wechselt die Feldfarbe!
  s = run(s, 'e4f4');
  assert.equal(s.board[sq('f4')]?.k, 'b');
});

test('Evo-Turm (Rammbock): Schwelle 2, Sprung über genau 1 eigene Figur, nicht über Gegner, gibt Schach', () => {
  let s = createPosition({
    pieces: [
      { sq: sq('h1'), c: 'w', k: 'k' },
      { sq: sq('e8'), c: 'b', k: 'k' },
      { sq: sq('e1'), c: 'w', k: 'r', charge: 3 },
      { sq: sq('e3'), c: 'w', k: 'p' },
      { sq: sq('c1'), c: 'b', k: 'p' },
    ],
    loadout: { w: { ...NONE, evo: 'r' } },
  });
  assert.ok(evolved(s, s.board[sq('e1')]!), 'Rammbock bei Ladung 2 entwickelt');
  assert.ok(inCheck(s, 'b'), 'Rammbock gibt Schach durch 1 eigene Figur');
  illegal(s, { t: 'move', from: sq('e1'), to: sq('a1') }); // kann nicht über gegnerischen Bauern c1 springen

  // Über 1 eigene Figur legal, über 2 eigene verboten
  const s2 = createPosition({
    pieces: [
      { sq: sq('h1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('a1'), c: 'w', k: 'r', charge: 3 },
      { sq: sq('a2'), c: 'w', k: 'p' },
      { sq: sq('a4'), c: 'w', k: 'n' },
    ],
    loadout: { w: { ...NONE, evo: 'r' } },
  });
  const after = run(s2, 'a1a3');
  assert.equal(after.board[sq('a3')]?.k, 'r');
  illegal(s2, { t: 'move', from: sq('a1'), to: sq('a5') }); // über zwei eigene Figuren verboten
});

test('Schildträger: schützt links/rechts (nie König), verboten im Schach', () => {
  let s = run(newGame({ ...NONE, hero: 'p' }, NONE), 'e2e4', 'd7d5');
  s = run(s, { t: 'hero', from: sq('e4') });
  illegal(s, { t: 'move', from: sq('d5'), to: sq('e4') });
  s = run(s, 'a7a6');
  illegal(s, { t: 'hero', from: sq('d2') }); // nur einmal pro Partie
  s = run(s, 'a2a3');
  illegal(s, { t: 'move', from: sq('d5'), to: sq('e4') }); // 2. gegnerischer Zug: noch geschützt
  s = run(s, 'a6a5', 'a3a4', 'd5e4'); // Schutz ist abgelaufen

  let k = createPosition({
    pieces: [
      { sq: sq('e2'), c: 'w', k: 'k' },
      { sq: sq('d2'), c: 'w', k: 'p' },
      { sq: sq('c2'), c: 'w', k: 'n' },
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, hero: 'p' } },
  });
  k = run(k, { t: 'hero', from: sq('d2') });
  assert.equal(isShielded(k, k.board[sq('d2')]!), true);
  assert.equal(isShielded(k, k.board[sq('c2')]!), true);
  assert.equal(isShielded(k, k.board[sq('e2')]!), false, 'König erhält keinen Schild');
  // Er selbst 2 gegnerische Züge, Nachbarn nur 1
  k = run(k, 'h8g8'); // ply 1 -> 2
  assert.equal(isShielded(k, k.board[sq('d2')]!), true, 'Schildträger nach 1 Gegnerzug noch geschützt');
  assert.equal(isShielded(k, k.board[sq('c2')]!), false, 'Nachbar nach 1 Gegnerzug nicht mehr geschützt');
  k = run(k, 'e2e1', 'g8h8'); // ply 2 -> 4
  assert.equal(isShielded(k, k.board[sq('d2')]!), false, 'Schildträger nach 2 Gegnerzügen ungeschützt');

  // Im Schach verboten
  const ch = createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' },
      { sq: sq('a2'), c: 'w', k: 'p' },
      { sq: sq('e8'), c: 'b', k: 'r' },
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, hero: 'p' } },
  });
  illegal(ch, { t: 'hero', from: sq('a2') });
});

test('Kundschafter: nur Turm/Läufer/Springer (keine Dame/Bauer/König), kein Schach, verboten im Schach', () => {
  const s = createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' },
      { sq: sq('a8'), c: 'b', k: 'k' },
      { sq: sq('d4'), c: 'w', k: 'n' },
      { sq: sq('c2'), c: 'w', k: 'q' }, // Dame -> verboten!
      { sq: sq('e2'), c: 'w', k: 'p' }, // Bauer -> verboten!
      { sq: sq('f3'), c: 'w', k: 'r' }, // Turm -> erlaubt
      { sq: sq('b5'), c: 'w', k: 'b' }, // Läufer -> erlaubt
      { sq: sq('f5'), c: 'w', k: 'n' }, // Springer -> erlaubt
    ],
    loadout: { w: { ...NONE, hero: 'n' } },
  });
  illegal(s, { t: 'hero', from: sq('d4'), target: sq('c2') }); // keine Dame
  illegal(s, { t: 'hero', from: sq('d4'), target: sq('e2') }); // kein Bauer
  assert.ok(play(s, { t: 'hero', from: sq('d4'), target: sq('f3') }), 'Tausch mit Turm legal');
  assert.ok(play(s, { t: 'hero', from: sq('d4'), target: sq('b5') }), 'Tausch mit Läufer legal');
  assert.ok(play(s, { t: 'hero', from: sq('d4'), target: sq('f5') }), 'Tausch mit Springer legal');

  // Darf kein Schach geben (weder direkt noch Abzugsschach)!
  const noCheck = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('e8'), c: 'b', k: 'k' },
      { sq: sq('e4'), c: 'w', k: 'n' },
      { sq: sq('c5'), c: 'w', k: 'r' }, // Tausch setzt Turm auf e4 -> Schach auf e8!
    ],
    loadout: { w: { ...NONE, hero: 'n' } },
  });
  illegal(noCheck, { t: 'hero', from: sq('e4'), target: sq('c5') });

  // Verboten im Schach, SELBST wenn Tausch das Schach theoretisch blocken würde!
  const inCh = createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('e8'), c: 'b', k: 'r' },
      { sq: sq('c4'), c: 'w', k: 'n' },
      { sq: sq('d2'), c: 'w', k: 'r' },
    ],
    loadout: { w: { ...NONE, hero: 'n' } },
  });
  assert.ok(inCheck(inCh, 'w'));
  illegal(inCh, { t: 'hero', from: sq('c4'), target: sq('d2') });

  // Rochaderecht verfällt bei Eckturm-Tausch & Frost wandert mit Partner
  let r = createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k', id: 1 },
      { sq: sq('h1'), c: 'w', k: 'r', id: 2 },
      { sq: sq('f2'), c: 'w', k: 'n', id: 3 },
      { sq: sq('h8'), c: 'b', k: 'k', id: 4 },
    ],
    loadout: { w: { ...NONE, hero: 'n' } },
    castle: { w: { k: true, q: false }, b: { k: false, q: false } },
    frozen: [{ id: 2, until: 5 }],
  });
  r = run(r, { t: 'hero', from: sq('f2'), target: sq('h1') });
  assert.equal(r.castle.w.k, false);
  assert.equal(r.board[sq('f2')]?.k, 'r');
  assert.equal(isFrozen(r, r.board[sq('f2')]!), true);
});

test('Seher (Versteinerung / Stasis): ply+6 eingefroren UND unschlagbar (3 Gegnerzüge), verboten im Schach', () => {
  let s = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('c1'), c: 'w', k: 'b' },
      { sq: sq('f4'), c: 'b', k: 'r' },
      { sq: sq('f1'), c: 'w', k: 'r' },
    ],
    loadout: { w: { ...NONE, hero: 'b' } },
  });
  // Weiß versteinert f4 bei ply 0 -> frozen & shield until = 6
  s = run(s, { t: 'hero', from: sq('c1'), target: sq('f4') }); // ply 0 -> 1
  const target = s.board[sq('f4')]!;
  assert.equal(isFrozen(s, target), true);
  assert.equal(isShielded(s, target), true);
  // Gegnerzug 1 (ply 1): f4 kann nicht ziehen
  illegal(s, { t: 'move', from: sq('f4'), to: sq('f5') });
  s = run(s, 'h8g8'); // ply 1 -> 2
  // Weiß Zug (ply 2): f4 ist unschlagbar!
  illegal(s, { t: 'move', from: sq('f1'), to: sq('f4') });
  illegal(s, { t: 'move', from: sq('c1'), to: sq('f4') });
  s = run(s, 'a1b1'); // ply 2 -> 3
  // Gegnerzug 2 (ply 3): f4 ist IMMER NOCH eingefroren!
  assert.equal(isFrozen(s, s.board[sq('f4')]!), true);
  illegal(s, { t: 'move', from: sq('f4'), to: sq('f5') });
  s = run(s, 'g8h8'); // ply 3 -> 4
  // Weiß Zug (ply 4): f4 ist weiterhin unschlagbar
  illegal(s, { t: 'move', from: sq('f1'), to: sq('f4') });
  s = run(s, 'b1a1'); // ply 4 -> 5
  // Gegnerzug 3 (ply 5): f4 ist immer noch eingefroren
  assert.equal(isFrozen(s, s.board[sq('f4')]!), true);
  illegal(s, { t: 'move', from: sq('f4'), to: sq('f5') });
  s = run(s, 'h8g8'); // ply 5 -> 6
  // Ab ply 6: Stasis vorbei (weder eingefroren noch geschützt) -> jetzt schlagbar!
  assert.equal(isFrozen(s, s.board[sq('f4')]!), false);
  assert.equal(isShielded(s, s.board[sq('f4')]!), false);
  s = run(s, 'f1f4');
  assert.equal(s.board[sq('f4')]?.c, 'w');

  // Eingefrorener Turm darf nicht rochieren
  let c = createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' },
      { sq: sq('h1'), c: 'w', k: 'r' },
      { sq: sq('a8'), c: 'b', k: 'b' },
      { sq: sq('e8'), c: 'b', k: 'k' },
    ],
    loadout: { b: { ...NONE, hero: 'b' } },
    castle: { w: { k: true, q: false }, b: { k: false, q: false } },
    turn: 'b',
    ply: 1,
  });
  c = run(c, { t: 'hero', from: sq('a8'), target: sq('h1') });
  illegal(c, { t: 'move', from: sq('e1'), to: sq('g1') });

  // Im Schach verboten
  const ch = createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' },
      { sq: sq('e8'), c: 'b', k: 'r' },
      { sq: sq('a4'), c: 'w', k: 'b' },
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, hero: 'b' } },
  });
  illegal(ch, { t: 'hero', from: sq('a4'), target: sq('e8') });
});

test('Bollwerk: exakte Ply-Dauer für Weiß und Schwarz, keine Rochade im Frost, verboten im Schach', () => {
  let s = createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' },
      { sq: sq('e8'), c: 'b', k: 'k' },
      { sq: sq('d4'), c: 'w', k: 'r' },
      { sq: sq('d8'), c: 'b', k: 'r' },
    ],
    loadout: { w: { ...NONE, hero: 'r' } },
  });
  s = run(s, { t: 'hero', from: sq('d4') }); // ply 0 -> 1
  illegal(s, { t: 'move', from: sq('d8'), to: sq('d4') });
  s = run(s, 'e8f8'); // ply 1 -> 2
  assert.equal(isFrozen(s, s.board[sq('d4')]!), false, 'Bollwerk friert nicht mehr ein');
  s = run(s, 'e1f1'); // ply 2 -> 3
  assert.equal(isFrozen(s, s.board[sq('d4')]!), false);
  illegal(s, { t: 'move', from: sq('d8'), to: sq('d4') });
  s = run(s, 'f8e8'); // ply 3 -> 4
  assert.equal(isShielded(s, s.board[sq('d4')]!), false);
  s = run(s, 'f1e1', 'd8d4');

  // Schwarz (ungerade Parität)
  let b = createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' },
      { sq: sq('e8'), c: 'b', k: 'k' },
      { sq: sq('d5'), c: 'b', k: 'r' },
      { sq: sq('d1'), c: 'w', k: 'r' },
    ],
    loadout: { b: { ...NONE, hero: 'r' } },
    turn: 'b',
    ply: 1,
  });
  b = run(b, { t: 'hero', from: sq('d5') });
  illegal(b, { t: 'move', from: sq('d1'), to: sq('d5') });
  b = run(b, 'e1f1');
  assert.equal(isFrozen(b, b.board[sq('d5')]!), false);
  b = run(b, 'e8f8');
  illegal(b, { t: 'move', from: sq('d1'), to: sq('d5') });
  b = run(b, 'f1e1', 'f8e8', 'd1d5');
});

test('Monarch: freies 2-Feld-Gleiten (blockiert durch eigene & gegnerische Figuren), Rettung aus Schach, CD 10, Ply 16', () => {
  const start = newGame({ ...NONE, champ: 'k' }, { ...NONE, champ: 'k' });
  assert.deepEqual(start.castle.w, { k: true, q: true }); // Rochade erlaubt, erst Gleiten vom Königsfeld kostet sie
  assert.deepEqual(start.castle.b, { k: true, q: true });
  assert.equal(start.champReady.w, 16);

  // Vor ply 16 gesperrt
  const early = createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, champ: 'k' } },
    ply: 14,
  });
  illegal(early, { t: 'champ', from: sq('e1'), to: sq('e3') });

  // Blockiert durch eigene (e2) und gegnerische (f2) Figur; keine Springer-Sprünge (f3)!
  const blk = createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' },
      { sq: sq('e2'), c: 'w', k: 'p' }, // blockiert e3
      { sq: sq('f2'), c: 'b', k: 'p' }, // blockiert g3
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, champ: 'k' } },
    ply: 16,
  });
  illegal(blk, { t: 'champ', from: sq('e1'), to: sq('e3') }); // blockiert durch eigene Figur
  illegal(blk, { t: 'champ', from: sq('e1'), to: sq('g3') }); // blockiert durch gegnerische Figur
  illegal(blk, { t: 'champ', from: sq('e1'), to: sq('f3') }); // keine Linie/Diagonale!
  // Offene 2-Feld-Diagonale e1 -> c3 und offene Reihe e1 -> c1 sind legal!
  assert.ok(play(blk, { t: 'champ', from: sq('e1'), to: sq('c3') }));
  assert.ok(play(blk, { t: 'champ', from: sq('e1'), to: sq('c1') }));

  // Flucht aus Schach auf freier 2-Feld-Bahn + Abklingzeit 10 (ply + 20)
  let esc = createPosition({
    pieces: [
      { sq: sq('g1'), c: 'w', k: 'k' },
      { sq: sq('f2'), c: 'w', k: 'p' }, // blockiert e3
      { sq: sq('h2'), c: 'w', k: 'p' }, // blockiert h2
      // g2 ist FREI -> g1 -> g3 ist eine freie 2-Feld-Bahn aus dem Grundreihenschach!
      { sq: sq('a8'), c: 'b', k: 'r' },
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, champ: 'k' }, b: { ...NONE, champ: 'k' } },
    turn: 'b',
    ply: 15,
  });
  esc = run(esc, 'a8a1'); // ply 15 -> 16: Monarch bereit!
  assert.equal(esc.result, null, 'kein Schachmatt, Monarch gleitet über freies g2 nach g3');
  illegal(esc, { t: 'champ', from: sq('g1'), to: sq('e1') }); // angegriffen
  illegal(esc, { t: 'champ', from: sq('g1'), to: sq('e3') }); // f2 blockiert Diagonale
  esc = run(esc, { t: 'champ', from: sq('g1'), to: sq('g3') }); // ply 16 -> 17, champReady.w = 36
  assert.equal(esc.champReady.w, 16 + 2 * CHAMPS.k.cooldown, 'Monarch CD');
  esc = run(esc, { t: 'champ', from: sq('h8'), to: sq('f6') }); // ply 17 -> 18, champReady.b = 37
  assert.equal(esc.champReady.b, 37);
  illegal(esc, { t: 'champ', from: sq('g3'), to: sq('e3') }); // abklingend
});

test('Goldene Regel: Keine Fähigkeit darf direkt mattsetzen (z. B. Monarch-Abzugsmatt)', () => {
  // Weißer Monarch auf e5 verdeckt Turm e1 gegen Schwarzen König auf e8 (Fluchtfelder d8/f8/d7/e7/f7 kontrolliert)
  const matePos = createPosition({
    pieces: [
      { sq: sq('e5'), c: 'w', k: 'k' },
      { sq: sq('e1'), c: 'w', k: 'r' },
      { sq: sq('d1'), c: 'w', k: 'r' },
      { sq: sq('f1'), c: 'w', k: 'r' },
      { sq: sq('e8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, champ: 'k' } },
    ply: 16,
  });
  // Normales Wegziehen Ke5-c5 ist kein legaler Zug, Ke5-d5/f5 geht nicht (Wait: Ke5-d5 blockt d1, normaler Zug Ke5-d5? Nein, prüfen wir Monarch-Gleiten e5->c5 vs normalen Zug!)
  // Wenn Weiß e5->c5 per Monarch gleitet, deckt Turm e1 Schach auf e8 auf; d1 & f1 decken d8/d7/f8/f7, e1 deckt e7 -> MATT!
  illegal(matePos, { t: 'champ', from: sq('e5'), to: sq('c5') });
  illegal(matePos, { t: 'champ', from: sq('e5'), to: sq('g5') });

  // Sobald Schwarz ein Fluchtfeld hat (f1-Turm fehlt -> f8/f7 frei), ist Monarch-Abzugsschach erlaubt!
  const checkOnlyPos = createPosition({
    pieces: [
      { sq: sq('e5'), c: 'w', k: 'k' },
      { sq: sq('e1'), c: 'w', k: 'r' },
      { sq: sq('d1'), c: 'w', k: 'r' },
      { sq: sq('e8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, champ: 'k' } },
    ply: 16,
  });
  const after = run(checkOnlyPos, { t: 'champ', from: sq('e5'), to: sq('c5') });
  assert.ok(inCheck(after, 'b'));
  assert.equal(after.result, null);
});

test('En passant schlägt keinen geschützten Bauern', () => {
  const doubleStep = (shielded: boolean) => {
    const s = createPosition({
      pieces: [
        { sq: sq('a1'), c: 'w', k: 'k' }, { sq: sq('e5'), c: 'w', k: 'p' },
        { sq: sq('h8'), c: 'b', k: 'k' }, { sq: sq('d7'), c: 'b', k: 'p' },
      ],
      turn: 'b',
    });
    if (shielded) s.shield = [{ id: s.board[sq('d7')]!.id, until: 10 }];
    return run(s, 'd7d5');
  };
  const takeEp: Action = { t: 'move', from: sq('e5'), to: sq('d6') };
  assert.ok(play(doubleStep(false), takeEp), 'ohne Schild erlaubt');
  illegal(doubleStep(true), takeEp);
});

test('Goldene Regel: Kein Matt, wenn der Gegner per Monarch entkommt', () => {
  // Stellung wie im Monarch-Abzugsmatt oben, nur hat Schwarz selbst den Monarchen: e8 gleitet über d8 nach c8.
  const s = createPosition({
    pieces: [
      { sq: sq('e5'), c: 'w', k: 'k' }, { sq: sq('e1'), c: 'w', k: 'r' }, { sq: sq('d1'), c: 'w', k: 'r' },
      { sq: sq('f1'), c: 'w', k: 'r' }, { sq: sq('e8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, champ: 'k' }, b: { ...NONE, champ: 'k' } },
    ply: 16,
  });
  const after = run(s, { t: 'champ', from: sq('e5'), to: sq('c5') });
  assert.ok(inCheck(after, 'b'));
  assert.equal(after.result, null);
  run(after, { t: 'champ', from: sq('e8'), to: sq('c8') });
});

test('Kaiserin: Ply 16, Abklingzeit, kein Schach, verboten im Schach, exakte 2 Königszüge für Weiß und Schwarz', () => {
  // Vor ply 16 gesperrt
  const early = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('d4'), c: 'w', k: 'q' },
    ],
    loadout: { w: { ...NONE, champ: 'q' } },
    ply: 14,
  });
  illegal(early, { t: 'champ', from: sq('d4'), to: sq('e6') });

  // Im Schach verboten (auch wenn der Sprung das Schach blocken oder den Angreifer schlagen könnte!)
  const inCh = createPosition({
    pieces: [
      { sq: sq('e1'), c: 'w', k: 'k' },
      { sq: sq('d3'), c: 'w', k: 'q' },
      { sq: sq('e8'), c: 'b', k: 'r' },
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { ...NONE, champ: 'q' } },
    ply: 16,
  });
  assert.ok(inCheck(inCh, 'w'));
  illegal(inCh, { t: 'champ', from: sq('d3'), to: sq('e5') });

  // Darf kein Schach geben (weder direkt als Königsschritt-Nachbar noch als Abzugsschach!)
  const noCheck = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('e8'), c: 'b', k: 'k' },
      { sq: sq('d5'), c: 'w', k: 'q' }, // Sprung d5->e7 würde e8 (Königsschritt!) Schach geben -> verboten!
      { sq: sq('e1'), c: 'w', k: 'r' },
    ],
    loadout: { w: { ...NONE, champ: 'q' } },
    ply: 16,
  });
  // e7 gibt Schach -> verboten
  const directCheck = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('e8'), c: 'b', k: 'k' },
      { sq: sq('d5'), c: 'w', k: 'q' },
    ],
    loadout: { w: { ...NONE, champ: 'q' } },
    ply: 16,
  });
  illegal(directCheck, { t: 'champ', from: sq('d5'), to: sq('e7') });
  illegal(directCheck, { t: 'champ', from: sq('d5'), to: sq('f7') });
  // Sprung d5 -> b6 gibt KEIN Schach -> erlaubt!
  assert.ok(play(directCheck, { t: 'champ', from: sq('d5'), to: sq('b6') }));
  // Abzugsschach via Turm e1 (Dame auf e4 springt weg nach c5) -> verboten!
  const discCheck = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('e8'), c: 'b', k: 'k' },
      { sq: sq('e4'), c: 'w', k: 'q' },
      { sq: sq('e1'), c: 'w', k: 'r' },
    ],
    loadout: { w: { ...NONE, champ: 'q' } },
    ply: 16,
  });
  illegal(discCheck, { t: 'champ', from: sq('e4'), to: sq('c5') });
  void noCheck;

  // Exakte 2 Königszüge + Abklingzeit (16 + 2 * 14 = 44) + kein Königsschlag-Bug für Weiß
  let s = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('f8'), c: 'b', k: 'k' },
      { sq: sq('e2'), c: 'w', k: 'q' },
      { sq: sq('a7'), c: 'b', k: 'p' },
    ],
    loadout: { w: { ...NONE, champ: 'q' } },
    ply: 16,
  });
  s = run(s, { t: 'champ', from: sq('e2'), to: sq('d4') }); // ply 16 -> 17, queenLimit.w = 21, champReady.w = 44
  assert.equal(s.queenLimit.w, 21);
  assert.equal(s.champReady.w, 16 + 2 * CHAMPS.q.cooldown, 'Kaiserin CD');
  s = run(s, 'f8e8'); // ply 17 -> 18
  illegal(s, { t: 'move', from: sq('d4'), to: sq('d7') }); // 1. eingeschränkter Zug
  s = run(s, 'd4d5'); // ply 18 -> 19
  s = run(s, 'e8d8'); // ply 19 -> 20
  assert.equal(inCheck(s, 'b'), false);
  illegal(s, { t: 'move', from: sq('d5'), to: sq('d7') }); // 2. eingeschränkter Zug
  illegal(s, { t: 'move', from: sq('d5'), to: sq('d8') });
  s = run(s, 'a1b1'); // ply 20 -> 21: ab ply 21 voller Angriff
  assert.ok(inCheck(s, 'b'));
  illegal(s, { t: 'move', from: sq('a7'), to: sq('a6') });
  s = run(s, 'd8e8'); // ply 21 -> 22
  s = run(s, 'd5h5'); // 3. Zug: wieder volle Dame!
  assert.equal(s.board[sq('h5')]?.k, 'q');

  // Schwarz (ungerade Parität): ply 17 -> queenLimit.b = 22, champReady.b = 45
  let b = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('e7'), c: 'b', k: 'q' },
    ],
    loadout: { b: { ...NONE, champ: 'q' } },
    turn: 'b',
    ply: 17,
  });
  b = run(b, { t: 'champ', from: sq('e7'), to: sq('d5') }); // ply 17 -> 18
  assert.equal(b.queenLimit.b, 22);
  assert.equal(b.champReady.b, 17 + 2 * CHAMPS.q.cooldown);
  b = run(b, 'a1b1'); // 18 -> 19
  illegal(b, { t: 'move', from: sq('d5'), to: sq('d2') });
  b = run(b, 'd5d4', 'b1a1'); // 19 -> 21
  illegal(b, { t: 'move', from: sq('d4'), to: sq('d1') });
  b = run(b, 'd4c4', 'a1b1', 'c4c1'); // 3. Zug: wieder volle Dame
  assert.equal(b.board[sq('c1')]?.k, 'q');
});

test('Kaiserin: nach dem Sprung erst 14 eigene Züge später wieder bereit', () => {
  let s = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h5'), c: 'b', k: 'k' },
      { sq: sq('e2'), c: 'w', k: 'q' },
    ],
    loadout: { w: { ...NONE, champ: 'q' } },
    ply: 16,
  });
  s = run(s, { t: 'champ', from: sq('e2'), to: sq('c3') }); // Halbzug 16
  // Der weiße König läuft ohne Wiederholung, Schwarz pendelt h5/h6; Weiß zieht in den Halbzügen 18 bis 42.
  const white = ['a1b1', 'b1c1', 'c1d1', 'd1e1', 'e1f1', 'f1g1', 'g1h1', 'h1h2', 'h2g2', 'g2f2', 'f2e2', 'e2d2', 'd2d3'];
  const black = (i: number) => (i % 2 === 0 ? 'h5h6' : 'h6h5');
  for (let i = 0; i < 12; i++) s = run(s, black(i), white[i]);
  s = run(s, black(12));
  assert.equal(s.ply, 42);
  const jump: Action = { t: 'champ', from: sq('c3'), to: sq('a4') };
  illegal(s, jump); // 13. eigener Zug nach dem Sprung: noch nicht bereit
  s = run(s, white[12], black(13));
  assert.equal(s.ply, 44);
  assert.ok(play(s, jump), '14. eigener Zug nach dem Sprung: wieder bereit');
});

test('Umwandlung: frische Ladung 0 und eigene Evolution per Kampfladung erreichbar', () => {
  let s = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('e7'), c: 'w', k: 'p' },
    ],
    loadout: { w: { evo: 'n', hero: null, champ: null } },
  });
  s = run(s, 'e7e8n');
  assert.equal(s.board[sq('e8')]?.k, 'n');
  assert.equal(s.board[sq('e8')]?.charge, 0);
  // 4 neue Felder in der gegnerischen Hälfte: c7, d5, f6, d7
  s = run(s, 'h8g8', 'e8c7', 'g8h8', 'c7d5', 'h8g8', 'd5f6', 'g8h8', 'f6d7', 'h8h7');
  assert.ok(evolved(s, s.board[sq('d7')]!), 'umgewandelter Springer evolviert nach 4 Kampfladungen');

  // Bauern-Evo: Umwandlung löst keinen falschen ⚡-Marker aus
  let p = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('e7'), c: 'w', k: 'p', charge: 1 },
    ],
    loadout: { w: { evo: 'p', hero: null, champ: null } },
  });
  p = run(p, 'e7e8q');
  assert.equal(p.history.at(-1), 'e7-e8=D+');
});

test('Remis: Ungenügendes Material (K vs K, K+L vs K, K+S vs K ohne Wilden Sprung)', () => {
  const lone = (k: 'b' | 'n' | 'r', evo: 'b' | 'n' | null) => createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('c3'), c: 'w', k },
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
    loadout: { w: { evo, hero: null, champ: null } },
  });
  const dead = { winner: null, reason: 'material' };
  assert.deepEqual(run(lone('b', null), 'c3d4').result, dead);
  assert.deepEqual(run(lone('b', 'b'), 'c3d4').result, dead, 'auch mit Farbwechsler setzt ein Läufer nicht matt');
  assert.deepEqual(run(lone('n', null), 'c3d5').result, dead);
  assert.deepEqual(run(lone('n', 'b'), 'c3d5').result, dead, 'eine andere Evolution gibt dem Springer nichts');
  assert.equal(run(lone('n', 'n'), 'c3d5').result, null, 'der Wilde Sprung ist noch erreichbar');
  assert.equal(run(lone('r', null), 'c3c4').result, null);

  let k = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('b2'), c: 'b', k: 'b' },
      { sq: sq('h8'), c: 'b', k: 'k' },
    ],
  });
  k = run(k, 'a1b2');
  assert.deepEqual(k.result, { winner: null, reason: 'material' });
});

test('Remis: König und Läufer gegen König und Läufer auf gleicher Feldfarbe, außer mit Farbwechsler', () => {
  const ending = (black: string, w: 'b' | null = null, b: 'b' | null = null, charge = 0) => createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('c1'), c: 'w', k: 'b', charge },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq(black), c: 'b', k: 'b', charge },
    ],
    loadout: { w: { evo: w, hero: null, champ: null }, b: { evo: b, hero: null, champ: null } },
  });
  const dead = { winner: null, reason: 'material' };
  assert.deepEqual(run(ending('f8'), 'c1d2').result, dead, 'beide Läufer auf dunklen Feldern');
  assert.equal(run(ending('c8'), 'c1d2').result, null, 'ungleichfarbige Läufer');
  for (const charge of [0, EVOS.b!.need]) {
    assert.equal(run(ending('f8', 'b', null, charge), 'c1d2').result, null, 'Farbwechsler bei Weiß');
    assert.equal(run(ending('f8', null, 'b', charge), 'c1d2').result, null, 'Farbwechsler bei Schwarz');
  }
});

test('Remis: Dreifache Stellungswiederholung (Klassisch, Kampfladung-Evo, Champion ab Ply 16, en passant)', () => {
  // Klassisch
  let s = run(newGame(NONE, NONE), 'g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8');
  assert.deepEqual(s.result, { winner: null, reason: 'repetition' });

  // Evo-Springer auf eigener Hälfte: charge bleibt 0, also 3x Wiederholung sofort nach 2 Zyklen!
  let e = run(newGame({ evo: 'n', hero: null, champ: null }, NONE),
    'g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8');
  assert.deepEqual(e.result, { winner: null, reason: 'repetition' });

  // Champion: vor CHAMP_FIRST_PLY (16) zählt Countdown mit, danach 3x identisch -> Remis
  let c = newGame({ evo: null, hero: null, champ: 'k' }, NONE);
  for (let i = 0; i < 4; i++) c = run(c, 'g1f3', 'g8f6', 'f3g1', 'f6g8'); // ply = 16 (Start mit cw=0 1. Mal)
  assert.equal(c.result, null, 'vor ply 16 keine Wiederholung wegen Champion-Countdown');
  c = run(c, 'g1f3', 'g8f6', 'f3g1', 'f6g8'); // ply = 20 (Start 2. Mal)
  assert.equal(c.result, null);
  c = run(c, 'g1f3', 'g8f6', 'f3g1', 'f6g8'); // ply = 24 (Start 3. Mal -> Remis!)
  assert.deepEqual(c.result, { winner: null, reason: 'repetition' });

  // En passant
  let ep = run(newGame(NONE, NONE), 'e2e4', 'a7a6', 'e4e5', 'd7d5');
  ep = run(ep, 'g1f3', 'g8f6', 'f3g1', 'f6g8');
  assert.equal(ep.result, null);
  ep = run(ep, 'g1f3', 'g8f6', 'f3g1', 'f6g8');
  assert.equal(ep.result, null, 'Stellung mit legalem en passant zählt getrennt');
  ep = run(ep, 'g1f3');
  assert.deepEqual(ep.result, { winner: null, reason: 'repetition' });
});

test('Remis: 50-Züge-Regel (inkl. Reset und Matt-Vorrang)', () => {
  let s = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('b2'), c: 'w', k: 'r' },
      { sq: sq('g7'), c: 'b', k: 'p' },
    ],
    loadout: { w: { evo: null, hero: 'r', champ: null } },
  });
  s.halfmove = 98;
  s = run(s, 'b2b3');
  assert.equal(s.halfmove, 99);
  assert.equal(s.result, null);
  assert.equal(run(s, 'g7g6').halfmove, 0);
  const draw50 = run(s, 'h8g8');
  assert.equal(draw50.halfmove, 100);
  assert.deepEqual(draw50.result, { winner: null, reason: 'fifty' });

  let h = createPosition({
    pieces: [
      { sq: sq('a1'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('b2'), c: 'w', k: 'r' },
    ],
    loadout: { w: { evo: null, hero: 'r', champ: null } },
  });
  h.halfmove = 99;
  h = run(h, { t: 'hero', from: sq('b2') });
  assert.equal(h.halfmove, 0);
  assert.equal(h.result, null);

  // Champion ohne Schlag zählt wie ein Zug, mit Schlag beginnt die Zählung neu
  const champ = (target: string) => {
    const c = createPosition({
      pieces: [
        { sq: sq('a1'), c: 'w', k: 'k' },
        { sq: sq('d1'), c: 'w', k: 'q' },
        { sq: sq('h8'), c: 'b', k: 'k' },
        { sq: sq('e3'), c: 'b', k: 'r' },
      ],
      ply: CHAMP_FIRST_PLY,
      loadout: { w: { evo: null, hero: null, champ: 'q' } },
    });
    c.halfmove = 99;
    return run(c, { t: 'champ', from: sq('d1'), to: sq(target) });
  };
  assert.equal(champ('c3').halfmove, 100);
  assert.deepEqual(champ('c3').result, { winner: null, reason: 'fifty' });
  assert.equal(champ('e3').halfmove, 0);
  assert.equal(champ('e3').result, null);

  let m = createPosition({
    pieces: [
      { sq: sq('g6'), c: 'w', k: 'k' },
      { sq: sq('h8'), c: 'b', k: 'k' },
      { sq: sq('a1'), c: 'w', k: 'r' },
    ],
  });
  m.halfmove = 99;
  m = run(m, 'a1a8');
  assert.deepEqual(m.result, { winner: 'w', reason: 'mate' });
});

test('Fähigkeit im Schach: Narrenmatt bleibt Matt', () => {
  let s = run(newGame({ ...NONE, hero: 'p' }, NONE), 'f2f3', 'e7e5', 'g2g4');
  s = run(s, 'd8h4');
  assert.ok(s.result, 'Narrenmatt bleibt Matt');
});

test('Müll vom Netz wird abgelehnt (inkl. ungültiges hero.target & promo)', () => {
  const s = newGame({ ...NONE, hero: 'p' }, NONE);
  for (const bad of [
    null, 1, 'x', {}, [],
    { t: 'move', from: -1, to: 3 },
    { t: 'move', from: 12, to: 99 },
    { t: 'move', from: sq('e2'), to: sq('e4'), promo: 'k' },
    { t: 'hero', from: sq('e2'), target: 99 },
    { t: 'hero', from: sq('e2'), target: -1 },
    { t: 'move', from: 52, to: 36 },
  ]) assert.equal(play(s, bad), null, 'sollte abgelehnt werden: ' + JSON.stringify(bad));
});

test('parseAction, sameAction und replayStates bilden eine kanonische Aktions-Naht', () => {
  // Extra-Felder fallen weg; promo: null und target: null werden wie fehlend behandelt (Zugprotokoll-Kompatibilität)
  assert.deepEqual(parseAction({ t: 'move', from: 12, to: 28, promo: null, extra: 1 }), { t: 'move', from: 12, to: 28 });
  assert.deepEqual(parseAction({ t: 'move', from: 48, to: 56, promo: 'q' }), { t: 'move', from: 48, to: 56, promo: 'q' });
  assert.deepEqual(parseAction({ t: 'hero', from: 12, target: null, foo: 'bar' }), { t: 'hero', from: 12 });
  assert.deepEqual(parseAction({ t: 'hero', from: 12, target: 28 }), { t: 'hero', from: 12, target: 28 });
  assert.deepEqual(parseAction({ t: 'champ', from: 4, to: 6, extra: true }), { t: 'champ', from: 4, to: 6 });
  assert.deepEqual(parseAction({ t: 'resign', c: 'w', extra: 2 }), { t: 'resign', c: 'w' });
  for (const bad of [null, [], 'x', { t: 'move', from: 1.5, to: 2 }, { t: 'move', from: 1, to: 2, promo: 'k' }, { t: 'hero', from: 1, target: 'bad' }]) {
    assert.equal(parseAction(bad), null, JSON.stringify(bad));
  }

  assert.equal(sameAction({ t: 'move', from: 12, to: 28 }, { t: 'move', from: 12, to: 28 }), true);
  assert.equal(sameAction({ t: 'move', from: 12, to: 28 }, { t: 'move', from: 12, to: 20 }), false);
  assert.equal(sameAction({ t: 'hero', from: 37, target: 58 }, { t: 'hero', from: 37, target: 58 }), true);
  assert.equal(sameAction({ t: 'hero', from: 37, target: 58 }, { t: 'hero', from: 37 }), false);
  assert.equal(sameAction({ t: 'champ', from: 4, to: 22 }, { t: 'champ', from: 4, to: 22 }), true);

  const ok = replayStates(NONE, NONE, [{ t: 'move', from: sq('e2'), to: sq('e4') }, { t: 'move', from: sq('e7'), to: sq('e5') }]);
  assert.equal(ok?.length, 3);
  assert.equal(replayStates(NONE, NONE, [{ t: 'move', from: sq('e2'), to: sq('e4') }, { t: 'move', from: sq('e2'), to: sq('e4') }]), null);
});

test('cloneState: Immutabilität & Svelte-5-Proxy-Kompatibilität', () => {
  const orig = run(newGame({ evo: 'n', hero: 'b', champ: 'q' }, { evo: 'r', hero: 'n', champ: 'k' }), 'e2e4', 'e7e5', 'g1f3', 'b8c6');
  const snapshot = JSON.stringify(orig);

  // Proxy-Wrapper (simuliert Svelte 5 $state Proxy)
  const wrap = <T extends object>(obj: T): T =>
    new Proxy(obj, {
      get(target, prop, receiver) {
        const v = Reflect.get(target, prop, receiver);
        return v && typeof v === 'object' ? wrap(v) : v;
      },
    });
  const proxied = wrap(orig);
  const cloned = cloneState(proxied);
  assert.equal(JSON.stringify(cloned), snapshot);

  const acts = legalActions(proxied);
  assert.ok(acts.length > 20);
  const next = play(proxied, { t: 'move', from: sq('f3'), to: sq('e5') })!;
  assert.equal(next.board[sq('e5')]!.charge, 1);
  assert.equal(JSON.stringify(orig), snapshot, 'Eingabezustand darf niemals mutiert werden');
});

test('Kaiserin schlägt nie den König', () => {
  const s = createPosition({ pieces: [
    { sq: sq('a1'), c: 'w', k: 'k' }, { sq: sq('d4'), c: 'w', k: 'q' }, { sq: sq('e6'), c: 'b', k: 'k' }, { sq: sq('h8'), c: 'b', k: 'r' },
  ], loadout: { w: { evo: null, hero: null, champ: 'q' } }, champReady: { w: 0, b: 0 } });
  illegal(s, { t: 'champ', from: sq('d4'), to: sq('e6') });
});

console.log(count + ' Tests bestanden');
