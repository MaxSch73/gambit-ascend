// Tests der Lokalisierung (DE / EN): node tests/i18n.test.ts
import assert from 'node:assert/strict';
import {
  CHAMPS, EVOS, HEROES, newGame, play, legalActions,
  type Kind, type Loadout, type State,
} from '../src/core/chess.ts';
import {
  DICT, champCopy, detectLang, evoCopy, formatNotation, formatResultReason,
  heroCopy, netErrorText, pieceName, pieceWithColor, presetName, themeName,
  type Lang, type NetErrorKey, type PresetId, type ThemeId,
} from '../src/lib/i18n.ts';
import { abilityHint, parseNotation } from '../src/lib/ui.ts';

const NONE: Loadout = { evo: null, hero: null, champ: null };
const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
const empty = (s: State) => {
  s.board.fill(null);
  s.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  return s;
};

let count = 0;
const test = (name: string, fn: () => void) => { fn(); count++; void name; };

test('DE und EN Wörterbücher haben identische, nicht-leere Schlüssel', () => {
  const deKeys = Object.keys(DICT.de).sort();
  const enKeys = Object.keys(DICT.en).sort();
  assert.deepEqual(enKeys, deKeys);
  for (const lang of ['de', 'en'] as Lang[]) {
    for (const key of deKeys as (keyof typeof DICT.de)[]) {
      const val = DICT[lang][key];
      assert.equal(typeof val, 'string', `${lang}.${key} muss String sein`);
      assert.ok(val.trim().length > 0, `${lang}.${key} darf nicht leer sein`);
    }
  }
});

test('Alle 10 Karten, 6 Figuren, 3 Themen und 4 Vorlagen sind lokalisiert', () => {
  const kinds: Kind[] = ['p', 'n', 'b', 'r', 'q', 'k'];
  const expectedEnPieces: Record<Kind, string> = {
    p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King',
  };
  for (const k of kinds) {
    assert.ok(pieceName(k, 'de').length > 0);
    assert.equal(pieceName(k, 'en'), expectedEnPieces[k]);
  }

  const expectedEnEvos: Record<'p' | 'n' | 'b' | 'r', string> = {
    p: 'Veteran', n: 'Wild Leap', b: 'Colorchanger', r: 'Battering Ram',
  };
  for (const k of Object.keys(EVOS) as ('p' | 'n' | 'b' | 'r')[]) {
    assert.equal(evoCopy(k, 'de')?.name, EVOS[k]!.name);
    assert.equal(evoCopy(k, 'en')?.name, expectedEnEvos[k]);
    assert.ok((evoCopy(k, 'en')?.text.length ?? 0) > 10);
  }

  const expectedEnHeroes: Record<'p' | 'n' | 'b' | 'r', string> = {
    p: 'Shieldbearer', n: 'Scout', b: 'Seer', r: 'Bulwark',
  };
  for (const k of Object.keys(HEROES) as ('p' | 'n' | 'b' | 'r')[]) {
    assert.equal(heroCopy(k, 'de')?.name, HEROES[k]!.name);
    assert.equal(heroCopy(k, 'en')?.name, expectedEnHeroes[k]);
    assert.ok((heroCopy(k, 'en')?.text.length ?? 0) > 10);
  }

  const expectedEnChamps: Record<'k' | 'q', string> = { k: 'Monarch', q: 'Empress' };
  for (const k of Object.keys(CHAMPS) as ('k' | 'q')[]) {
    assert.equal(champCopy(k, 'de').name, CHAMPS[k].name);
    assert.equal(champCopy(k, 'en').name, expectedEnChamps[k]);
    assert.ok(champCopy(k, 'en').text.length > 10);
    assert.ok(champCopy(k, 'en').cost.length > 5);
  }

  for (const id of ['walnut', 'slate', 'tournament'] as ThemeId[]) {
    assert.ok(themeName(id, 'de').length > 0);
    assert.ok(themeName(id, 'en').length > 0);
  }
  assert.equal(themeName('walnut', 'en'), 'Walnut');
  assert.equal(themeName('slate', 'en'), 'Slate');
  assert.equal(themeName('tournament', 'en'), 'Tournament');

  for (const id of ['balanced', 'attack', 'fortress', 'classical'] as PresetId[]) {
    assert.ok(presetName(id, 'de').length > 0);
    assert.ok(presetName(id, 'en').length > 0);
  }
  assert.equal(presetName('balanced', 'en'), 'Balanced');
  assert.equal(presetName('attack', 'en'), 'Attack');
  assert.equal(presetName('fortress', 'en'), 'Fortress');
  assert.equal(presetName('classical', 'en'), 'Classical');

  assert.equal(pieceWithColor('w', 'q', 'de'), 'weiße Dame');
  assert.equal(pieceWithColor('b', 'n', 'de'), 'schwarzer Springer');
  assert.equal(pieceWithColor('w', 'q', 'en'), 'white Queen');
  assert.equal(pieceWithColor('b', 'n', 'en'), 'black Knight');
});

test('formatNotation übersetzt Züge, Umwandlungen, Fähigkeiten und Evo-Blitz sauber', () => {
  // Figuren-Buchstaben & Schlagzüge
  assert.equal(formatNotation('Sg1-f3', 'en'), 'Ng1-f3');
  assert.equal(formatNotation('Lf1-b5+', 'en'), 'Bf1-b5+');
  assert.equal(formatNotation('Td1xd8#', 'en'), 'Rd1xd8#');
  assert.equal(formatNotation('Dd1-h5+', 'en'), 'Qd1-h5+');
  assert.equal(formatNotation('Ke1-e2', 'en'), 'Ke1-e2');
  assert.equal(formatNotation('e2-e4', 'en'), 'e2-e4');
  assert.equal(formatNotation('e4xd5', 'en'), 'e4xd5');

  // Umwandlungen
  assert.equal(formatNotation('e7-e8=D', 'en'), 'e7-e8=Q');
  assert.equal(formatNotation('a7xb8=S+', 'en'), 'a7xb8=N+');
  assert.equal(formatNotation('c2-c1=T#', 'en'), 'c2-c1=R#');
  assert.equal(formatNotation('g7-g8=L', 'en'), 'g7-g8=B');

  // Rochade
  assert.equal(formatNotation('O-O', 'en'), 'O-O');
  assert.equal(formatNotation('O-O-O+', 'en'), 'O-O-O+');
  assert.equal(formatNotation('O-O#', 'en'), 'O-O#');

  // Evo-Blitz & Check/Mate
  assert.equal(formatNotation('Sg1-f3 ⚡', 'en'), 'Ng1-f3 ⚡');
  assert.equal(formatNotation('Lf1xc4 ⚡+', 'en'), 'Bf1xc4 ⚡+');
  assert.equal(formatNotation('e4-f4 ⚡', 'en'), 'e4-f4 ⚡');

  // Helden & Champions
  assert.equal(formatNotation('★ Schildträger e4', 'en'), '★ Shieldbearer e4');
  assert.equal(formatNotation('★ Kundschafter g1→e2+', 'en'), '★ Scout g1→e2+');
  assert.equal(formatNotation('★ Seher c1→g5', 'en'), '★ Seer c1→g5');
  assert.equal(formatNotation('★ Bollwerk a1', 'en'), '★ Bulwark a1');
  assert.equal(formatNotation('♚ Monarch e1→g1', 'en'), '♚ Monarch e1→g1');
  assert.equal(formatNotation('♛ Kaiserin d1→e3+', 'en'), '♛ Empress d1→e3+');
  assert.equal(formatNotation('♛ Kaiserin d1→f2#', 'en'), '♛ Empress d1→f2#');
  assert.equal(formatNotation('Aufgabe', 'en'), 'Resign');

  // DE bleibt unverändert
  assert.equal(formatNotation('Sg1-f3 ⚡+', 'de'), 'Sg1-f3 ⚡+');
  assert.equal(formatNotation('♛ Kaiserin d1→e3+', 'de'), '♛ Kaiserin d1→e3+');

  // Zusammenspiel mit parseNotation & echter Engine-Historie
  const s0 = newGame(NONE, NONE);
  const s1 = play(s0, { t: 'move', from: sq('g1'), to: sq('f3') })!;
  assert.equal(s1.history[0], 'Sg1-f3'); // State bleibt kanonisch!
  assert.deepEqual(parseNotation(formatNotation(s1.history[0], 'en')), { icon: null, text: 'Ng1-f3', evo: false });
  assert.deepEqual(parseNotation(formatNotation('★ Seher c1→g5', 'en')), { icon: 'hero', text: 'Seer c1→g5', evo: false });
  assert.deepEqual(parseNotation(formatNotation('♛ Kaiserin d1→e3+', 'en')), { icon: 'champ', text: 'Empress d1→e3+', evo: false });
});

test('formatResultReason übersetzt alle 7 Engine-Ergebnisgründe', () => {
  const cases: [string, string][] = [
    ['Schachmatt', 'Checkmate'],
    ['Patt', 'Stalemate'],
    ['Ungenügendes Material', 'Insufficient material'],
    ['Dreifache Stellungswiederholung', 'Threefold repetition'],
    ['50-Züge-Regel', 'Fifty-move rule'],
    ['Weiß gibt auf', 'White resigned'],
    ['Schwarz gibt auf', 'Black resigned'],
  ];
  for (const [de, en] of cases) {
    assert.equal(formatResultReason(de, 'de'), de);
    assert.equal(formatResultReason(de, 'en'), en);
  }
  assert.equal(formatResultReason('Unbekannt', 'en'), 'Unbekannt');
});

test('abilityHint liefert DE und EN Hinweise für alle Zustände', () => {
  const s0 = newGame(NONE, NONE);
  assert.equal(abilityHint(s0, sq('e2'), legalActions(s0), 'en'), null);

  // Champion Abklingzeit (5 Züge & 1 Zug)
  const mc = newGame({ ...NONE, champ: 'k' }, NONE);
  assert.equal(abilityHint(mc, sq('e1'), legalActions(mc), 'de'), 'Monarch bereit in 5 Zügen');
  assert.equal(abilityHint(mc, sq('e1'), legalActions(mc), 'en'), 'Monarch ready in 5 turns');
  mc.ply = 8;
  assert.equal(abilityHint(mc, sq('e1'), legalActions(mc), 'de'), 'Monarch bereit in 1 Zug');
  assert.equal(abilityHint(mc, sq('e1'), legalActions(mc), 'en'), 'Monarch ready in 1 turn');

  // Eingefroren
  const fr = empty(newGame({ ...NONE, hero: 'r' }, NONE));
  fr.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  fr.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  fr.board[sq('d4')] = { id: 3, c: 'w', k: 'r', charge: 0 };
  fr.frozen = [{ id: 3, until: 5 }];
  assert.equal(abilityHint(fr, sq('d4'), legalActions(fr), 'en'), 'Frozen — cannot act this turn');

  // Kaiserin / Empress Königsschritt
  const ql = empty(newGame({ ...NONE, champ: 'q' }, NONE));
  ql.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  ql.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  ql.board[sq('d4')] = { id: 3, c: 'w', k: 'q', charge: 0 };
  ql.ply = 12; ql.queenLimit.w = 15; ql.champReady.w = 22;
  assert.equal(abilityHint(ql, sq('d4'), legalActions(ql), 'en'), 'Empress moves like a king for 2 more turns');
  ql.ply = 14;
  assert.equal(abilityHint(ql, sq('d4'), legalActions(ql), 'en'), 'Empress moves like a king for 1 more turn');

  // Held verbraucht
  const hu = newGame({ ...NONE, hero: 'p' }, NONE);
  hu.heroUsed.w = true;
  assert.equal(abilityHint(hu, sq('e2'), legalActions(hu), 'en'), 'Hero ability already used');

  // Held im Schach
  const hc = empty(newGame({ ...NONE, hero: 'p' }, NONE));
  hc.board[sq('e1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  hc.board[sq('a2')] = { id: 2, c: 'w', k: 'p', charge: 0 };
  hc.board[sq('e8')] = { id: 3, c: 'b', k: 'r', charge: 0 };
  hc.board[sq('h8')] = { id: 4, c: 'b', k: 'k', charge: 0 };
  assert.equal(abilityHint(hc, sq('a2'), legalActions(hc), 'en'), 'In check — ability does not resolve check');

  // Seher / Kundschafter ohne Ziel
  const se = newGame({ ...NONE, hero: 'b' }, NONE);
  assert.equal(abilityHint(se, sq('c1'), legalActions(se), 'en'), 'No enemy target on any diagonal');
  const ku = newGame({ ...NONE, hero: 'n' }, NONE);
  assert.equal(abilityHint(ku, sq('g1'), legalActions(ku), 'en'), 'No friendly piece within knight’s reach');

  // Champion ohne legales Ziel
  const noT = empty(newGame({ ...NONE, champ: 'k' }, NONE));
  noT.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  noT.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  let id = 10;
  for (const f of ['a2', 'a3', 'b1', 'b2', 'b3', 'c1', 'c2', 'c3']) noT.board[sq(f)] = { id: id++, c: 'w', k: 'p', charge: 0 };
  noT.ply = 10;
  assert.equal(abilityHint(noT, sq('a1'), legalActions(noT), 'en'), 'No legal target');
});

test('detectLang wählt Deutsch für de-Locales/leer und Englisch für internationale Locales', () => {
  assert.equal(detectLang(undefined), 'de');
  assert.equal(detectLang(''), 'de');
  assert.equal(detectLang('de'), 'de');
  assert.equal(detectLang('de-DE'), 'de');
  assert.equal(detectLang('de-AT'), 'de');
  assert.equal(detectLang('DE_CH'), 'de');
  assert.equal(detectLang('en'), 'en');
  assert.equal(detectLang('en-US'), 'en');
  assert.equal(detectLang('en-GB'), 'en');
  assert.equal(detectLang('fr-FR'), 'en');
  assert.equal(detectLang('ja'), 'en');
});

test('Alle Netzfehler-Schlüssel sind in DE und EN hinterlegt', () => {
  const keys: NetErrorKey[] = [
    'connProblem', 'missingHostCommit', 'hostCommitMismatch',
    'peerCommitMismatch',
    'startUnconfirmed', 'startAborted', 'startTimeout',
    'revealedAborted', 'versionMismatch', 'intruder', 'roomBusy',
  ];
  for (const k of keys) {
    assert.ok(netErrorText(k, 'de').length > 10);
    assert.ok(netErrorText(k, 'en').length > 10);
    assert.notEqual(netErrorText(k, 'de'), netErrorText(k, 'en'));
  }
});

console.log(count + ' i18n-Tests bestanden');
