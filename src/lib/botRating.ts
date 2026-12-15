// Lokale Bot-Wertung auf Glicko-2 (src/core/glicko.ts). Speicherschlüssel `s27:botElo` bleibt (BOT_ELO_KEY).
import { formatRating } from './ratingText.ts';
import type { BotLevel } from './bot.ts';
import { fromLegacy, isProvisional, newPlayer, update, type Glicko } from '../core/glicko.ts';

/** Bots haben feste Wertungen mit kleiner RD. */
export const BOT_RD = 30;

/** Feste Wertung der Bot-Stufen ohne Persönlichkeit. ponytail: geschätzt, bei echten Daten nachjustieren. */
export const BOT_RATING: Record<BotLevel, number> = { 1: 800, 2: 1300, 3: 1700 };

/** Liest den gespeicherten Wert: neues Format, alter Elo-Wert {rating, games} (wird übernommen) oder Neustart. */
export function sanitizeBotRating(x: unknown): Glicko {
  const o = x as Partial<Glicko> | null;
  if (!o || !Number.isFinite(o.rating) || !Number.isInteger(o.games) || o.games! < 0) return newPlayer();
  if (Number.isFinite(o.rd) && Number.isFinite(o.vol) && o.rd! > 0 && o.vol! > 0) return { rating: o.rating!, rd: o.rd!, vol: o.vol!, games: o.games! };
  return fromLegacy({ rating: Math.round(o.rating!), games: o.games! });
}

/** Anzeige: gerundet; vorläufig knapp mit „?“, mit `word` ausgeschrieben. */
export const botRatingText = (p: Glicko, word?: string) => formatRating(Math.round(p.rating), isProvisional(p), word);

/** Neue Bot-Wertung nach einer Partie gegen einen Bot mit fester Wertung. */
export const rateVsBot = (p: Glicko, botRating: number, score: number): Glicko => update(p, [{ rating: botRating, rd: BOT_RD, score }]);
