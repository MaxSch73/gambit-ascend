// Einführung: Neu oder Wiederkehrend aus dem Speicher (Logik in onboarding.ts). „Ich kenne das Spiel schon“ merkt sich ONB_KEY.
import { ONB_KEY, isReturning } from './onboarding';
import { isVeteran, readGamesStarted } from './progress';
import { readJson, readText, writeJson } from './storage';
import { BOT_ELO_KEY } from './session.svelte';

export const readReturning = () =>
  isReturning({ gamesStarted: readGamesStarted(), veteran: isVeteran(readText(BOT_ELO_KEY, '') !== ''), stored: readJson<unknown>(ONB_KEY, null) });

export const skipOnboarding = () => writeJson(ONB_KEY, { v: 1, skipped: true });
