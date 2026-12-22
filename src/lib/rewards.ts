// Belohnungen: welcher Erfolg welchen Figurensatz oder welches Brett freischaltet. Rein lokal und ohne Spielwirkung.
// Lädt selbst nichts nach (nur Typen), damit achievements.ts und i18n.ts es ohne Zirkel nutzen können.
import type { AchId, AchState } from './achievements.ts';

/** So viele gelöste Rätsel in einem Puzzle Rush verlangt der Erfolg `rush`. */
export const RUSH_GOAL = 10;

/** Belohnung → Erfolg. Sets und Bretter, die hier fehlen, sind immer frei wählbar. */
export const REWARDS = { fantasy: 'campaign', rhosgfx: 'rush', sea: 'daily7' } as const satisfies Record<string, AchId>;
export type RewardId = keyof typeof REWARDS;

const isReward = (id: string): id is RewardId => Object.hasOwn(REWARDS, id);

/** Erfolg, den dieses Set oder Brett noch verlangt, sonst null. */
export const lockedBy = (id: string, a: AchState): AchId | null => (isReward(id) && a.earned[REWARDS[id]] === undefined ? REWARDS[id] : null);
export const isUnlocked = (id: string, a: AchState): boolean => lockedBy(id, a) === null;

/** Was diese Erfolge freischalten. */
export const rewardsFor = (ids: readonly AchId[]): RewardId[] => (Object.keys(REWARDS) as RewardId[]).filter((r) => ids.includes(REWARDS[r]));
