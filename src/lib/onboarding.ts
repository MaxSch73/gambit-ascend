// Einführung: Neu oder Wiederkehrend, reine Funktionen (Speicher in onboarding.svelte.ts). Gespeicherte Werte sind fremde Eingaben.
import { sanitizeLoadout } from '../core/chess.ts';
import type { BotId } from './bots.ts';

export const ONB_KEY = 's27:onboarding';

/** Erste Partie: fester Gegner und feste Karten (Veteran, Seher, Monarch), Weiß, ohne Uhr. Karten kommen durch `sanitizeLoadout()`. */
export const FIRST_GAME = { bot: 'pip' as BotId, loadout: sanitizeLoadout({ evo: 'p', hero: 'b', champ: 'k' }) };

/** Alter Stand der bisherigen Einführung (Spielstärke, Schritte, übersprungen): wer schon etwas getan hat, gilt als wiederkehrend. */
export function legacyReturning(raw: unknown): boolean {
  const o = raw as { v?: unknown; level?: unknown; steps?: Record<string, unknown>; skipped?: unknown } | null;
  if (!o || typeof o !== 'object' || o.v !== 1) return false;
  return o.skipped === true || ['neu', 'regeln', 'erfahren'].includes(o.level as string)
    || ['tutorial', 'game', 'campaign'].some((s) => o.steps?.[s] === true);
}

/** Wiederkehrend ab der ersten begonnenen Partie (auch abgebrochen), als Veteran oder mit altem Stand. */
export const isReturning = (x: { gamesStarted: number; veteran: boolean; stored: unknown }): boolean =>
  x.gamesStarted > 0 || x.veteran || legacyReturning(x.stored);

/** Bildschirm nach der Partie: nur nach der ersten begonnenen Partie des Geräts (`gamesStarted` = 1), gegen einen Bot, nicht in der Kampagne. */
export const showFirstGameEnd = (x: { gamesStarted: number; bot: boolean; campaign?: number }): boolean =>
  x.gamesStarted === 1 && x.bot && x.campaign === undefined;
