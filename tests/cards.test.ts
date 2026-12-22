// Kartenkatalog und Laufzeit-Kartenstatus (src/lib/cards.ts). node --no-warnings tests/cards.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BULWARK_TURNS, CAMEL_LEAP, CHAMP_FIRST_PLY, CHAMPS, createPosition, EMPRESS_LIMIT_TURNS, EVOS, HEROES, legalActions, MONARCH_RANGE, newGame, PETRIFY_TURNS, play, SHIELD_ALLY_TURNS, SHIELD_SELF_TURNS, type Loadout, type State } from '../src/core/chess.ts';
import { DICT, formatName, glossaryTerms } from '../src/lib/i18n.ts';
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

test('Jede Karte hat einen nicht leeren Kurzsatz in DE und EN, kürzer als die volle Regel', () => {
  for (const lang of ['de', 'en'] as const) {
    for (const slot of cardCatalog(lang)) for (const c of slot.opts) {
      assert.ok(c.gist.trim().length > 10, `${lang} ${slot.id} ${c.kind} ohne Kurzsatz`);
      assert.notEqual(c.gist, c.text);
    }
  }
});

test('Kurzsatz: jede Zahl darin ist ein Kartenwert der Logik (in Reihenfolge)', () => {
  const values: Record<string, number[]> = {
    'evo n': [...CAMEL_LEAP], 'hero b': [PETRIFY_TURNS], 'hero r': [BULWARK_TURNS], 'champ k': [MONARCH_RANGE],
  };
  const groups = [['evo', EVOS], ['hero', HEROES], ['champ', CHAMPS]] as const;
  for (const [slot, cards] of groups) for (const [k, c] of Object.entries(cards)) for (const lang of ['de', 'en'] as const) {
    const nums = (c!.gist[lang].match(/\d+/g) ?? []).map(Number);
    assert.deepEqual(nums, values[`${slot} ${k}`] ?? [], `${slot} ${k} ${lang}: ${c!.gist[lang]}`);
  }
});

test('Volle Regel: die Zahlen kommen aus den Kartenwerten der Logik', () => {
  // Neben den Kartenwerten nennen die Regeln nur Brettgeometrie (1 Feld, 7. Reihe).
  const values: Record<string, number[]> = {
    'evo p': [1, 7], 'evo n': [...CAMEL_LEAP], 'evo b': [1],
    'hero p': [SHIELD_SELF_TURNS, SHIELD_ALLY_TURNS], 'hero b': [PETRIFY_TURNS], 'hero r': [BULWARK_TURNS],
    'champ k': [MONARCH_RANGE], 'champ q': [EMPRESS_LIMIT_TURNS],
  };
  for (const lang of ['de', 'en'] as const) {
    for (const slot of cardCatalog(lang)) for (const c of slot.opts) {
      const full = `${c.text} ${c.cost ?? ''}`;
      assert.deepEqual((full.match(/\d+/g) ?? []).map(Number), values[`${slot.id} ${c.kind}`] ?? [], `${slot.id} ${c.kind} ${lang}: ${full}`);
    }
  }
  // Keine abgeschriebenen Kartenwerte: im Quelltext der Kartentexte stehen Zahlen nur als ${…}, außer der Geometrie.
  const src = readFileSync(new URL('../src/lib/i18n.ts', import.meta.url), 'utf8');
  const copy = src.slice(src.indexOf('const EVO_COPY'), src.indexOf('const THEME_NAMES'))
    .replace(/\$\{[^}]*\}/g, '').replace(/1 (Feld|square)|7(\. Reihe|th rank)/g, '');
  assert.deepEqual(copy.match(/\d+/g), null);
});

test('Regeltexte: Kaiserin, Seher und „verschiedene Figuren“ beschreiben die Logik, DE und EN', () => {
  const empress = { de: cardInfo('champ', 'q', 'de').cost!, en: cardInfo('champ', 'q', 'en').cost! };
  assert.match(empress.de, /alle deine Damen/);
  assert.match(empress.de, /Nach der Sperre.*Schach/);
  assert.match(empress.en, /all your queens/);
  assert.match(empress.en, /When that ends.*check/);
  assert.match(cardInfo('hero', 'b', 'de').text, /erste Figur auf einer Diagonale/);
  assert.match(cardInfo('hero', 'b', 'en').text, /first piece along a diagonal/);
  for (const lang of ['de', 'en'] as const) {
    const tr = DICT[lang];
    for (const f of ['mirror', 'draft'] as const) assert.ok(tr.evoHeroConflict.includes(formatName(f, lang)), `${lang}: ${tr.evoHeroConflict}`);
    assert.doesNotMatch(tr.rulesPick, /verschiedene|different/);
    assert.match(tr.freeClashNote, /Freien Wahl|Free choice/);
  }
});

test('Ladungsregel: Text und Logik stimmen überein (Zug in eigener Hälfte lädt nicht, Schlag, Schach, +1 pro Zug, nur Evolutions-Figur)', () => {
  const mv = (s: State, f: string, t: string) => play(s, { t: 'move', from: sq(f), to: sq(t) })!;
  const mk = (extra: { sq: number; c: 'w' | 'b'; k: 'p' | 'n' | 'r' | 'k'; charge?: number }[], evo: 'n' | 'r' | null = 'n') => createPosition({
    pieces: [{ sq: sq('a1'), c: 'w', k: 'k' }, { sq: sq('h8'), c: 'b', k: 'k' }, ...extra],
    loadout: { w: { ...NONE, evo } },
  });
  const w = (n: string, k: 'n' | 'r' | 'p', c: 'w' | 'b' = 'w') => ({ sq: sq(n), c, k });
  // Ruhiger Zug in der eigenen Hälfte: keine Ladung
  assert.equal(mv(mk([w('c3', 'n')]), 'c3', 'e2').board[sq('e2')]!.charge, 0);
  // Schlag in der eigenen Hälfte: +1
  assert.equal(mv(mk([w('c3', 'n'), w('e2', 'p', 'b')]), 'c3', 'e2').board[sq('e2')]!.charge, 1);
  // Schach aus der eigenen Hälfte: +1 (Springer e2 -> Schach auf g1? Schwarzer König auf g3 wird von e2 angegriffen)
  const chk = createPosition({ pieces: [{ sq: sq('a1'), c: 'w', k: 'k' }, { sq: sq('g3'), c: 'b', k: 'k' }, w('c3', 'n')], loadout: { w: { ...NONE, evo: 'n' } } });
  assert.equal(mv(chk, 'c3', 'e2').board[sq('e2')]!.charge, 1);
  // Neues Feld in der gegnerischen Hälfte: +1; Schlag und Schach zugleich: weiterhin nur +1
  assert.equal(mv(mk([w('c3', 'n')]), 'c3', 'd5').board[sq('d5')]!.charge, 1);
  const both = createPosition({ pieces: [{ sq: sq('a1'), c: 'w', k: 'k' }, { sq: sq('f6'), c: 'b', k: 'k' }, w('c3', 'n'), w('d5', 'p', 'b')], loadout: { w: { ...NONE, evo: 'n' } } });
  const bn = mv(both, 'c3', 'd5').board[sq('d5')]!;
  assert.equal(bn.charge, 1, 'Feindhälfte + Schlag + Schach zusammen: höchstens +1');
  // Nur die Figur mit der Evolution lädt
  assert.equal(mv(mk([w('c3', 'n'), w('a2', 'r')], 'r'), 'c3', 'd5').board[sq('d5')]!.charge, 0);
  // Der Text nennt genau diese Bestandteile
  const de = DICT.de.chargeRule, en = DICT.en.chargeRule;
  for (const re of [/Evolution/, /höchstens \+1 pro Zug/, /noch nicht besuchtes Feld in der gegnerischen Hälfte/, /Schlag/, /Schach/, /eigenen Hälfte ohne Schlag oder Schach lädt nicht/]) assert.match(de, re);
  for (const re of [/Evolution/, /at most \+1 per move/, /not yet visited square in the enemy half/, /capture/, /check/, /own half without a capture or check does not charge/]) assert.match(en, re);
  for (const lang of ['de', 'en'] as const) {
    const g = glossaryTerms(lang);
    assert.equal(g.length, 5);
    assert.ok(g.every((x) => x.term.length > 2 && x.text.length > 10));
  }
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
  assert.deepEqual(rc[2].bar, { n: 14, of: 14 }, 'Champion bereit');
  qPos.champReady.w = CHAMP_FIRST_PLY + 8;
  assert.deepEqual(railCards(qPos, 'w', 'en')[2].bar, { n: 10, of: 14 }, 'Abklingzeit: 4 von 14 Zügen warten');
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
