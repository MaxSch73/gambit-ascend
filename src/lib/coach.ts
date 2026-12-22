// Kartenkurs: Schritt-für-Schritt-Anleitung neben dem Brett („1. Figur wählen, 2. Einsetzen, 3. Ziel“; ohne Ziel nur 1 und 2).
// Rein, ohne Svelte: welcher Schritt gerade dran ist, folgt aus Auswahl, Zielwahl und Fortschritt der Aufgabe (PuzzleView.svelte).
import type { Action, Kind } from '../core/chess.ts';
import type { DictKey } from './i18n.ts';
import type { CardSlot } from './cards.ts';

export type CoachPhase = 0 | 1 | 2 | 3; // 3 = Karte benutzt, jetzt die Aufgabe zu Ende lösen

/** Textschlüssel aller Schritte je Kartenart; Platzhalter {name} (Karte) und {piece} (Figur). */
export const COACH_STEPS: Record<CardSlot, readonly [DictKey, DictKey, DictKey]> = {
  evo: ['coachEvo1', 'coachEvo2', 'coachEvo3'],
  hero: ['coachHero1', 'coachHero2', 'coachHero3'],
  champ: ['coachChamp1', 'coachChamp2', 'coachChamp3'],
};

/** Die Schritte zu einer Karte: Schildträger und Bollwerk wirken auf die eigene Figur, dort entfällt die Zielwahl. */
export const coachSteps = (slot: CardSlot, kind: Kind): readonly DictKey[] =>
  slot === 'hero' && (kind === 'p' || kind === 'r') ? COACH_STEPS.hero.slice(0, 2) : COACH_STEPS[slot];

/** Hat der Spieler in dieser Aufgabe die Karte schon benutzt? Held/Champion: eine eigene Aktion dieser Art.
 *  Evolution: ob ein Zug die Evolution brauchte, lässt sich nicht billig erkennen; dort zählt der Fortschritt der Aufgabe. */
export function cardUsed(slot: CardSlot, mine: readonly Action[], progressed: boolean): boolean {
  if (slot === 'evo') return progressed;
  return mine.some((a) => a.t === slot);
}

/**
 * Aktueller Schritt:
 * 0 Figur wählen (noch nichts gewählt oder eine andere Figur),
 * 1 Karte auslösen (Kartenfigur gewählt; bei Evolution: eines der neuen Felder antippen),
 * 2 Ziel wählen (Zielwahl läuft; bei Evolution entfällt er und gilt mit dem Zug als erledigt),
 * 3 Karte benutzt: Aufgabe zu Ende lösen.
 */
export function coachPhase(
  slot: CardSlot,
  o: { selIsCardPiece: boolean; aiming: boolean; used: boolean },
): CoachPhase {
  if (o.used) return 3;
  if (slot !== 'evo' && o.aiming) return 2;
  if (o.selIsCardPiece) return 1;
  return 0;
}

/** Füllt {name} und {piece} in einen Schritttext. */
export const coachText = (text: string, name: string, piece: string) => text.replaceAll('{name}', name).replaceAll('{piece}', piece);

/** Anzeige der Schritte: erledigt/aktiv je Zeile und ob der Hinweis „jetzt zu Ende lösen“ erscheint. */
export function coachRows(slot: CardSlot, phase: CoachPhase, solved: boolean): { rows: { done: boolean; active: boolean }[]; finishing: boolean } {
  // Evolution: der dritte Schritt ist das Weiterspielen; Held/Champion: der dritte ist die Zielwahl
  const active = solved ? -1 : slot === 'evo' ? (phase === 3 ? 2 : phase) : phase === 3 ? -1 : phase;
  const rows = [0, 1, 2].map((i) => ({ done: solved || (active === -1 ? true : i < active), active: i === active }));
  return { rows, finishing: !solved && slot !== 'evo' && phase === 3 };
}
