// Lernfortschritt und Gerätestände: alleiniger Besitzer für Lesen, Bereinigen und Verbuchen.
// Kein Svelte (ADR 0002): reaktive Zähler und Einführungsschritte laufen über optionale Rückrufe.
import { ACH_KEY, readAch, updateAch, type AchId, type AchInput, type AchState } from './achievements.ts';
import { BASICS_KEY, BASICS_TASKS } from './basics.ts';
import { CHAPTERS, sanitizeProgress } from './campaign.ts';
import { PUZZLES, TUTORIAL_PUZZLES, dayNumber } from './puzzles.ts';
import { readJson, readText, writeJson, writeText } from './storage.ts';

export { BASICS_KEY };
export const PUZZLES_KEY = 's27:puzzles';
export const DAILY_KEY = 's27:daily';
export const RUSH_KEY = 's27:rushBest';
export const CAMPAIGN_KEY = 's27:campaign';
export const GAMES_KEY = 's27:games';

export type Daily = { day: number; streak: number };
export type LearnId = 'basics' | 'tutorial' | 'campaign' | 'puzzles';
export type Count = { done: number; total: number };
export type SolveMode = 'all' | 'tutorial' | 'daily' | 'basics';

const PUZZLE_IDS = new Set(PUZZLES.map((p) => p.id));
const BASICS_IDS = new Set(BASICS_TASKS.map((p) => p.id));

const sanitizeIds = (valid: ReadonlySet<string>) => (raw: unknown): string[] =>
  Array.isArray(raw) ? [...new Set(raw.filter((x): x is string => typeof x === 'string' && valid.has(x)))] : [];

const sanitizeDaily = (r: unknown): Daily | null => {
  const o = r as Partial<Daily> | null;
  return o && Number.isInteger(o.day) && Number.isInteger(o.streak) && (o.streak as number) >= 0 ? (o as Daily) : null;
};

/** Gelöste Karten-Rätsel (gegen die bekannten IDs geprüft). */
export const readSolved = (): string[] => readJson<string[]>(PUZZLES_KEY, [], sanitizeIds(PUZZLE_IDS));
export const readPuzzleCount = (): number => readSolved().length;

/** Gelöste Grundkurs-Aufgaben (gegen die bekannten IDs geprüft). */
export const readBasicsSolved = (): string[] => readJson<string[]>(BASICS_KEY, [], sanitizeIds(BASICS_IDS));

/** Freigeschaltete Kampagnen-Kapitel (`0..CHAPTERS.length`). */
export const readCampaignDone = (): number => readJson<number>(CAMPAIGN_KEY, 0, sanitizeProgress);

/** Tagesrätsel-Rohstand oder null bei kaputtem Inhalt. */
export const readDaily = (): Daily | null => readJson<Daily | null>(DAILY_KEY, null, sanitizeDaily);

/** Bestleistung im Puzzle-Rush. */
export const readRushBest = (): number => readJson<number>(RUSH_KEY, 0, (r) => (typeof r === 'number' && Number.isFinite(r) && r >= 0 ? Math.floor(r) : 0));

/** Bisher gestartete echte Partien auf diesem Gerät (steuert den Puls am Punkt „bereit“ in den ersten zwei Partien). */
export const readGamesStarted = (): number => {
  const n = Number(readText(GAMES_KEY, '0'));
  return Number.isInteger(n) && n > 0 ? n : 0;
};

/** Echte Partie gestartet: erhöht `s27:games` um 1 und liefert den Stand *davor*. */
export function recordGameStarted(): number {
  const before = readGamesStarted();
  writeText(GAMES_KEY, String(before + 1));
  return before;
}

/** Serie: gestern gelöst → +1, heute schon gelöst → unverändert, sonst Neustart bei 1. */
export function nextStreak(prev: Daily | null, today: number): Daily {
  if (prev && prev.day === today) return prev;
  return { day: today, streak: prev && prev.day === today - 1 ? prev.streak + 1 : 1 };
}

/** Tagesrätsel: heute noch offen? Serie nur, solange sie gestern oder heute zuletzt gelöst wurde. */
export function dailyStatus(now = new Date()): { open: boolean; streak: number } {
  const today = dayNumber(now);
  const d = readDaily();
  return { open: d?.day !== today, streak: d && d.day >= today - 1 ? d.streak : 0 };
}

/** Sind alle Aufgaben des Kartenkurses gelöst? */
export function isTutorialComplete(solved: readonly string[] = readSolved()): boolean {
  const s = new Set(solved);
  return TUTORIAL_PUZZLES.length > 0 && TUTORIAL_PUZZLES.every((p) => s.has(p.id));
}

/** Hat das Gerät schon Fortschritt (Rätsel, Kampagne oder Bot-Wertung)? Dann überspringt ein neuer Start die Einführung. */
export function isVeteran(botRatingStored: boolean): boolean {
  return readSolved().length > 0 || readCampaignDone() > 0 || botRatingStored;
}

/** Fortschritts-Eingabe für die Erfolge (Grundkurs, Kampagne, Tagesrätsel-Serie, Rush-Rekord). */
export function progressInput(campaignDone = readCampaignDone(), now = new Date()): Omit<AchInput, 'game'> {
  const solved = new Set(readBasicsSolved());
  return {
    basicsDone: BASICS_TASKS.length > 0 && BASICS_TASKS.every((t) => solved.has(t.id)),
    campaignDone: campaignDone >= CHAPTERS.length,
    dailyStreak: dailyStatus(now).streak,
    rushBest: readRushBest(),
  };
}

/** Fortschritts-Erfolge anhand des gespeicherten Stands abgleichen; schreibt nur bei neuen Erfolgen. */
function syncProgressAchievements(campaignDone: number, now: Date): { next: AchState; fresh: AchId[] } {
  const r = updateAch(readAch(), progressInput(campaignDone, now), dayNumber(now));
  if (r.fresh.length) writeJson(ACH_KEY, r.next);
  return r;
}

/** Einmaliger Abgleich beim Start für Geräte mit älterem Speicherstand (trägt Kartenkurs-Schritt und Fortschritts-Erfolge nach). */
export function syncProgress(opts: { campaignDone?: number; now?: Date; onTutorialDone?: () => void } = {}): AchState {
  const now = opts.now ?? new Date();
  const campaignDone = opts.campaignDone ?? readCampaignDone();
  if (isTutorialComplete()) opts.onTutorialDone?.();
  return syncProgressAchievements(campaignDone, now).next;
}

/** Bestleistung im Puzzle-Rush speichern, falls übertroffen; liefert den aktuellen Rekord und die damit neuen Erfolge. */
export function recordRushBest(score: number): { best: number; freshAch: AchId[] } {
  const cur = readRushBest();
  if (score <= cur) return { best: cur, freshAch: [] };
  writeJson(RUSH_KEY, score);
  return { best: score, freshAch: syncProgressAchievements(readCampaignDone(), new Date()).fresh };
}

/** Sieg in einem Kampagnen-Kapitel festhalten; liefert den neuen Kapitelstand (`0..CHAPTERS.length`). */
export function recordCampaignWin(chapterIdx: number, currentDone = readCampaignDone()): number {
  const done = sanitizeProgress(Math.max(currentDone, chapterIdx + 1));
  if (done !== currentDone) writeJson(CAMPAIGN_KEY, done);
  return done;
}

/** Gelöstes Rätsel atomar verbuchen: IDs, Tagesrätsel-Serie, Zähler-Rückruf, Kartenkurs-Schritt und Fortschritts-Erfolge. */
export function recordPuzzleSolved(
  mode: SolveMode,
  id: string,
  opts: {
    now?: Date;
    campaignDone?: number;
    onSolvedCount?: (count: number) => void;
    onTutorialDone?: () => void;
  } = {},
): { solved: string[]; daily: Daily | null; freshAch: AchId[] } {
  const now = opts.now ?? new Date();
  const today = dayNumber(now);
  let daily = readDaily();
  if (mode === 'daily') {
    daily = nextStreak(daily, today);
    writeJson(DAILY_KEY, daily);
  }
  const isBasics = mode === 'basics';
  const valid = isBasics ? BASICS_IDS : PUZZLE_IDS;
  const key = isBasics ? BASICS_KEY : PUZZLES_KEY;
  let solved = isBasics ? readBasicsSolved() : readSolved();
  if (valid.has(id) && !solved.includes(id)) {
    solved = [...solved, id];
    writeJson(key, solved);
  }
  if (!isBasics) {
    opts.onSolvedCount?.(solved.length);
    if (isTutorialComplete(solved)) opts.onTutorialDone?.();
  }
  const campaignDone = opts.campaignDone ?? readCampaignDone();
  const { fresh } = syncProgressAchievements(campaignDone, now);
  return { solved, daily, freshAch: fresh };
}

/** Einzige Zählweise für Lernen-Seite und Einführung. Kampagne = Zahl geschaffter Kapitel, Grundkurs fehlt, solange er keinen Inhalt hat. */
export function learnProgress(solved: readonly string[], basicsSolved: readonly string[], campaignDone: number) {
  const s = new Set(solved);
  const b = new Set(basicsSolved);
  const tutorial = { done: TUTORIAL_PUZZLES.filter((p) => s.has(p.id)).length, total: TUTORIAL_PUZZLES.length };
  const basics = { done: BASICS_TASKS.filter((p) => b.has(p.id)).length, total: BASICS_TASKS.length };
  const campaign = { done: Math.min(Math.max(0, campaignDone), CHAPTERS.length), total: CHAPTERS.length };
  const puzzles = { done: PUZZLES.filter((p) => s.has(p.id)).length, total: PUZZLES.length };
  const order: [LearnId, Count][] = [['basics', basics], ['tutorial', tutorial], ['campaign', campaign], ['puzzles', puzzles]];
  // Nach gewonnener Kampagne keinen Anfängerkurs mehr vorschlagen
  const veteran = campaign.done === campaign.total;
  const next = order.find(([id, c]) => c.total > 0 && c.done < c.total && !(veteran && id === 'basics'))?.[0] ?? null;
  return { basics, tutorial, campaign, puzzles, next } as { basics: Count; tutorial: Count; campaign: Count; puzzles: Count; next: LearnId | null };
}

/**
 * Wie es nach einer Aufgabe weitergeht. 'course' (Grundkurs, Kartenkurs): nächste ungelöste Aufgabe, sonst eine Lücke davor,
 * sonst `done`. 'replay': stur der Reihe nach, am Ende `done`. 'loop' (Alle Rätsel): ungelöste danach, sonst die nächste, rundum.
 */
export function nextTask(ids: readonly string[], solved: readonly string[], current: number, how: 'course' | 'replay' | 'loop'): number | 'done' {
  const open = (i: number) => !solved.includes(ids[i]);
  if (how === 'replay') return current + 1 < ids.length ? current + 1 : 'done';
  const after = ids.findIndex((_, i) => i > current && open(i));
  if (after >= 0) return after;
  if (how === 'loop') return (current + 1) % ids.length;
  const before = ids.findIndex((_, i) => i < current && open(i));
  if (before >= 0) return before;
  return open(current) ? current : 'done';
}
