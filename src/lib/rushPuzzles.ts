// Rätsel-Pool für Tagesrätsel und Puzzle Rush: handgemachte Rätsel plus generierte (scripts/gen-puzzles.ts).
import type { Action, Kind } from '../core/chess.ts';
import { champCopy, evoCopy, heroCopy } from './i18n.ts';
import { PUZZLES, type CardSlot, type Puzzle, type PuzzleSetup } from './puzzles.ts';
import { GENERATED } from './rushPuzzles.data.ts';

export interface GeneratedPuzzle {
  slot?: CardSlot;
  kind?: Kind;
  setup: PuzzleSetup;
  accept: Action[];
}

function cardName(slot: CardSlot, kind: Kind, lang: 'de' | 'en'): string {
  if (slot === 'evo') return evoCopy(kind, lang)!.name;
  if (slot === 'hero') return heroCopy(kind, lang)!.name;
  return champCopy(kind as 'k' | 'q', lang).name;
}

function toPuzzle(g: GeneratedPuzzle, i: number): Puzzle {
  const card = g.slot && g.kind ? { de: cardName(g.slot, g.kind, 'de'), en: cardName(g.slot, g.kind, 'en') } : null;
  const side = g.setup.turn === 'w' ? { de: 'Weiß', en: 'White' } : { de: 'Schwarz', en: 'Black' };
  return {
    id: `gen-${i}`,
    // ponytail: Rätsel ohne Karte tragen einen Platzhalter-Slot, `generic` blendet die Kartenbox aus
    slot: g.slot ?? 'evo',
    kind: g.kind ?? 'p',
    generic: !card,
    title: card ? { de: `Taktik: ${card.de}`, en: `Tactic: ${card.en}` } : { de: 'Taktik', en: 'Tactic' },
    prompt: { de: `${side.de} am Zug. Finde den stärksten Zug.`, en: `${side.en} to move. Find the strongest move.` },
    hint: card
      ? { de: `Die Lösung nutzt ${card.de}.`, en: `The solution uses ${card.en}.` }
      : { de: 'Prüfe zuerst Schachgebote, Schlagzüge und Drohungen.', en: 'Check checks, captures and threats first.' },
    success: { de: 'Richtig, das war der stärkste Zug.', en: 'Correct, that was the strongest move.' },
    setup: g.setup,
    steps: [{ accept: g.accept }],
  };
}

export const POOL: readonly Puzzle[] = [...PUZZLES, ...GENERATED.map(toPuzzle)];

/** Tageszahl seit 1970 im lokalen Kalender. */
export function dayNumber(d: Date): number {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}

/** Tagesrätsel: für alle am selben Kalendertag dasselbe, gestreut über den Pool. */
export function dailyPuzzle(d: Date, pool: readonly Puzzle[] = POOL): Puzzle {
  // 7919 ist prim: solange der Pool kein Vielfaches davon ist, kommt jedes Rätsel einmal pro Durchlauf
  return pool[(dayNumber(d) * 7919) % pool.length];
}

/** Serie: gestern gelöst → +1, heute schon gelöst → unverändert, sonst Neustart bei 1. */
export function nextStreak(prev: { day: number; streak: number } | null, today: number): { day: number; streak: number } {
  if (prev && prev.day === today) return prev;
  return { day: today, streak: prev && prev.day === today - 1 ? prev.streak + 1 : 1 };
}

/** Zufällige Reihenfolge für Puzzle Rush (Fisher-Yates mit `rnd`). */
export function rushOrder(pool: readonly Puzzle[], rnd: () => number = Math.random): Puzzle[] {
  const a = [...pool];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const RUSH_SECONDS = 180;
export const RUSH_LIVES = 3;
