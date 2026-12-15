// Tests der Einführung (reine Funktionen): node --no-warnings tests/onboarding.test.ts
import assert from 'node:assert/strict';
import { LEVEL_BOT, LEVELS, askLevel, freshOnboarding, isComplete, sanitizeOnboarding } from '../src/lib/onboarding.ts';
import { BOTS } from '../src/lib/bots.ts';
import { dailyStatus } from '../src/lib/progress.ts';

let count = 0;
const check = (name: string, fn: () => void) => { fn(); count++; console.log('ok ' + name); };

check('Kaputte, fremde und falsche Werte werden zu "neu"', () => {
  for (const raw of [null, undefined, 5, 'x', [], {}, { v: 2, level: 'neu' }, { v: '1' }]) assert.deepEqual(sanitizeOnboarding(raw), freshOnboarding());
});
check('Gültiger Stand bleibt, Unbekanntes fliegt raus', () => {
  const o = sanitizeOnboarding({ v: 1, level: 'regeln', steps: { tutorial: true, game: 'ja', campaign: false, evil: true }, skipped: true, extra: 1 });
  assert.deepEqual(o, { v: 1, level: 'regeln', steps: { tutorial: true, game: false, campaign: false }, skipped: true, done: false });
  assert.equal(sanitizeOnboarding({ v: 1, level: 'quatsch' }).level, null);
});
check('Fertig nur mit Stärke und allen Schritten (gespeichertes done zählt nicht)', () => {
  const all = { v: 1, level: 'neu', steps: { tutorial: true, game: true, campaign: true }, done: false };
  assert.equal(sanitizeOnboarding(all).done, true);
  assert.equal(sanitizeOnboarding({ ...all, level: null, done: true }).done, false);
  assert.equal(isComplete(freshOnboarding()), false);
});
check('Jede Spielstärke wählt einen echten Bot vor', () => {
  for (const l of LEVELS) assert.ok(BOTS.some((b) => b.id === LEVEL_BOT[l]), l);
  assert.deepEqual(LEVEL_BOT, { neu: 'pip', regeln: 'ludo', erfahren: 'kasimir' });
});
check('Frage nach der Spielstärke nur beim ersten Besuch: ohne Wahl und nicht übersprungen', () => {
  assert.equal(askLevel(freshOnboarding()), true);
  for (const l of LEVELS) assert.equal(askLevel({ ...freshOnboarding(), level: l }), false, l);
  assert.equal(askLevel({ ...freshOnboarding(), skipped: true }), false);
  assert.equal(askLevel(sanitizeOnboarding({ v: 1, level: 'quatsch' })), true);
});
check('Tagesrätsel: ohne Speicher offen, Serie 0', () => {
  assert.deepEqual(dailyStatus(new Date(2026, 11, 2)), { open: true, streak: 0 });
});

console.log(`\n${count} Prüfungen ok`);
