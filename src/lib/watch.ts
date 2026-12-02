// Zuschauer: Stand einer Online-Partie für den Zuschauer-Kanal. Reine Funktionen; Netz-Verdrahtung in watch.svelte.ts.
// Was ankommt, ist fremd: Zuschauer übernehmen nur Züge, die play() vom Startzustand an bestätigt (Regel aus CLAUDE.md).
import { newGame, play, pos960, sanitizeLoadout, type Action, type Color, type Loadout, type State } from '../core/chess.ts';
import { isTimeControlId, type TimeControlId } from './clock.ts';
import type { GameFormat } from './modes.ts';
import { cleanName } from './protocol.ts';

export const WATCH_V = 1;
const MAX_ACTIONS = 2000;
const FORMATS: readonly GameFormat[] = ['mirror', 'draft', 'free'];

export type WatchClock = { ms: Record<Color, number>; active: Color; running: boolean };
export type WatchPayload = {
  v: number; lo: Record<Color, Loadout>; names: Record<Color, string>; actions: Action[]; tc: TimeControlId; format: GameFormat; clock: WatchClock | null;
  p960?: number;
};
export type WatchView = { state: State; actions: Action[]; names: Record<Color, string>; tc: TimeControlId; format: GameFormat; clock: WatchClock | null };

/** Startzustand: derselbe wie bei Replays (replayStates in ui.ts). */
export function makeWatchPayload(
  g: { s: State; actions: Action[]; names: Record<Color, string> | null; tc: TimeControlId; format: GameFormat },
  clock: WatchClock | null,
): WatchPayload {
  return { v: WATCH_V, lo: g.s.loadout, names: g.names ?? { w: '', b: '' }, actions: g.actions, tc: g.tc, format: g.format, clock, ...(g.s.c960 ? { p960: g.s.c960.n } : {}) };
}

/** Nach erfolgreichem play() nur die bekannten Felder übernehmen (keine fremden Zusatzdaten im Zustand). */
function pick(a: any): Action {
  if (a.t === 'resign') return { t: 'resign', c: a.c };
  if (a.t === 'hero') return a.target === undefined ? { t: 'hero', from: a.from } : { t: 'hero', from: a.from, target: a.target };
  if (a.t === 'champ') return { t: 'champ', from: a.from, to: a.to };
  return a.promo ? { t: 'move', from: a.from, to: a.to, promo: a.promo } : { t: 'move', from: a.from, to: a.to };
}

const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(x, 1e9)) : null);

/** Prüft den Stand vollständig; ein einziger ungültiger Zug verwirft ihn (null). */
export function readWatchPayload(raw: unknown): WatchView | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Partial<Record<keyof WatchPayload, any>>;
  if (d.v !== WATCH_V || !d.lo || typeof d.lo !== 'object' || !Array.isArray(d.actions) || d.actions.length > MAX_ACTIONS) return null;
  if (!isTimeControlId(d.tc) || !FORMATS.includes(d.format)) return null;
  let s = newGame(sanitizeLoadout(d.lo.w), sanitizeLoadout(d.lo.b), pos960(d.p960));
  const actions: Action[] = [];
  for (const a of d.actions) {
    const n = play(s, a);
    if (!n) return null;
    actions.push(pick(a));
    s = n;
  }
  const names = { w: cleanName(d.names?.w, ''), b: cleanName(d.names?.b, '') };
  let clock: WatchClock | null = null;
  const c = d.clock;
  if (c && typeof c === 'object') {
    const w = num(c.ms?.w), b = num(c.ms?.b);
    if (w !== null && b !== null && (c.active === 'w' || c.active === 'b')) clock = { ms: { w, b }, active: c.active, running: c.running === true && !s.result };
  }
  return { state: s, actions, names, tc: d.tc, format: d.format, clock };
}
