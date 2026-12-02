// Gelesene Stände für Startseite und Lernen (nur Lesen, die Schlüssel gehören PuzzleView, Kampagne und Session).
import { BASICS_TASKS } from './basics.ts';
import { CHAPTERS } from './campaign.ts';
import { PUZZLES, TUTORIAL_PUZZLES, dayNumber } from './puzzles.ts';
import { readJson } from './storage.ts';

export const DAILY_KEY = 's27:daily';
type Daily = { day: number; streak: number };

/** Tagesrätsel: heute noch offen? Serie nur, solange sie gestern oder heute zuletzt gelöst wurde. */
export function dailyStatus(now = new Date()): { open: boolean; streak: number } {
  const today = dayNumber(now);
  const d = readJson<Daily | null>(DAILY_KEY, null, (r) => {
    const o = r as Partial<Daily> | null;
    return o && Number.isInteger(o.day) && Number.isInteger(o.streak) ? (o as Daily) : null;
  });
  return { open: d?.day !== today, streak: d && d.day >= today - 1 ? d.streak : 0 };
}

export type LearnId = 'basics' | 'tutorial' | 'campaign' | 'puzzles';
export type Count = { done: number; total: number };

/** Einzige Zählweise für Lernen-Seite und Einführung. Kampagne = Zahl geschaffter Kapitel, Grundkurs fehlt, solange er keinen Inhalt hat. */
export function learnProgress(solved: readonly string[], basicsSolved: readonly string[], campaignDone: number) {
  const s = new Set(solved);
  const b = new Set(basicsSolved);
  const tutorial = { done: TUTORIAL_PUZZLES.filter((p) => s.has(p.id)).length, total: TUTORIAL_PUZZLES.length };
  const basics = { done: BASICS_TASKS.filter((p) => b.has(p.id)).length, total: BASICS_TASKS.length };
  const campaign = { done: Math.min(Math.max(0, campaignDone), CHAPTERS.length), total: CHAPTERS.length };
  const puzzles = { done: PUZZLES.filter((p) => s.has(p.id)).length, total: PUZZLES.length };
  const order: [LearnId, Count][] = [['basics', basics], ['tutorial', tutorial], ['campaign', campaign], ['puzzles', puzzles]];
  const next = order.find(([, c]) => c.total > 0 && c.done < c.total)?.[0] ?? null;
  return { basics, tutorial, campaign, puzzles, next } as { basics: Count; tutorial: Count; campaign: Count; puzzles: Count; next: LearnId | null };
}
