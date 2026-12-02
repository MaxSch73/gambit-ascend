// Festes Stellungsset für Perft-Test (tests/perft.test.ts) und Suchmessung (scripts/bench-search.ts).
// Nur feste Zugfolgen, nichts vom Bot: Das Set darf sich nicht ändern, wenn sich die Suche ändert.
import { newGame, play, createPosition, type State, type Loadout, type Kind } from '../src/core/chess.ts';

const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
const L = (evo: Kind | null, hero: Kind | null, champ: 'k' | 'q' | null): Loadout => ({ evo, hero, champ });

function line(w: Loadout, b: Loadout, moves: string): State {
  let s = newGame(w, b);
  for (const m of moves.split(' ').filter(Boolean)) {
    const n = play(s, { t: 'move', from: sq(m.slice(0, 2)), to: sq(m.slice(2, 4)), ...(m[4] ? { promo: m[4] } : {}) });
    if (!n) throw new Error('Zug nicht erlaubt: ' + m);
    s = n;
  }
  return s;
}

// Italienisch, beide Seiten rochiert, 18 Halbzüge: Champions sind bereit.
const ITALIAN = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8 b1d2 a7a6 a2a4 c8e6 c4e6 f7e6';

export function benchPositions(): { name: string; s: State }[] {
  return [
    { name: 'Start ohne Karten', s: newGame(L(null, null, null), L(null, null, null)) },
    { name: 'Start Veteran/Seher', s: line(L('p', 'b', 'k'), L('n', 'p', 'q'), 'e2e4 e7e5 g1f3 b8c6') },
    { name: 'Italienisch Kundsch.', s: line(L('n', 'n', 'q'), L('b', 'n', 'k'), ITALIAN) },
    { name: 'Italienisch Bollwerk', s: line(L('r', 'r', 'k'), L('p', 'p', 'q'), ITALIAN) },
    { name: 'Damengambit', s: line(L('b', 'p', 'q'), L('r', 'b', 'k'), 'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3 b8d7') },
    {
      name: 'Endspiel Türme',
      s: createPosition({
        pieces: [
          { sq: sq('g1'), c: 'w', k: 'k' }, { sq: sq('a1'), c: 'w', k: 'r', charge: 2 }, { sq: sq('f2'), c: 'w', k: 'p' },
          { sq: sq('g2'), c: 'w', k: 'p' }, { sq: sq('e4'), c: 'w', k: 'n' }, { sq: sq('b5'), c: 'w', k: 'p' },
          { sq: sq('g8'), c: 'b', k: 'k' }, { sq: sq('d8'), c: 'b', k: 'r' }, { sq: sq('f7'), c: 'b', k: 'p' },
          { sq: sq('g7'), c: 'b', k: 'p' }, { sq: sq('c6'), c: 'b', k: 'b' }, { sq: sq('a7'), c: 'b', k: 'p' },
        ],
        loadout: { w: L('r', 'n', 'k'), b: L('b', 'b', 'q') },
        ply: 60,
        champReady: { w: 60, b: 60 },
      }),
    },
    {
      name: 'Schild und Stein',
      s: createPosition({
        pieces: [
          { sq: sq('e1'), c: 'w', k: 'k' }, { sq: sq('d1'), c: 'w', k: 'q' }, { sq: sq('h1'), c: 'w', k: 'r' },
          { sq: sq('d4'), c: 'w', k: 'p', id: 40 }, { sq: sq('e4'), c: 'w', k: 'p', id: 41 }, { sq: sq('c3'), c: 'w', k: 'n' },
          { sq: sq('e8'), c: 'b', k: 'k' }, { sq: sq('d8'), c: 'b', k: 'q' }, { sq: sq('a8'), c: 'b', k: 'r' },
          { sq: sq('d5'), c: 'b', k: 'p' }, { sq: sq('f6'), c: 'b', k: 'n', id: 50 }, { sq: sq('b4'), c: 'b', k: 'b' },
        ],
        castle: { w: { k: true, q: false }, b: { k: false, q: true } },
        loadout: { w: L('p', 'p', 'k'), b: L('n', 'b', 'q') },
        ply: 24,
        shield: [{ id: 40, until: 27 }, { id: 41, until: 27 }],
        frozen: [{ id: 50, until: 26 }],
        heroUsed: { w: true, b: false },
        champReady: { w: 30, b: 24 },
      }),
    },
  ];
}
