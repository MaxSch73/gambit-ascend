// Erfolge, rein lokal (s27:achievements). Ermittlung als reine Funktionen aus Partieverlauf und Fortschritt; Texte in i18n.ts.
import { CHAMPS, EVOS, HEROES, evolved, type Action, type Color, type State } from '../core/chess.ts';
import { cardStats } from './analysis.ts';
import { RUSH_GOAL } from './rewards.ts';
import { readJson } from './storage.ts';

export const ACH_KEY = 's27:achievements';

/** Reihenfolge = Anzeige. */
export const ACHIEVEMENTS = ['firstWin', 'mateRam', 'seerQueen', 'basics', 'campaign', 'allCards', 'daily3', 'daily7', 'daily30', 'rush'] as const;
export type AchId = (typeof ACHIEVEMENTS)[number];

/** earned: Erfolg → Tag (dayNumber), an dem er erreicht wurde. used: je eingesetzter Karte `slot:art` (z. B. `evo:r`). */
export type AchState = { earned: Partial<Record<AchId, number>>; used: string[] };

/** Alle Karten, die „Jede Karte einmal eingesetzt“ verlangt. */
export const ALL_CARDS: readonly string[] = [
  ...Object.keys(EVOS).map((k) => 'evo:' + k),
  ...Object.keys(HEROES).map((k) => 'hero:' + k),
  ...Object.keys(CHAMPS).map((k) => 'champ:' + k),
];

/** Anzeigereihenfolge: erreichte zuerst, dann offene, je in Listenreihenfolge. */
export const achOrder = (a: AchState): AchId[] => [
  ...ACHIEVEMENTS.filter((id) => a.earned[id] !== undefined),
  ...ACHIEVEMENTS.filter((id) => a.earned[id] === undefined),
];

const IDS = new Set<string>(ACHIEVEMENTS);
const CARDS = new Set(ALL_CARDS);

/** Gespeicherter Stand ist fremde Eingabe: nur bekannte Erfolge und Karten übernehmen. */
export function sanitizeAch(raw: unknown): AchState {
  const o = (raw ?? {}) as { earned?: unknown; used?: unknown };
  const earned: AchState['earned'] = {};
  if (o.earned && typeof o.earned === 'object') {
    for (const [k, v] of Object.entries(o.earned)) if (IDS.has(k) && Number.isInteger(v)) earned[k as AchId] = v as number;
  }
  const used = Array.isArray(o.used) ? [...new Set(o.used.filter((x): x is string => typeof x === 'string' && CARDS.has(x)))] : [];
  return { earned, used };
}

export const readAch = (): AchState => readJson(ACH_KEY, { earned: {}, used: [] }, sanitizeAch);

/** Was eine beendete Partie für die Erfolge hergibt (aus Sicht von `me`). states[i] ist der Zustand vor actions[i]. */
export function gameFacts(states: State[], actions: Action[], me: Color): { won: boolean; mateRam: boolean; seerQueen: boolean; used: string[] } {
  const end = states[states.length - 1];
  const won = !!end?.result && end.result.winner === me;
  const mate = won && end.result!.reason === 'mate';
  const lo = states[0]?.loadout[me];
  let seerQueen = false;
  actions.forEach((a, i) => {
    const st = states[i];
    if (st?.turn === me && a.t === 'hero' && a.target !== undefined && lo?.hero === 'b') {
      const q = st.board[a.target];
      if (q && q.c !== me && q.k === 'q') seerQueen = true;
    }
  });
  let mateRam = false;
  const lastA = actions[actions.length - 1], lastS = states[actions.length - 1];
  if (mate && lastA?.t === 'move' && lastS?.turn === me) {
    const p = lastS.board[lastA.from];
    mateRam = !!p && p.k === 'r' && lo?.evo === 'r' && evolved(lastS, p);
  }
  const st = cardStats(states, actions)[me];
  const used: string[] = [];
  if (lo?.evo && st.evoMoves > 0) used.push('evo:' + lo.evo);
  if (lo?.hero && st.heroPly !== null) used.push('hero:' + lo.hero);
  if (lo?.champ && st.champUses > 0) used.push('champ:' + lo.champ);
  return { won, mateRam, seerQueen, used };
}

export type AchInput = {
  game?: ReturnType<typeof gameFacts>;
  basicsDone?: boolean;
  campaignDone?: boolean;
  dailyStreak?: number;
  rushBest?: number;
};

/** Neuer Stand und die dabei neu erreichten Erfolge (in Anzeigereihenfolge). Verändert `prev` nicht. */
export function updateAch(prev: AchState, input: AchInput, day: number): { next: AchState; fresh: AchId[] } {
  const used = [...new Set([...prev.used, ...(input.game?.used ?? [])])];
  const g = input.game, streak = input.dailyStreak ?? 0;
  const hit: Record<AchId, boolean> = {
    firstWin: !!g?.won,
    mateRam: !!g?.mateRam,
    seerQueen: !!g?.seerQueen,
    basics: !!input.basicsDone,
    campaign: !!input.campaignDone,
    allCards: ALL_CARDS.every((c) => used.includes(c)),
    daily3: streak >= 3,
    daily7: streak >= 7,
    daily30: streak >= 30,
    rush: (input.rushBest ?? 0) >= RUSH_GOAL,
  };
  const earned = { ...prev.earned };
  const fresh = ACHIEVEMENTS.filter((id) => hit[id] && earned[id] === undefined);
  for (const id of fresh) earned[id] = day;
  return { next: { earned, used }, fresh };
}
