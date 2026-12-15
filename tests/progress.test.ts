// Lernfortschritt: eine Zählweise, Reihenfolge und nächster Schritt. Aufruf: node --no-warnings tests/progress.test.ts
import assert from 'node:assert/strict';
import { learnProgress } from '../src/lib/progress.ts';
import { BASICS_TASKS } from '../src/lib/basics.ts';
import { PUZZLES, TUTORIAL_PUZZLES } from '../src/lib/puzzles.ts';
import { CHAPTERS, visibleChapters } from '../src/lib/campaign.ts';

const fresh = learnProgress([], [], 0);
assert.equal(fresh.tutorial.total, TUTORIAL_PUZZLES.length);
assert.equal(fresh.puzzles.total, PUZZLES.length);
assert.equal(fresh.campaign.total, CHAPTERS.length);
assert.equal(fresh.basics.total, BASICS_TASKS.length);
// ohne Grundkurs-Inhalt beginnt der Pfad beim Tutorial, sonst beim Grundkurs
assert.equal(fresh.next, BASICS_TASKS.length ? 'basics' : 'tutorial');

const all = learnProgress(PUZZLES.map((p) => p.id), BASICS_TASKS.map((p) => p.id), 99);
assert.equal(all.next, null);
assert.equal(all.campaign.done, CHAPTERS.length, 'Kampagne wird gedeckelt');

const tut = learnProgress(TUTORIAL_PUZZLES.map((p) => p.id), BASICS_TASKS.map((p) => p.id), 0);
assert.equal(tut.tutorial.done, tut.tutorial.total);
assert.equal(tut.next, 'campaign');
assert.equal(learnProgress([], [], -3).campaign.done, 0);
assert.equal(learnProgress(['unbekannt'], ['x'], 0).puzzles.done, 0, 'fremde ids zählen nicht');

// Kampagne: freigeschaltete Kapitel, das nächste gesperrte, der Rest
assert.deepEqual(visibleChapters(0, 8), { open: 1, next: 1, more: 6 });
assert.deepEqual(visibleChapters(3, 8), { open: 4, next: 4, more: 3 });
assert.deepEqual(visibleChapters(6, 8), { open: 7, next: 7, more: 0 });
assert.deepEqual(visibleChapters(7, 8), { open: 8, next: null, more: 0 });
assert.deepEqual(visibleChapters(8, 8), { open: 8, next: null, more: 0 }, 'alle gewonnen');
assert.deepEqual(visibleChapters(-2, 8), { open: 1, next: 1, more: 6 });
console.log('progress ok');
