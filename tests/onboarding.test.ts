// Tests der Einführung (reine Funktionen): node --no-warnings tests/onboarding.test.ts
import assert from 'node:assert/strict';
import { FIRST_GAME, hintDue, isReturning, knowGameHints, legacyReturning, nextBot, sanitizeSeen, showFirstGameEnd } from '../src/lib/onboarding.ts';
import { BOTS } from '../src/lib/bots.ts';
import { rollLoadoutUnlike } from '../src/lib/modes.ts';
import { sanitizeLoadout } from '../src/core/chess.ts';
import { dailyStatus } from '../src/lib/progress.ts';

let count = 0;
const check = (name: string, fn: () => void) => { fn(); count++; console.log('ok ' + name); };
const fresh = { gamesStarted: 0, veteran: false, stored: null };

check('Frischer Speicher: neu', () => assert.equal(isReturning(fresh), false));
check('Nach einer begonnenen Partie (auch abgebrochen): wiederkehrend', () => assert.equal(isReturning({ ...fresh, gamesStarted: 1 }), true));
check('Veteran: wiederkehrend', () => assert.equal(isReturning({ ...fresh, veteran: true }), true));
check('Alter Einführungswert mit erledigten Schritten, Spielstärke oder übersprungen: wiederkehrend', () => {
  const base = { v: 1, level: null, steps: { tutorial: false, game: false, campaign: false }, skipped: false };
  assert.equal(isReturning({ ...fresh, stored: { ...base, steps: { ...base.steps, game: true } } }), true);
  assert.equal(isReturning({ ...fresh, stored: { ...base, level: 'regeln' } }), true);
  assert.equal(isReturning({ ...fresh, stored: { ...base, skipped: true } }), true);
  assert.equal(isReturning({ ...fresh, stored: base }), false);
});
check('Kaputte oder fremde Werte: neu', () => {
  for (const raw of [null, undefined, 5, 'x', [], {}, { v: 2, skipped: true }, { v: '1', skipped: true }, { v: 1, level: 'quatsch', steps: { game: 'ja', evil: true }, skipped: 'ja' }]) assert.equal(legacyReturning(raw), false, JSON.stringify(raw));
});
check('Erste Partie: Pip, Veteran, Seher, Monarch', () => {
  assert.ok(BOTS.some((b) => b.id === FIRST_GAME.bot));
  assert.deepEqual(FIRST_GAME, { bot: 'pip', loadout: { evo: 'p', hero: 'b', champ: 'k' } });
});
check('Erste Partie: Pips Zufallskarten gleichen nie den eigenen (keine Spiegelpartie), bleiben gültig und zufällig', () => {
  const mine = FIRST_GAME.loadout;
  const combos = new Set<string>();
  for (let i = 0; i < 500; i++) {
    const pip = rollLoadoutUnlike('seed-' + i, mine);
    assert.notDeepEqual(pip, mine, 'seed-' + i);
    assert.deepEqual(sanitizeLoadout(pip), pip, 'seed-' + i);
    combos.add(`${pip.evo}${pip.hero}${pip.champ}`);
  }
  assert.equal(combos.size, 23); // alle 24 Spiegel-Auswahlen außer der eigenen
});
check('Bildschirm nach der ersten Partie: nur nach der ersten, nur gegen Bot, nicht in der Kampagne', () => {
  const bot = { gamesStarted: 1, bot: true };
  assert.equal(showFirstGameEnd(bot), true);
  assert.equal(showFirstGameEnd({ ...bot, gamesStarted: 2 }), false);
  assert.equal(showFirstGameEnd({ ...bot, gamesStarted: 0 }), false);
  assert.equal(showFirstGameEnd({ ...bot, bot: false }), false);
  assert.equal(showFirstGameEnd({ ...bot, campaign: 0 }), false);
});
check('Nochmal nach der ersten Partie: nach einem Sieg über Pip kommt Ludo, sonst wieder Pip; wer stärker begonnen hat, bleibt beim Gegner', () => {
  assert.equal(nextBot('pip', true), 'ludo');
  assert.equal(nextBot('pip', false), 'pip');
  assert.equal(nextBot('wilma', true), 'wilma');
  assert.equal(nextBot('wilma', false), 'wilma');
});
check('Hinweis: nur solange die Karte nicht eingesetzt wurde, Zurücksetzen stellt ihn wieder her', () => {
  assert.equal(hintDue([], 'hero', true), true);
  assert.equal(hintDue([], 'hero', false), false);
  assert.equal(hintDue(['hero'], 'hero', true), false);
  assert.equal(hintDue(['hero'], 'champ', true), true);
  assert.equal(hintDue([], 'hero', true), true); // nach dem Zurücksetzen (leere Liste)
});
check('„Ich kenne das Spiel schon“: alle Kartenarten gesehen, kein Hinweis fällig; Zurücksetzen macht jede bereite wieder fällig', () => {
  const stored = knowGameHints();
  assert.deepEqual(stored, { v: 1, seen: ['evo', 'hero', 'champ'] });
  assert.deepEqual(sanitizeSeen(JSON.parse(JSON.stringify(stored))), ['evo', 'hero', 'champ']); // übersteht Speichern und Lesen
  for (const slot of ['evo', 'hero', 'champ'] as const) {
    assert.equal(hintDue(stored.seen, slot, true), false, slot);
    assert.equal(hintDue([], slot, true), true, slot); // resetHints setzt die Liste leer
  }
});
check('Gesehene Hinweise: gültiger Wert, kaputte Werte bedeuten keine', () => {
  assert.deepEqual(sanitizeSeen({ v: 1, seen: ['hero', 'evo', 'x', 5, 'hero'] }), ['evo', 'hero']);
  for (const raw of [null, undefined, 5, 'x', [], {}, { v: 2, seen: ['hero'] }, { v: 1 }, { v: 1, seen: 'hero' }]) assert.deepEqual(sanitizeSeen(raw), [], JSON.stringify(raw));
});
check('Tagesrätsel: ohne Speicher offen, Serie 0', () => {
  assert.deepEqual(dailyStatus(new Date(2026, 11, 2)), { open: true, streak: 0 });
});

console.log(`\n${count} Prüfungen ok`);
