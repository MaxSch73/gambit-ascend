// Einführung: Neu oder Wiederkehrend, reine Funktionen (Speicher in onboarding.svelte.ts). Gespeicherte Werte sind fremde Eingaben.
import { sanitizeLoadout } from '../core/chess.ts';
import { BOTS, type BotId } from './bots.ts';
import { CARD_SLOTS, type CardSlot } from './cards.ts';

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

/** Die erste begonnene Partie des Geräts: sie zählt nicht zur Bot-Wertung. */
export const isFirstGame = (gamesStarted: number): boolean => gamesStarted === 1;

/** Gespeicherte Bot-Wahl: eigene Wahl (angetippt oder gestartet) und Ergebnis der ersten Partie. */
export const BOT_PICK_KEY = 's27:botPick';
export type FirstResult = { bot: BotId; won: boolean };
/** `won`: Der Spieler hat gewonnen (Remis zählt nicht). */
export const firstResult = (bot: BotId, won: boolean): FirstResult => ({ bot, won });

export const sanitizeBotPick = (raw: unknown): { chosen: BotId | null; first: FirstResult | null } => {
  const o = raw as { v?: unknown; chosen?: unknown; first?: { bot?: unknown; won?: unknown } | null } | null;
  const bot = (id: unknown) => BOTS.find((b) => b.id === id)?.id ?? null;
  if (o?.v !== 1) return { chosen: null, first: null };
  const first = bot(o.first?.bot), won = o.first?.won;
  return { chosen: bot(o.chosen), first: first && typeof won === 'boolean' ? { bot: first, won } : null };
};

/** „Ich kenne das Spiel schon“ (ONB_KEY). Der alte Einführungsstand kennt auch `skipped`, hat aber `steps`. */
export const knowsChess = (raw: unknown): boolean => {
  const o = raw as { v?: unknown; skipped?: unknown; steps?: unknown } | null;
  return o?.v === 1 && o.skipped === true && o.steps === undefined;
};

/** Vorgeschlagener Gegner, für „Nochmal“ nach der ersten Partie und die Vorwahl: eigene Wahl, dann Vorschlag für Schachkenner,
 *  dann Ergebnis der ersten Partie (nach einem Sieg über Pip Ludo, sonst derselbe Bot). null: nichts davon. */
export const suggestBot = (x: { chosen: BotId | null; knows: boolean; first: FirstResult | null }): BotId | null =>
  x.chosen ?? (x.knows ? 'wilma' : x.first && (x.first.bot === FIRST_GAME.bot && x.first.won ? 'ludo' : x.first.bot));

/** Bildschirm nach der Partie: nur nach der ersten Partie, gegen einen Bot, nicht in der Kampagne. */
export const showFirstGameEnd = (x: { gamesStarted: number; bot: boolean; campaign?: number }): boolean =>
  isFirstGame(x.gamesStarted) && x.bot && x.campaign === undefined;

/** Hinweise im Spiel: gesehen heißt eingesetzt (je Kartenart). Gespeicherter Wert `{ v: 1, seen: [...] }`, alles andere zählt als „nichts gesehen“. */
export const HINTS_KEY = 's27:hints';

export const sanitizeSeen = (raw: unknown): CardSlot[] => {
  const seen = (raw as { v?: unknown; seen?: unknown } | null)?.seen;
  if ((raw as { v?: unknown } | null)?.v !== 1 || !Array.isArray(seen)) return [];
  return CARD_SLOTS.filter((s) => seen.includes(s));
};

/** „Ich kenne das Spiel schon“: alle Kartenarten gelten als gesehen, also keine Hinweiskästen (Zurücksetzen in den Einstellungen holt sie zurück). */
export const knowGameHints = (): { v: 1; seen: CardSlot[] } => ({ v: 1, seen: [...CARD_SLOTS] });

/** Der Hinweis zu einer Karte ist fällig, solange sie bereit ist und noch nie eingesetzt wurde. */
export const hintDue = (seen: readonly CardSlot[], slot: CardSlot, ready: boolean): boolean => ready && !seen.includes(slot);
