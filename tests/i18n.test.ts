// Tests der Lokalisierung (DE / EN): node --no-warnings tests/i18n.test.ts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import {
  CHAMPS, CHAMP_FIRST_PLY, EVOS, HEROES, newGame, play, legalActions, RESULT_REASONS,
  type GameResult, type Kind, type Loadout, type State,
} from '../src/core/chess.ts';
import { PUZZLES } from '../src/lib/puzzles.ts';
import { BASICS } from '../src/lib/basics.ts';
import { CHAPTERS } from '../src/lib/campaign.ts';
import { BOTS } from '../src/lib/bots.ts';
import { ACHIEVEMENTS } from '../src/lib/achievements.ts';
import {
  achCopy, DICT, botLevelName, evoMetaText, evoProgressText, champCopy, detectLang, draftRemainingPicksText, draftStepOfText, draftStepSentence, presetLine,
  accountAriaText, evoChargingText, evoCopy, forfeitCountdownText, forfeitSelfText, formatDesc, formatName, formatNotation, formatResultReason,
  heroCopy, keyMomentLabel, netErrorText, pieceName, pieceWithColor, presetName,
  puzzleProgressText, slotChampRuleText, themeName, timeControlName, watchersText,
  type Lang, type NetErrorKey, type PresetId,
} from '../src/lib/i18n.ts';
import { THEMES } from '../src/lib/looks.ts';
import { abilityHint, parseNotation } from '../src/lib/ui.ts';
import type { GameFormat } from '../src/lib/modes.ts';
import type { TimeControlId } from '../src/lib/clock.ts';
import type { BotLevel, KeyMoment } from '../src/lib/bot.ts';

const NONE: Loadout = { evo: null, hero: null, champ: null };
const sq = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 8;
const empty = (s: State) => {
  s.board.fill(null);
  s.castle = { w: { k: false, q: false }, b: { k: false, q: false } };
  return s;
};

let count = 0;
const test = (name: string, fn: () => void) => { fn(); count++; void name; };

test('Jeder Text im Wörterbuch wird benutzt', () => {
  const src = new URL('../src/', import.meta.url);
  const code = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(svelte|ts)$/.test(f))
    .map((f) => readFileSync(new URL(f.replaceAll('\\', '/'), src), 'utf8')).join('\n').replace(/^  \w+:/gm, '');
  assert.deepEqual(Object.keys(DICT.de).filter((k) => !new RegExp(`\\.${k}\\b|['"]${k}['"]`).test(code)), []);
});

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

test('Alle 10 Karten, 6 Figuren, alle Bretter und 4 Vorlagen sind lokalisiert und spiegeln die GM-Regeln', () => {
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
  // Stichproben der rebalancierten Kartentexte
  assert.match(evoCopy('p', 'de')!.text, /7\.\s*Reihe/);
  assert.match(evoCopy('p', 'en')!.text, /7th rank/);
  assert.match(evoCopy('b', 'de')!.text, /leeres Feld/);
  assert.match(evoCopy('b', 'en')!.text, /empty square/);

  const expectedEnHeroes: Record<'p' | 'n' | 'b' | 'r', string> = {
    p: 'Shieldbearer', n: 'Scout', b: 'Seer', r: 'Bulwark',
  };
  for (const k of Object.keys(HEROES) as ('p' | 'n' | 'b' | 'r')[]) {
    assert.equal(heroCopy(k, 'de')?.name, HEROES[k]!.name);
    assert.equal(heroCopy(k, 'en')?.name, expectedEnHeroes[k]);
    assert.ok((heroCopy(k, 'en')?.text.length ?? 0) > 10);
  }
  assert.match(heroCopy('n', 'de')!.text, /Turm, Läufer oder Springer.*auch versteinert/);
  assert.match(heroCopy('n', 'en')!.text, /Rook, Bishop, or Knight.*even if petrified/);
  assert.match(heroCopy('b', 'de')!.text, /Versteinert.*3.*greift nicht an/);
  assert.match(heroCopy('b', 'en')!.text, /Petrifies.*3.*attack/);
  assert.equal(heroCopy('r', 'de')!.text, 'Unschlagbar für 2 gegnerische Züge.');
  assert.equal(heroCopy('r', 'en')!.text, 'Cannot be captured for 2 enemy turns.');

  const expectedEnChamps: Record<'k' | 'q', string> = { k: 'Monarch', q: 'Empress' };
  for (const k of Object.keys(CHAMPS) as ('k' | 'q')[]) {
    assert.equal(champCopy(k, 'de').name, CHAMPS[k].name);
    assert.equal(champCopy(k, 'en').name, expectedEnChamps[k]);
    assert.ok(champCopy(k, 'en').text.length > 10);
    assert.ok(champCopy(k, 'en').cost.length > 5);
  }
  assert.match(champCopy('k', 'de').text, /Gleitet/);
  assert.match(champCopy('k', 'en').text, /Slides/);
  assert.match(champCopy('k', 'de').cost, /Rochade/);
  assert.match(champCopy('k', 'en').cost, /castling/);
  assert.match(champCopy('q', 'de').text, /ohne Schach/);
  assert.match(champCopy('q', 'en').text, /without giving check/);
  assert.equal(DICT.de.confirmLeave, 'Wirklich verlassen?');
  assert.equal(DICT.en.confirmLeave, 'Leave game?');
  assert.match(DICT.de.legendFrozen, /greift nicht an/);
  assert.match(DICT.en.legendFrozen, /cannot move or attack/);
  assert.match(DICT.de.legendBulwark, /vom Seher versteinert/);
  assert.match(DICT.en.legendBulwark, /petrified by the Seer/);

  // CHAMP_FIRST_PLY = 16 -> Move 9 / 9. Zug
  const firstMove = CHAMP_FIRST_PLY / 2 + 1;
  assert.equal(firstMove, 9);
  assert.match(slotChampRuleText(firstMove, 'de'), /9\. Zug/);
  assert.match(slotChampRuleText(firstMove, 'en'), /move 9/);

  for (const id of THEMES) {
    assert.ok(themeName(id, 'de').length > 0);
    assert.ok(themeName(id, 'en').length > 0);
    assert.notEqual(themeName(id, 'en'), themeName(id, 'de'), id);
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

test('formatResultReason: Text zu jedem Ergebniscode in beiden Sprachen', () => {
  const cases: [GameResult, string, string][] = [
    [{ winner: 'w', reason: 'mate' }, 'Schachmatt', 'Checkmate'],
    [{ winner: null, reason: 'stalemate' }, 'Patt', 'Stalemate'],
    [{ winner: null, reason: 'material' }, 'Ungenügendes Material', 'Insufficient material'],
    [{ winner: null, reason: 'repetition' }, 'Dreifache Stellungswiederholung', 'Threefold repetition'],
    [{ winner: null, reason: 'fifty' }, '50-Züge-Regel', 'Fifty-move rule'],
    [{ winner: 'b', reason: 'resign' }, 'Weiß gibt auf', 'White resigned'],
    [{ winner: 'w', reason: 'resign' }, 'Schwarz gibt auf', 'Black resigned'],
    [{ winner: 'w', reason: 'timeout' }, 'Zeit abgelaufen', 'Time out'],
    [{ winner: null, reason: 'timeout-material' }, 'Zeit abgelaufen (ungenügendes Material)', 'Time out (insufficient material)'],
    [{ winner: null, reason: 'agreement' }, 'Remis nach Vereinbarung', 'Draw by agreement'],
    [{ winner: 'w', reason: 'disconnect' }, 'Gegner getrennt', 'Opponent disconnected'],
    [{ winner: null, reason: 'disconnect' }, 'Verbindung auf beiden Seiten getrennt', 'Both players disconnected'],
  ];
  for (const [r, de, en] of cases) {
    assert.equal(formatResultReason(r, 'de'), de);
    assert.equal(formatResultReason(r, 'en'), en);
  }
  assert.equal(cases.length, RESULT_REASONS.length + 2, 'jeder Code getestet (Aufgabe und Abbruch zweimal)');
});

test('abilityHint liefert DE und EN Hinweise für alle Zustände (inkl. CHAMP_FIRST_PLY = 16)', () => {
  const s0 = newGame(NONE, NONE);
  assert.equal(abilityHint(s0, sq('e2'), legalActions(s0), 'en'), null);

  // Champion Abklingzeit (8 Züge & 1 Zug bei CHAMP_FIRST_PLY = 16)
  const mc = newGame({ ...NONE, champ: 'k' }, NONE);
  assert.equal(abilityHint(mc, sq('e1'), legalActions(mc), 'de'), 'Monarch bereit in 8 Zügen');
  assert.equal(abilityHint(mc, sq('e1'), legalActions(mc), 'en'), 'Monarch ready in 8 turns');
  mc.ply = CHAMP_FIRST_PLY - 2;
  assert.equal(abilityHint(mc, sq('e1'), legalActions(mc), 'de'), 'Monarch bereit in 1 Zug');
  assert.equal(abilityHint(mc, sq('e1'), legalActions(mc), 'en'), 'Monarch ready in 1 turn');

  // Eingefroren
  const fr = empty(newGame({ ...NONE, hero: 'r' }, NONE));
  fr.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  fr.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  fr.board[sq('d4')] = { id: 3, c: 'w', k: 'r', charge: 0 };
  fr.frozen = [{ id: 3, until: 5 }];
  assert.equal(abilityHint(fr, sq('d4'), legalActions(fr), 'en'), 'Petrified, can’t move this turn');

  // Kaiserin / Empress Königsschritt
  const ql = empty(newGame({ ...NONE, champ: 'q' }, NONE));
  ql.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  ql.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  ql.board[sq('d4')] = { id: 3, c: 'w', k: 'q', charge: 0 };
  ql.ply = 18; ql.queenLimit.w = 21; ql.champReady.w = 32;
  assert.equal(abilityHint(ql, sq('d4'), legalActions(ql), 'en'), 'Empress moves like a king for 2 more turns');
  ql.ply = 20;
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
  assert.equal(abilityHint(hc, sq('a2'), legalActions(hc), 'en'), 'You’re in check, and this ability doesn’t help');

  // Seher / Kundschafter ohne Ziel
  const se = newGame({ ...NONE, hero: 'b' }, NONE);
  assert.equal(abilityHint(se, sq('c1'), legalActions(se), 'en'), 'No enemy piece on the diagonals');
  const ku = newGame({ ...NONE, hero: 'n' }, NONE);
  assert.equal(abilityHint(ku, sq('g1'), legalActions(ku), 'en'), 'No friendly piece within knight’s reach');

  // Champion ohne legales Ziel (ab CHAMP_FIRST_PLY = 16)
  const noT = empty(newGame({ ...NONE, champ: 'k' }, NONE));
  noT.board[sq('a1')] = { id: 1, c: 'w', k: 'k', charge: 0 };
  noT.board[sq('h8')] = { id: 2, c: 'b', k: 'k', charge: 0 };
  let id = 10;
  for (const f of ['a2', 'b1', 'b2']) noT.board[sq(f)] = { id: id++, c: 'w', k: 'p', charge: 0 };
  noT.ply = CHAMP_FIRST_PLY;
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

test('Alle Netzfehler-Schlüssel sind in DE und EN hinterlegt, ohne Protokollbegriffe', () => {
  const keys: NetErrorKey[] = [
    'connProblem', 'relayTrying', 'missingHostCommit', 'hostCommitMismatch',
    'peerCommitMismatch',
    'startUnconfirmed', 'startAborted', 'startTimeout',
    'revealedAborted', 'versionMismatch', 'intruder', 'roomBusy', 'handedOver',
  ];
  // Wörter aus Commit-Reveal und Netzcode, die Spieler nicht kennen müssen
  const jargon = /versiegel|seal|commit|reveal|aufgedeckt|hash|signatur|signature|protokoll|protocol|peer|handshake|webrtc/i;
  for (const k of keys) {
    for (const lang of ['de', 'en'] as Lang[]) {
      const s = netErrorText(k, lang);
      assert.ok(s.length > 10);
      assert.doesNotMatch(s, jargon, `${lang}.${k}: ${s}`);
    }
    assert.notEqual(netErrorText(k, 'de'), netErrorText(k, 'en'));
  }
});

test('v2-Helfer für Formate, Bot, Uhr, Draft, Analyse & Puzzles funktionieren in DE und EN', () => {
  for (const fmt of ['mirror', 'draft', 'free'] as GameFormat[]) {
    assert.ok(formatName(fmt, 'de').length > 2);
    assert.ok(formatName(fmt, 'en').length > 2);
    assert.ok(formatDesc(fmt, 'de').length > 10);
    assert.ok(formatDesc(fmt, 'en').length > 10);
  }
  for (const lvl of [1, 2, 3] as BotLevel[]) {
    assert.ok(botLevelName(lvl, 'de').length > 2);
    assert.ok(botLevelName(lvl, 'en').length > 2);
  }
  for (const tc of ['none', '2+1', '3+0', '3+2', '5+0', '5+3', '10+0', '10+5', '15+10', '30+0'] as TimeControlId[]) {
    assert.ok(timeControlName(tc, 'de').length > 0);
    assert.ok(timeControlName(tc, 'en').length > 0);
  }
  assert.equal(timeControlName('none', 'de'), 'Unbegrenzt');
  assert.equal(timeControlName('none', 'en'), 'Unlimited');
  assert.equal(timeControlName('2+1', 'de'), '2+1');
  assert.equal(timeControlName('30+0', 'en'), '30+0');

  for (const kind of ['blunder', 'mistake', 'turning'] as KeyMoment['kind'][]) {
    assert.ok(keyMomentLabel(kind, 'de').length > 3);
    assert.ok(keyMomentLabel(kind, 'en').length > 3);
  }

  assert.equal(accountAriaText('Anna', 1500, 'de'), 'Konto: Anna, Wertung 1500');
  assert.equal(accountAriaText('A$&', 1500, 'en'), 'Account: A$&, score 1500');
  assert.equal(forfeitCountdownText(45, 'de'), 'Gegner ist nicht verbunden und verliert in 45 s');
  assert.equal(forfeitCountdownText(45, 'en'), 'Opponent is not connected and loses in 45 s');
  assert.equal(forfeitSelfText(45, 'de'), 'Du warst lange weg. Kommt dein Gegner nicht zurück, verlierst du in 45 s');
  assert.equal(forfeitSelfText(45, 'en'), 'You were away for a long time. If your opponent doesn’t come back, you lose in 45 s');
  assert.equal(evoChargingText(2, 4, 'de'), 'Am weitesten geladen: 2/4 · lädt in der Gegnerhälfte, durch Schlagen oder Schach');
  assert.equal(evoChargingText(2, 4, 'en'), 'Furthest charged: 2/4 · charges in the enemy half, by capturing or giving check');
  assert.equal(draftRemainingPicksText(1, 'de'), 'noch 1 Wahl');
  assert.equal(draftRemainingPicksText(2, 'de'), 'noch 2 Wahlen');
  assert.equal(draftRemainingPicksText(1, 'en'), '1 pick left');
  assert.equal(draftRemainingPicksText(2, 'en'), '2 picks left');
  assert.equal(draftStepOfText(3, 8), '3 / 8');
  assert.equal(draftStepSentence('ban', 'Weiß', 'de'), 'Weiß sperrt eine Karte: Sie ist für beide raus.');
  assert.equal(draftStepSentence('pick', 'Anna', 'en'), 'Anna picks a card for an empty slot.');
  assert.equal(presetLine('balanced', { evo: 'n', hero: 'b', champ: 'k' }, 'de'),
    `${evoCopy('n', 'de')!.name} · ${heroCopy('b', 'de')!.name} · ${champCopy('k', 'de').name}: für jeden Spielstil`);
  for (const lang of ['de', 'en'] as Lang[]) {
    assert.ok(presetLine('classical', NONE, lang).length > 0);
    assert.ok(!presetLine('classical', NONE, lang).includes(':'));
  }
  assert.equal(puzzleProgressText(4, 10, 'de'), '4 von 10 gelöst');
  assert.equal(puzzleProgressText(4, 10, 'en'), '4 of 10 solved');
});

// Glossar: Die _Avoid_-Wörter aus GLOSSARY.md dürfen in keinem sichtbaren Text stehen (Wörterbuch, Karten-, Rätsel-,
// Kurs-, Kampagnen-, Bot- und Erfolgstexte, beide Sprachen). Geprüft wird als ganzes Wort ohne Groß-/Kleinschreibung.
// Ausnahme nur im Englischen: „Room“ und „Lobby“ sind dort die richtigen Wörter für Raum bzw. den Bildschirm vor dem Start.
test('Sichtbare Texte enthalten keine _Avoid_-Wörter aus dem Glossar', () => {
  const avoid = readFileSync(new URL('../GLOSSARY.md', import.meta.url), 'utf8')
    .split('\n').filter((l) => l.startsWith('_Avoid_:'))
    .flatMap((l) => l.slice(8).replace(/\([^)]*\)/g, '').split(','))
    .map((w) => w.trim()).filter(Boolean);
  assert.ok(avoid.includes('Elo') && avoid.includes('Kampfladung'), 'Glossar nicht gelesen');
  const EN_OK = new Set(['Room', 'Lobby']);

  const texts: Record<Lang, string[]> = { de: [], en: [] };
  const localized = (x: unknown): void => {
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    if (typeof o.de === 'string' && typeof o.en === 'string') { texts.de.push(o.de); texts.en.push(o.en); return; }
    Object.values(o).forEach(localized);
  };
  localized(PUZZLES); localized(BASICS); localized(CHAPTERS); localized(BOTS.map((b) => b.style));
  for (const lang of ['de', 'en'] as Lang[]) {
    texts[lang].push(...Object.values(DICT[lang]));
    for (const k of ['p', 'n', 'b', 'r'] as Kind[]) texts[lang].push(...Object.values(evoCopy(k, lang)!), ...Object.values(heroCopy(k, lang)!));
    for (const k of ['k', 'q'] as const) texts[lang].push(...Object.values(champCopy(k, lang)));
    for (const id of ACHIEVEMENTS) texts[lang].push(...Object.values(achCopy(id, lang)));
  }
  // Namen und Kurzsätze der Spiellogik (deutsch)
  texts.de.push(...[...Object.values(EVOS), ...Object.values(HEROES), ...Object.values(CHAMPS)].flatMap((c) => [c!.name, c!.gist.de]));

  const hits: string[] = [];
  for (const lang of ['de', 'en'] as Lang[]) {
    assert.ok(texts[lang].length > 500, 'zu wenige Texte gesammelt');
    for (const word of avoid) {
      if (lang === 'en' && EN_OK.has(word)) continue;
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(/[-\s]/g, '[-\\s]?')}(?![\\p{L}\\p{N}])`, 'iu');
      for (const s of texts[lang]) if (re.test(s)) hits.push(`„${word}“ in ${lang}: ${s}`);
    }
  }
  assert.deepEqual(hits, []);
});

test('Ladung im Singular bei 1 (Befund K9: „1 Ladungen“)', () => {
  assert.equal(evoMetaText('Bauer', 1, 'de'), 'Bauer · 1 Ladung');
  assert.equal(evoMetaText('Springer', 4, 'de'), 'Springer · 4 Ladungen');
  assert.equal(evoMetaText('Pawn', 1, 'en'), 'Pawn · 1 charge');
  assert.equal(evoProgressText(0, 2, 1, 'de'), '0 von 2 entwickelt · 1 Ladung');
  assert.equal(evoProgressText(0, 2, 3, 'en'), '0 of 2 evolved · 3 charges');
});

test('Zuschauerzahl steht bei 1 im Singular', () => {
  assert.equal(watchersText(1, 'de'), '1 schaut zu');
  assert.equal(watchersText(2, 'de'), '2 schauen zu');
  assert.equal(watchersText(1, 'en'), '1 watching');
  assert.equal(watchersText(2, 'en'), '2 watching');
});

// Englisch darf nicht versehentlich den deutschen Text tragen (z. B. stand „Kartenkurs“ als Titel im englischen Kartenkurs).
// Erlaubt sind nur Namen und Wörter, die in beiden Sprachen gleich sind.
test('EN-Texte sind übersetzt (gleich wie DE nur bei Namen und gleichen Wörtern)', () => {
  const same = new Set(['brand', 'title', 'hubOptional', 'homeChampPlural', 'formatLabel', 'startPos960', 'modeRushTitle', 'rushTitle', 'rushStart',
    'slotEvo', 'slotChamp', 'settingVibrate', 'anaCardChamp', 'anaCardEvo']);
  const de = DICT.de as Record<string, string>, en = DICT.en as Record<string, string>;
  const bad = Object.keys(de).filter((k) => !same.has(k) && de[k] === en[k] && /[a-zäöüß]{4,}/i.test(de[k]));
  assert.deepEqual(bad, []);
  assert.equal(DICT.en.tutorialTitle, 'Card course');
});

test('Regeltext nennt totes Material und was die 50-Züge-Zählung neu beginnt', () => {
  assert.match(DICT.de.rulesIntro, /höchstens einem Läufer oder einem Springer ohne die Evolution „Wilder Sprung“/);
  assert.match(DICT.de.rulesIntro, /nach Bauernzug, Schlagzug oder Held neu.*Champion-Einsatz ohne Schlag/);
  assert.match(DICT.en.rulesIntro, /at most one Bishop or one Knight without the Wild Leap Evolution/);
  assert.match(DICT.de.rulesIntro, /König und Läufer gegen König und Läufer auf gleicher Feldfarbe.*Evolution „Farbwechsler“/);
  assert.match(DICT.en.rulesIntro, /King and Bishop against King and Bishop on the same square color.*Colorchanger Evolution/);
  assert.match(DICT.en.rulesIntro, /restarts after a pawn move, a capture or a Hero.*Champion ability without a capture/);
});

test('Schlüsselmoment und Marke nennen dieselbe Fehlerstufe gleich', () => {
  for (const lang of ['de', 'en'] as const) {
    assert.equal(keyMomentLabel('mistake', lang), DICT[lang].anaMistake);
    assert.equal(keyMomentLabel('blunder', lang), DICT[lang].anaBlunder);
  }
});

console.log(count + ' i18n-Tests bestanden');
