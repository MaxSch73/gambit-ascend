// Eindeutige Texte und Bezeichnungen: node --no-warnings tests/texts.test.ts
import assert from 'node:assert/strict';
import { botById } from '../src/lib/bots.ts';
import { campaignUnlockText, resultTitle, t } from '../src/lib/i18n.ts';
import { seatNames } from '../src/lib/modes.ts';
import { pieceCounters, type PieceStatus } from '../src/lib/ui.ts';

const test = (name: string, fn: () => void) => { fn(); console.log('ok', name); };

test('Ergebnis spricht den Sieger am Gerät mit „Du“ an', () => {
  const names = { w: 'Spieler', b: 'Pip' };
  assert.equal(resultTitle('w', 'w', names, 'de'), 'Du gewinnst');
  assert.equal(resultTitle('w', 'w', names, 'en'), 'You win');
  assert.equal(resultTitle('b', 'w', names, 'de'), 'Pip gewinnt');
  assert.equal(resultTitle('w', null, names, 'de'), 'Spieler gewinnt');
  assert.equal(resultTitle(null, 'w', names, 'de'), t('de').draw);
});

test('Ohne Namen heißen die Seiten beim Abwechselnd-Wählen nach ihrer Farbe', () => {
  const colors = { w: 'Weiß', b: 'Schwarz' };
  const unnamed = ['Spieler', 'Player'];
  assert.deepEqual(seatNames('b', 'Spieler', 'Spieler', unnamed, colors), colors);
  assert.deepEqual(seatNames('w', 'Spieler', 'Player', unnamed, colors), colors, 'auch mit zwei Sprachen');
  assert.deepEqual(seatNames('w', 'Alex', 'Alex', unnamed, colors), colors, 'gleiche Namen');
  assert.deepEqual(seatNames('b', 'Alex', 'Spieler', unnamed, colors), { w: 'Spieler', b: 'Alex' });
});

test('Eine versteinerte Figur zeigt nur den Zähler der Versteinerung', () => {
  const st: PieceStatus = { champ: { ready: false, wait: 4 }, shield: 2, frozen: 3, kingOnly: 1 };
  assert.deepEqual(pieceCounters(st), { frozen: 3 });
  assert.deepEqual(pieceCounters({ ...st, frozen: 0 }), { champ: 4, shield: 2, kingOnly: 1 });
  assert.deepEqual(pieceCounters({ champ: { ready: true, wait: 0 }, shield: 0, frozen: 0 }), {});
});

test('Kasimir und Kampagne ohne die beanstandeten Sätze', () => {
  assert.equal(botById('kasimir').style.en, 'Races to charge his pieces and evolve them.');
  assert.equal(botById('kasimir').style.de, 'Lädt seine Figuren so schnell wie möglich auf und entwickelt sie.');
  assert.equal(campaignUnlockText(2, 'en'), 'Win chapter 2 to unlock the next one.');
  assert.equal(campaignUnlockText(2, 'de'), 'Gewinne Kapitel 2, um das nächste freizuschalten.');
});
