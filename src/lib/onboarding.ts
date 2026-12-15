// Einführung auf der Startseite: reine Funktionen (Zustand in onboarding.svelte.ts). Gespeicherte Werte sind fremde Eingaben.
import type { BotId } from './bots.ts';

export const ONB_KEY = 's27:onboarding';
export type Level = 'neu' | 'regeln' | 'erfahren';
export type StepId = 'tutorial' | 'game' | 'campaign';
export interface Onboarding {
  v: 1;
  level: Level | null;
  steps: Record<StepId, boolean>;
  skipped: boolean;
  done: boolean;
}

export const LEVELS: readonly Level[] = ['neu', 'regeln', 'erfahren'];
export const STEP_IDS: readonly StepId[] = ['tutorial', 'game', 'campaign'];
/** Vorauswahl des Gegners nach Spielstärke (keine Wertung, nur Vorbelegung). */
export const LEVEL_BOT: Record<Level, BotId> = { neu: 'pip', regeln: 'ludo', erfahren: 'kasimir' };

export const freshOnboarding = (): Onboarding => ({
  v: 1, level: null, steps: { tutorial: false, game: false, campaign: false }, skipped: false, done: false,
});

/** Erster Besuch: noch keine Spielstärke gewählt und die Einführung nicht übersprungen. */
export const askLevel = (o: Pick<Onboarding, 'level' | 'skipped'>): boolean => o.level === null && !o.skipped;

export const isComplete = (o: Pick<Onboarding, 'level' | 'steps'>): boolean => o.level !== null && STEP_IDS.every((s) => o.steps[s]);

/** Fremder oder kaputter Wert wird zu "neu" (alles offen). */
export function sanitizeOnboarding(raw: unknown): Onboarding {
  const o = raw as Partial<Onboarding> | null;
  if (!o || typeof o !== 'object' || o.v !== 1) return freshOnboarding();
  const steps = { ...freshOnboarding().steps };
  for (const s of STEP_IDS) steps[s] = o.steps?.[s] === true;
  const level = LEVELS.includes(o.level as Level) ? (o.level as Level) : null;
  return { v: 1, level, steps, skipped: o.skipped === true, done: isComplete({ level, steps }) };
}
