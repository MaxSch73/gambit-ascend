// Elo-Wertung (wie im Schach): für die lokale Bot-Wertung und die Online-Rangliste.
import type { BotLevel } from './bot.ts';

export const START_RATING = 1200;

/** Feste Wertung der Bot-Stufen. ponytail: geschätzt, bei echten Daten nachjustieren. */
export const BOT_RATING: Record<BotLevel, number> = { 1: 800, 2: 1300, 3: 1700 };

export const expected = (a: number, b: number) => 1 / (1 + 10 ** ((b - a) / 400));

/** Neue Wertung nach einer Partie. `score`: 1 Sieg, 0,5 Remis, 0 Niederlage. Neue Spieler bewegen sich schneller. */
export function rate(r: number, opp: number, score: number, games: number): number {
  const k = games < 20 ? 40 : 20;
  return Math.round(r + k * (score - expected(r, opp)));
}

export interface BotRating { rating: number; games: number }

export function sanitizeBotRating(x: unknown): BotRating {
  const o = x as Partial<BotRating> | null;
  return o && Number.isFinite(o.rating) && Number.isInteger(o.games) && o.games! >= 0
    ? { rating: Math.round(o.rating!), games: o.games! }
    : { rating: START_RATING, games: 0 };
}
