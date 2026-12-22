// Bots mit Charakter: Name, Porträt, Elo-Schätzung, Stil über Suchparameter und Bewertungsgewichte,
// kurze Sprüche über das Emote-System. Idee nach lichess botPlay, eigener Code.
// Elo: aus `npm run sim -- --bots` (Rundenturnier der Bots), Kasimir verankert am Wert der früheren Vereinsstufe (BOT_RATING).
import type { BotLevel, BotOptions, EvalWeights } from './bot.ts';
import type { EmoteId } from './emotes.ts';

export type BotId = 'pip' | 'ludo' | 'wilma' | 'kasimir' | 'nova' | 'sela';
type Moment = 'start' | 'blunder' | 'ouch' | 'win' | 'lose' | 'draw';

export interface BotPersona {
  id: BotId;
  name: string;
  /** Stärkegruppe: Einsteiger, Verein, Meister (Denkzeit-Anzeige, Kampagne). */
  level: BotLevel;
  elo: number;
  /** Porträt: Figur und zwei Farben (abstrakt, src/lib/BotPortrait.svelte). */
  glyph: string;
  colors: [string, string];
  style: { de: string; en: string };
  search: { budgetMs: number; maxDepth: number; maxQDepth: number; varietyCp: number };
  weights: EvalWeights;
  lines: Partial<Record<Moment, EmoteId>>;
}

export const BOTS: readonly BotPersona[] = [
  {
    // elo: Obergrenze, im Rundenturnier 0 Punkte aus 200 Partien (docs/balance/2026-12-17-bots.md)
    id: 'pip', name: 'Pip', level: 1, elo: 200, glyph: '♙', colors: ['#f2c14e', '#e07a5f'],
    style: { de: 'Freut sich über jeden Zug und setzt Fähigkeiten sofort ein.', en: 'Happy with every move, fires abilities right away.' },
    search: { budgetMs: 80, maxDepth: 1, maxQDepth: 0, varietyCp: 90 },
    weights: { evo: 1, hero: 0.2, safety: 0.5, attack: 0 },
    lines: { start: 'gl', blunder: 'whoa', ouch: 'ouch', win: 'thanks', lose: 'gg', draw: 'gg' },
  },
  {
    id: 'ludo', name: 'Ludo', level: 1, elo: 790, glyph: '♘', colors: ['#e07a5f', '#9b2c2c'],
    style: { de: 'Stürmt auf den König zu, die eigene Deckung ist ihm egal.', en: 'Charges the king, forgets his own cover.' },
    search: { budgetMs: 120, maxDepth: 2, maxQDepth: 1, varietyCp: 45 },
    weights: { evo: 1, hero: 0.6, safety: 0.6, attack: 14 },
    lines: { start: 'gl', blunder: 'whoa', ouch: 'ouch', win: 'wp', lose: 'gg' },
  },
  {
    id: 'wilma', name: 'Wilma', level: 2, elo: 1070, glyph: '♖', colors: ['#81b29a', '#2f5d50'],
    style: { de: 'Baut eine Festung und hebt Fähigkeiten für den richtigen Moment auf.', en: 'Builds a fortress and saves abilities for the right moment.' },
    search: { budgetMs: 250, maxDepth: 2, maxQDepth: 3, varietyCp: 12 },
    weights: { evo: 1, hero: 2.2, safety: 2.2, attack: 0 },
    lines: { start: 'gl', blunder: 'interesting', ouch: 'ouch', win: 'gg', lose: 'wp', draw: 'thanks' },
  },
  {
    id: 'kasimir', name: 'Kasimir', level: 2, elo: 1300, glyph: '♗', colors: ['#6c8ebf', '#2b3a67'],
    style: { de: 'Lädt seine Figuren so schnell wie möglich auf und entwickelt sie.', en: 'Races to charge his pieces and evolve them.' },
    search: { budgetMs: 350, maxDepth: 3, maxQDepth: 3, varietyCp: 0 },
    weights: { evo: 1.8, hero: 1, safety: 1, attack: 4 },
    lines: { start: 'gl', blunder: 'interesting', ouch: 'ouch', win: 'gg', lose: 'wp', draw: 'gg' },
  },
  {
    id: 'nova', name: 'Nova', level: 3, elo: 1500, glyph: '♕', colors: ['#b388eb', '#4a2c7a'],
    style: { de: 'Scharf und taktisch, nutzt Fähigkeiten früh für die Initiative.', en: 'Sharp and tactical, uses abilities early for the initiative.' },
    search: { budgetMs: 600, maxDepth: 4, maxQDepth: 4, varietyCp: 0 },
    weights: { evo: 1, hero: 0.5, safety: 0.8, attack: 12 },
    lines: { start: 'gl', blunder: 'whoa', ouch: 'interesting', win: 'gg', lose: 'wp', draw: 'gg' },
  },
  {
    id: 'sela', name: 'Sela', level: 3, elo: 1790, glyph: '♔', colors: ['#d4af37', '#3d3d3d'],
    style: { de: 'Meisterin: rechnet am tiefsten und spielt ausgewogen.', en: 'Master: calculates deepest and plays balanced.' },
    search: { budgetMs: 850, maxDepth: 64, maxQDepth: 4, varietyCp: 0 },
    weights: { evo: 1, hero: 1, safety: 1, attack: 0 },
    lines: { start: 'gl', blunder: 'interesting', win: 'gg', lose: 'wp', draw: 'gg' },
  },
];

const BY_ID = new Map<string, BotPersona>(BOTS.map((b) => [b.id, b]));
const DEFAULT: Record<BotLevel, BotId> = { 1: 'ludo', 2: 'kasimir', 3: 'sela' };

/** Standard-Bot einer Stärkegruppe (Kampagne, ältere gespeicherte Partien). */
export const defaultBot = (level: BotLevel): BotPersona => BY_ID.get(DEFAULT[level])!;
export const botById = (id: unknown): BotPersona =>
  (typeof id === 'string' && BY_ID.get(id)) || defaultBot(2);

export function botOptions(b: BotPersona): BotOptions {
  const { budgetMs, maxDepth, maxQDepth, varietyCp } = b.search;
  return { timeBudgetMs: budgetMs, maxDepth, maxQDepth, varietyCp, weights: b.weights };
}

const SWING = 250; // cp: ab hier lohnt ein Spruch
const MATE = 28000;

export type BotEvent =
  | { kind: 'start' }
  /** Bewertung aus Sicht des Bots vor und nach dem letzten Zug des Gegners. */
  | { kind: 'move'; before: number; after: number }
  | { kind: 'end'; won: boolean | null };

/** Welches Emote der Bot zu einem Moment zeigt, oder null. */
export function botReaction(b: BotPersona, e: BotEvent): EmoteId | null {
  if (e.kind === 'start') return b.lines.start ?? null;
  if (e.kind === 'end') return (e.won === null ? b.lines.draw : e.won ? b.lines.win : b.lines.lose) ?? null;
  if (Math.abs(e.before) >= MATE || Math.abs(e.after) >= MATE) return null;
  const d = e.after - e.before;
  if (d >= SWING) return b.lines.blunder ?? null;
  if (d <= -SWING) return b.lines.ouch ?? null;
  return null;
}
