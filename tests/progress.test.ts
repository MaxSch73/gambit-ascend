// Lernfortschritt: eine Zählweise, Reihenfolge, Speichern und atomares Verbuchen. Aufruf: node --no-warnings tests/progress.test.ts
import assert from 'node:assert/strict';
import {
  nextTask,
  BASICS_KEY, CAMPAIGN_KEY, DAILY_KEY, GAMES_KEY, PUZZLES_KEY, RUSH_KEY,
  dailyStatus, isTutorialComplete, isVeteran, learnProgress, nextStreak, progressInput,
  readBasicsSolved, readCampaignDone, readDaily, readGamesStarted, readPuzzleCount, readRushBest, readSolved,
  recordCampaignWin, recordGameStarted, recordPuzzleSolved, recordRushBest, syncProgress,
} from '../src/lib/progress.ts';
import { ACH_KEY, readAch } from '../src/lib/achievements.ts';
import { isUnlocked, rewardsFor } from '../src/lib/rewards.ts';
import { BASICS_TASKS } from '../src/lib/basics.ts';
import { PUZZLES, TUTORIAL_PUZZLES, dayNumber } from '../src/lib/puzzles.ts';
import { CHAPTERS, chapterAfter, offerSaveProgress, visibleChapters } from '../src/lib/campaign.ts';

function memStorage() {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, String(v)); },
    removeItem: (k: string) => { m.delete(k); },
    clear: () => { m.clear(); },
  } as Storage;
}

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

// Wer die Kampagne gewonnen hat, ist kein Anfänger mehr: kein Grundkurs-Vorschlag
assert.notEqual(learnProgress([], [], CHAPTERS.length).next, 'basics');
assert.equal(learnProgress([], [], CHAPTERS.length - 1).next, fresh.next);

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

// Speicher-Stand-In (local-substitutable): Lesen, Bereinigen, atomares Verbuchen und Abgleich
const prevLs = globalThis.localStorage;
try {
  globalThis.localStorage = memStorage();

  // Kaputte oder fremde Werte werden beim Lesen bereinigt
  localStorage.setItem(PUZZLES_KEY, JSON.stringify([PUZZLES[0].id, PUZZLES[0].id, 'fremd', 42]));
  localStorage.setItem(BASICS_KEY, JSON.stringify(['fremd', BASICS_TASKS[0].id]));
  localStorage.setItem(DAILY_KEY, JSON.stringify({ day: 'kaputt', streak: 3 }));
  localStorage.setItem(RUSH_KEY, JSON.stringify(-5));
  localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(999));
  localStorage.setItem(GAMES_KEY, 'nan');

  assert.deepEqual(readSolved(), [PUZZLES[0].id]);
  assert.equal(readPuzzleCount(), 1);
  assert.deepEqual(readBasicsSolved(), [BASICS_TASKS[0].id]);
  assert.equal(readDaily(), null);
  assert.equal(readRushBest(), 0);
  assert.equal(readCampaignDone(), CHAPTERS.length, 'überzählige Kapitelzahl wird auf CHAPTERS.length gedeckelt');
  assert.equal(readGamesStarted(), 0);

  // Stand aus einem früheren Rätselpool: unbekannte Kennungen fallen weg, die Serie läuft mit neuen Rätseln weiter
  localStorage.clear();
  localStorage.setItem(PUZZLES_KEY, JSON.stringify([PUZZLES[0].id, 'gen-3']));
  localStorage.setItem(DAILY_KEY, JSON.stringify({ day: dayNumber(new Date('2026-12-09T12:00:00Z')), streak: 4 }));
  const next = recordPuzzleSolved('daily', 'pos-neu', { now: new Date('2026-12-10T12:00:00Z') });
  assert.equal(next.daily?.streak, 5);
  assert.deepEqual(next.solved, [PUZZLES[0].id]);

  // Frischer Speicher für Durchlauf: Lösen → Zähler, Tagesserie, Kartenkurs-Schritt und Erfolge
  localStorage.clear();
  assert.equal(isVeteran(false), false);
  assert.equal(isVeteran(true), true);

  // Partiezähler zählt gestartete Partien und liefert den Stand davor
  assert.equal(recordGameStarted(), 0);
  assert.equal(recordGameStarted(), 1);
  assert.equal(readGamesStarted(), 2);

  // Rush-Rekord speichert nur Verbesserungen
  assert.equal(recordRushBest(5).best, 5);
  assert.equal(recordRushBest(3).best, 5);
  assert.equal(recordRushBest(9).best, 9);

  // Belohnungen: ohne Erfolg gesperrt, der Rush-Rekord von 10 schaltet genau einmal frei; das Übrige ist immer frei
  assert.ok(!isUnlocked('rhosgfx', readAch()), '9 gelöste Rätsel reichen nicht');
  assert.deepEqual(recordRushBest(10).freshAch, ['rush']);
  assert.deepEqual(recordRushBest(12).freshAch, []);
  assert.ok(isUnlocked('rhosgfx', readAch()));
  assert.ok(!isUnlocked('fantasy', readAch()) && !isUnlocked('sea', readAch()));
  for (const id of ['merida', 'chessnut', 'cburnett', 'walnut', 'slate', 'tournament']) assert.ok(isUnlocked(id, { earned: {}, used: [] }), id);

  // Kartenkurs komplett lösen löst den Einführungsschritt atomar aus
  let lastCount = 0;
  let tutDone = 0;
  for (const p of TUTORIAL_PUZZLES) {
    recordPuzzleSolved('tutorial', p.id, {
      onSolvedCount: (n) => (lastCount = n),
      onTutorialDone: () => (tutDone += 1),
    });
  }
  assert.equal(lastCount, TUTORIAL_PUZZLES.length);
  assert.equal(tutDone, 1, 'Kartenkurs-Schritt genau beim letzten Rätsel erreicht');
  assert.equal(isTutorialComplete(), true);
  assert.equal(isVeteran(false), true);

  // 3-Tage-Serie im Tagesrätsel vergibt den Erfolg daily3 atomar
  const d1 = new Date('2026-12-10T12:00:00Z');
  const d2 = new Date('2026-12-11T12:00:00Z');
  const d3 = new Date('2026-12-12T12:00:00Z');
  assert.equal(nextStreak(null, 10).streak, 1);
  recordPuzzleSolved('daily', PUZZLES[0].id, { now: d1 });
  recordPuzzleSolved('daily', PUZZLES[0].id, { now: d2 });
  const day3 = recordPuzzleSolved('daily', PUZZLES[0].id, { now: d3 });
  assert.equal(dailyStatus(d3).streak, 3);
  assert.equal(dailyStatus(d3).open, false);
  assert.ok(day3.freshAch.includes('daily3'));
  assert.ok(readAch().earned.daily3 !== undefined);

  // Grundkurs komplett → Erfolg basics
  let basicsFresh: string[] = [];
  for (const b of BASICS_TASKS) {
    const r = recordPuzzleSolved('basics', b.id, { now: d3 });
    basicsFresh.push(...r.freshAch);
  }
  assert.ok(basicsFresh.includes('basics'));
  assert.equal(progressInput(0, d3).basicsDone, true);

  // Kampagnen-Sieg bis zum letzten Kapitel
  assert.equal(recordCampaignWin(CHAPTERS.length - 1, 0), CHAPTERS.length);
  assert.equal(readCampaignDone(), CHAPTERS.length);

  // Ein früheres Kapitel wiederholen setzt den Stand nicht zurück
  assert.equal(recordCampaignWin(0, 5), 5);
  assert.equal(recordCampaignWin(0), CHAPTERS.length);
  assert.equal(readCampaignDone(), CHAPTERS.length);

  // Einmaliger Abgleich beim Start holt fehlende Fortschritts-Erfolge und Kartenkurs-Schritt für Altstände nach
  localStorage.removeItem(ACH_KEY);
  let syncedTut = 0;
  const synced = syncProgress({ now: d3, onTutorialDone: () => (syncedTut += 1) });
  assert.equal(syncedTut, 1);
  assert.ok(synced.earned.basics !== undefined);
  assert.ok(synced.earned.campaign !== undefined);
  assert.ok(synced.earned.daily3 !== undefined);
  // Kampagne und alter Rush-Rekord zählen nachträglich, auch für die Belohnung
  assert.ok(isUnlocked('fantasy', synced) && isUnlocked('rhosgfx', synced));
  assert.ok(!isUnlocked('sea', synced), 'drei Tage Serie reichen nicht für das Brett');
  assert.deepEqual(rewardsFor(['firstWin', 'daily7', 'campaign']), ['fantasy', 'sea']);
} finally {
  globalThis.localStorage = prevLs;
}

// Nächste Aufgabe oder Abschluss
{
  const ids = ['a', 'b', 'c'];
  assert.equal(nextTask(ids, ['a', 'b', 'c'], 2, 'course'), 'done', 'letzte gelöst: Abschluss');
  assert.equal(nextTask(ids, ['b', 'c'], 2, 'course'), 0, 'Lücke vorn: dorthin springen');
  assert.equal(nextTask(ids, ['a'], 0, 'course'), 1, 'nächste ungelöste danach');
  assert.equal(nextTask(ids, ['a', 'b'], 0, 'course'), 2, 'gelöste überspringen');
  assert.equal(nextTask(ids, ['b', 'c'], 0, 'course'), 0, 'einzige offene (übersprungen): bleibt');
  assert.equal(nextTask(ids, [], 0, 'replay'), 1, 'Wiederholung: der Reihe nach');
  assert.equal(nextTask(ids, ['a', 'b', 'c'], 2, 'replay'), 'done', 'Wiederholung endet im Abschluss');
  assert.equal(nextTask(ids, ['a', 'b', 'c'], 2, 'loop'), 0, 'Alle Rätsel: rundum, kein Abschluss');
  assert.equal(nextTask(ids, ['a', 'b'], 0, 'loop'), 2, 'Alle Rätsel: ungelöste zuerst');
}

{
  const n = CHAPTERS.length;
  assert.equal(chapterAfter(0, true, n), 1, 'Sieg: nächstes Kapitel');
  assert.equal(chapterAfter(n - 2, true, n), n - 1);
  assert.equal(chapterAfter(n - 1, true, n), 'done', 'Sieg im letzten Kapitel: Abschluss statt neuer Partie');
  assert.equal(chapterAfter(n - 1, false, n), n - 1, 'Niederlage im letzten Kapitel: nochmal');
  assert.equal(chapterAfter(2, false, n), 2);
}

// „Fortschritt sichern“ nur nach dem ersten Sieg in Kapitel 1 (Kapitelstand vor der Partie)
{
  assert.equal(offerSaveProgress(0, true, 0), true, 'erster Sieg in Kapitel 1');
  assert.equal(offerSaveProgress(0, true, 1), false, 'Wiederholung nach bereits gewonnenem Kapitel 1');
  assert.equal(offerSaveProgress(0, true, CHAPTERS.length), false, 'Wiederholung nach ganzer Kampagne');
  assert.equal(offerSaveProgress(0, false, 0), false, 'Niederlage');
  assert.equal(offerSaveProgress(0, true, undefined), false, 'Stand vor der Partie unbekannt');
  assert.equal(offerSaveProgress(1, true, 1), false, 'erster Sieg in Kapitel 2');
  assert.equal(offerSaveProgress(undefined, true, 0), false, 'keine Kampagnen-Partie');
}

console.log('progress ok');
