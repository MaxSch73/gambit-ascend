// Gelesene Stände für Startseite und Lernen (nur Lesen, die Schlüssel gehören PuzzleView, Kampagne und Session).
import { dayNumber } from './puzzles.ts';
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
