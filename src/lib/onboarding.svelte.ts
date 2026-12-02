// Zustand der Einführung (localStorage `s27:onboarding`). Wer schon gespielt hat (Rätsel, Kampagne, Bot-Wertung), sieht sie nicht.
import { CHAPTERS } from './campaign';
import { ONB_KEY, isComplete, sanitizeOnboarding, freshOnboarding, type Level, type StepId } from './onboarding';
import { readJson, readText, writeJson } from './storage';
import { BOT_ELO_KEY, CAMPAIGN_KEY, readSolved } from './session.svelte';

function load() {
  const stored = readText(ONB_KEY, '') !== '';
  const o = readJson(ONB_KEY, freshOnboarding(), sanitizeOnboarding);
  const veteran = readSolved().length > 0 || readJson(CAMPAIGN_KEY, 0, (r) => (typeof r === 'number' ? Math.min(r, CHAPTERS.length) : 0)) > 0 || readText(BOT_ELO_KEY, '') !== '';
  return !stored && veteran ? { ...o, skipped: true } : o;
}

export const onb = $state(load());
const save = () => {
  onb.done = isComplete(onb);
  writeJson(ONB_KEY, { v: 1, level: onb.level, steps: onb.steps, skipped: onb.skipped, done: onb.done });
};

export const setLevel = (l: Level) => { onb.level = l; save(); };
export const markStep = (s: StepId) => { if (!onb.steps[s]) { onb.steps[s] = true; save(); } };
export const skipOnboarding = () => { onb.skipped = true; save(); };
export const resetOnboarding = () => { Object.assign(onb, freshOnboarding()); save(); };
