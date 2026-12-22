// Einführung: Neu oder Wiederkehrend aus dem Speicher (Logik in onboarding.ts). „Ich kenne das Spiel schon“ merkt sich ONB_KEY und markiert alle Hinweise als gesehen.
import { HINTS_KEY, ONB_KEY, isReturning, knowGameHints, sanitizeSeen } from './onboarding';
import type { CardSlot } from './cards';
import { isVeteran, readGamesStarted } from './progress';
import { readJson, readText, writeJson } from './storage';
import { BOT_ELO_KEY } from './session.svelte';

/** `running`: schon mitgezählte laufende Partie, die nicht als frühere gilt. */
export const readReturning = (running = 0) =>
  isReturning({ gamesStarted: readGamesStarted() - running, veteran: isVeteran(readText(BOT_ELO_KEY, '') !== ''), stored: readJson<unknown>(ONB_KEY, null) });

/** Gesehene Hinweise (Karte eingesetzt), reaktiv. */
export const hints = $state({ seen: readJson<CardSlot[]>(HINTS_KEY, [], sanitizeSeen) });
const save = () => writeJson(HINTS_KEY, { v: 1, seen: hints.seen });
export function markHintSeen(slot: CardSlot) {
  if (hints.seen.includes(slot)) return;
  hints.seen = [...hints.seen, slot];
  save();
}
export function resetHints() { hints.seen = []; save(); }

export function skipOnboarding() {
  writeJson(ONB_KEY, { v: 1, skipped: true });
  const known = knowGameHints();
  hints.seen = known.seen;
  writeJson(HINTS_KEY, known);
}
