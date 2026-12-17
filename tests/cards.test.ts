// Kartenkatalog und Laufzeit-Kartenstatus (src/lib/cards.ts). node --no-warnings tests/cards.test.ts
import assert from 'node:assert/strict';
import { CHAMP_FIRST_PLY, createPosition, legalActions, newGame, type Loadout, type State } from '../src/core/chess.ts';
import { cardCatalog, cardInfo, cardName, deployTargets, loadoutCards, railCards, slotIcon, spotSquares } from '../src/lib/cards.ts';

const NONE: Loadout = { evo: null, hero: null, champ: null };
const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;

let count = 0;
const test = (name: string, fn: () => void) => { fn(); count++; console.log('ok ' + name); };

test('Kartenkatalog: alle 3 Slots, Icons, Metadaten und Champion-Nachteile in DE und EN', () => {
  assert.equal(slotIcon('evo'), 'chevron');
  assert.equal(slotIcon('hero'), 'diamond');
  assert.equal(slotIcon('champ'), 'crown');

  for (const lang of ['de', 'en'] as const) {
    const cat = cardCatalog(lang);
    assert.deepEqual(cat.map((s) => s.id), ['evo', 'hero', 'champ']);
    assert.equal(cat[0].opts.length, 4);
    assert.equal(cat[1].opts.length, 4);
    assert.equal(cat[2].opts.length, 2);
    for (const c of cat[2].opts) {
      assert.ok(c.cost && c.cost.length > 5, `${lang} champ ${c.kind} hat Nachteil`);
    }
  }
  assert.equal(cardName('champ', 'q', 'en'), 'Empress');
  assert.equal(cardInfo('evo', 'p', 'de').shortMeta, 'Bauer · 1');
});

test('loadoutCards liefert nur gesetzte Karten inkl. Champion-Nachteil (Spiegelpartie-Fix)', () => {
  const cards = loadoutCards({ evo: 'n', hero: null, champ: 'q' }, 'de');
  assert.deepEqual(cards.map((c) => c.slot), ['evo', 'champ']);
  assert.ok(cards[1].cost && cards[1].cost.length > 5, 'Spiegelpartie/Lernen erhalten denselben Champion-Nachteil');
  assert.deepEqual(loadoutCards(NONE, 'en'), []);
});

test('railCards: Evolution (Ladung, entwickelt, weg), Held (bereit/verbraucht), Champion (Wartezeit, bald, Königin-Grenze, tiny)', () => {
  // Startstellung mit Evolution, Held und Kaiserin
  const s = newGame({ evo: 'n', hero: 'r', champ: 'q' }, NONE);
  const legal = legalActions(s);
  const cards = railCards(s, 'w', 'de', legal);
  assert.equal(cards.length, 3);

  // Evolution: 0/4 Ladung, nicht entwickelt
  assert.equal(cards[0].slot, 'evo');
  assert.equal(cards[0].on, false);
  assert.equal(cards[0].off, false);
  assert.equal(cards[0].short, '0/4');
  assert.deepEqual(cards[0].seg, { n: 0, of: 4 });
  assert.deepEqual(cards[0].bar, { n: 0, of: 4 });
  assert.ok(cards[0].hint);
  assert.equal(cards[0].canDeploy, false);

  // Held: Bollwerk sofort einsetzbar (mit übergebener Zugliste)
  assert.equal(cards[1].slot, 'hero');
  assert.equal(cards[1].on, true);
  assert.equal(cards[1].canDeploy, true);
  assert.deepEqual(cards[1].bar, { n: 1, of: 1 });
  assert.equal(railCards(s, 'w', 'de')[1].canDeploy, false, 'ohne Zugliste kein Einsetzen-Knopf');

  // Champion: 8 Züge Wartezeit, schmaler tiny-Wert nur Zahl
  assert.equal(cards[2].slot, 'champ');
  assert.equal(cards[2].on, false);
  assert.equal(cards[2].tiny, '8');
  assert.deepEqual(cards[2].bar, { n: 0, of: 8 }, 'erste Freischaltung: 8 Züge');
  assert.equal(cards[2].canDeploy, false);

  // Champion 1 Zug vor Freischaltung („bald“)
  s.ply = CHAMP_FIRST_PLY - 2;
  const soon = railCards(s, 'w', 'de', legalActions(s))[2];
  assert.equal(soon.on, true);
  assert.match(soon.status, /nächsten Zug bereit/i);
  assert.equal(soon.short, soon.tiny);

  // Kaiserin aktiv + Königin-Einschränkung (kingOnlySuffix)
  const qPos = createPosition({
    pieces: [{ sq: sq('e1'), c: 'w', k: 'k' }, { sq: sq('e8'), c: 'b', k: 'k' }, { sq: sq('d4'), c: 'w', k: 'q' }],
    loadout: { w: { evo: 'n', hero: 'r', champ: 'q' }, b: NONE },
    ply: CHAMP_FIRST_PLY,
  });
  qPos.heroUsed.w = true;
  qPos.queenLimit.w = CHAMP_FIRST_PLY + 4;
  const rc = railCards(qPos, 'w', 'en', legalActions(qPos));
  assert.equal(rc[0].off, true, 'keine Springer mehr auf dem Brett');
  assert.equal(rc[1].off, true, 'Held verbraucht');
  assert.match(rc[2].status, /king/i, 'Königin-Einschränkung im Status');
  assert.deepEqual(rc[1].bar, { n: 0, of: 1 }, 'Held verbraucht');
  assert.deepEqual(rc[2].bar, { n: 12, of: 12 }, 'Champion bereit');
  qPos.champReady.w = CHAMP_FIRST_PLY + 8;
  assert.deepEqual(railCards(qPos, 'w', 'en')[2].bar, { n: 8, of: 12 }, 'Abklingzeit: 4 von 12 Zügen warten');
  assert.equal(rc[2].canDeploy, true);

  // spotSquares findet eigene Figuren dieser Art
  assert.deepEqual(spotSquares(qPos, 'w', 'q'), [sq('d4')]);
  assert.deepEqual(spotSquares(qPos, 'w', 'n'), []);
});

test('deployTargets: nutzt übergebene Zugliste und unterscheidet direkt vs. markieren', () => {
  const hero = (k: 'p' | 'r'): State => newGame({ ...NONE, hero: k }, NONE);
  const rookS = hero('r');
  assert.deepEqual(deployTargets(rookS, 'w', 'hero', legalActions(rookS)), { kind: 'r', squares: [0, 7], direct: false });
  // Leere Zugliste beweist, dass nicht heimlich legalActions(s) neu berechnet wird
  assert.equal(deployTargets(rookS, 'w', 'hero', []), null, 'nutzt übergebene Zugliste ohne Neuberechnung');
  assert.equal(deployTargets(hero('p'), 'w', 'hero')!.squares.length, 8);

  const one = hero('r');
  one.board[7] = null;
  assert.deepEqual(deployTargets(one, 'w', 'hero'), { kind: 'r', squares: [0], direct: true });

  const used = hero('r');
  used.heroUsed.w = true;
  assert.equal(deployTargets(used, 'w', 'hero'), null);
  assert.equal(deployTargets(hero('r'), 'b', 'hero'), null);
  assert.equal(deployTargets(hero('r'), 'w', 'champ'), null);
  assert.equal(deployTargets({ ...hero('r'), result: { winner: null, reason: 'agreement' } } as unknown as State, 'w', 'hero'), null);

  const ch = newGame({ ...NONE, champ: 'k' }, NONE);
  for (let i = 8; i < 16; i++) ch.board[i] = null;
  assert.equal(deployTargets(ch, 'w', 'champ'), null, 'noch nicht bereit');
  ch.ply = CHAMP_FIRST_PLY;
  assert.deepEqual(deployTargets(ch, 'w', 'champ'), { kind: 'k', squares: [4], direct: true });
});

console.log(`\n${count} Karten-Tests bestanden`);
