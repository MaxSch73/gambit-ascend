// Tests der Einführung (reine Funktionen): node --no-warnings tests/onboarding.test.ts
import assert from 'node:assert/strict';
import { FIRST_GAME, hintDue, isReturning, legacyReturning, sanitizeSeen, showFirstGameEnd } from '../src/lib/onboarding.ts';
import { BOTS } from '../src/lib/bots.ts';
import { dailyStatus } from '../src/lib/progress.ts';
import { rollLoadoutUnlike, rollMirrorLoadout } from '../src/lib/modes.ts';
import { sanitizeLoadout } from '../src/core/chess.ts';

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
check('Bildschirm nach der ersten Partie: nur nach der ersten, nur gegen Bot, nicht in der Kampagne', () => {
  const bot = { gamesStarted: 1, bot: true };
  assert.equal(showFirstGameEnd(bot), true);
  assert.equal(showFirstGameEnd({ ...bot, gamesStarted: 2 }), false);
  assert.equal(showFirstGameEnd({ ...bot, gamesStarted: 0 }), false);
  assert.equal(showFirstGameEnd({ ...bot, bot: false }), false);
  assert.equal(showFirstGameEnd({ ...bot, campaign: 0 }), false);
});
check('Hinweis: nur solange die Karte nicht eingesetzt wurde, Zurücksetzen stellt ihn wieder her', () => {
  assert.equal(hintDue([], 'hero', true), true);
  assert.equal(hintDue([], 'hero', false), false);
  assert.equal(hintDue(['hero'], 'hero', true), false);
  assert.equal(hintDue(['hero'], 'champ', true), true);
  assert.equal(hintDue([], 'hero', true), true); // nach dem Zurücksetzen (leere Liste)
});
check('Gesehene Hinweise: gültiger Wert, kaputte Werte bedeuten keine', () => {
  assert.deepEqual(sanitizeSeen({ v: 1, seen: ['hero', 'evo', 'x', 5, 'hero'] }), ['evo', 'hero']);
  for (const raw of [null, undefined, 5, 'x', [], {}, { v: 2, seen: ['hero'] }, { v: 1 }, { v: 1, seen: 'hero' }]) assert.deepEqual(sanitizeSeen(raw), [], JSON.stringify(raw));
});
check('Tagesrätsel: ohne Speicher offen, Serie 0', () => {
  assert.deepEqual(dailyStatus(new Date(2026, 11, 2)), { open: true, streak: 0 });
});

check('Erste Partie: Pips Zufallskarten nie gleich den eigenen, immer gültig, sonst zufällig (#99)', () => {
  const mine = FIRST_GAME.loadout;
  const seen = new Set<string>();
  const all = new Set<string>(); // alle Auswahlen des einfachen Würfels
  let collisions = 0; // Seeds, bei denen der einfache Würfel genau die eigenen Karten träfe
  for (let i = 0; i < 2000; i++) {
    const seed = 'seed-' + i;
    const r = rollMirrorLoadout(seed);
    all.add(JSON.stringify(r));
    if (r.evo === mine.evo && r.hero === mine.hero && r.champ === mine.champ) collisions++;
    const lo = rollLoadoutUnlike(seed, mine);
    assert.notDeepEqual(lo, mine, seed);
    assert.deepEqual(sanitizeLoadout(lo), lo, seed);
    seen.add(JSON.stringify(lo));
  }
  assert.ok(collisions > 0, 'kein Seed trifft die eigenen Karten, Test prüft nichts');
  assert.equal(seen.size, all.size - 1, 'alle übrigen Auswahlen kommen vor');
});

console.log(`\n${count} Prüfungen ok`);
