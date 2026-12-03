// Gewinnchance aus einer Bewertung. Eigenes Modul, damit die Analyse-Anzeige sie nutzen kann, ohne den Bot (review.ts → bot.ts) ins Hauptpaket zu ziehen.

export const MATE_CP = 10000;

/** Gewinnchance in [-1, 1] aus Sicht von Weiß (gleiche Kurve wie lichess, Idee übernommen). */
export function winChance(cp: number): number {
  const c = Math.max(-2000, Math.min(2000, cp));
  return 2 / (1 + Math.exp(-0.00368208 * c)) - 1;
}
