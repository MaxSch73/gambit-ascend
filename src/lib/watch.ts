// Zuschauer: Stand einer Online-Partie für den Zuschauer-Kanal. Reine Funktionen; Netz-Verdrahtung in watch.svelte.ts.
// Was ankommt, ist fremd: Zuschauer übernehmen nur Züge, die play() vom Startzustand an bestätigt (Regel aus CLAUDE.md).
import { parseAction, pos960, replayStates, sanitizeLoadout, type Action, type Color, type Loadout, type State } from '../core/chess.ts';
import { isTimeControlId, type TimeControlId } from './clock.ts';
import { isGameFormat, type GameFormat } from './modes.ts';
import { cleanName } from './protocol.ts';

export const WATCH_V = 1;
const MAX_ACTIONS = 2000;
/** Der Gastgeber sendet den Stand mindestens so oft, auch ohne Änderung. */
export const BEAT_MS = 3000;
/** So lange ohne Stand, und die Übertragung gilt als unterbrochen. */
export const STALE_MS = 10_000;

export type WatchClock = { ms: Record<Color, number>; active: Color; running: boolean };
export type WatchPayload = {
  v: number; lo: Record<Color, Loadout>; names: Record<Color, string>; actions: Action[]; tc: TimeControlId; format: GameFormat; clock: WatchClock | null;
  p960?: number;
};
export type WatchView = { state: State; actions: Action[]; names: Record<Color, string>; tc: TimeControlId; format: GameFormat; clock: WatchClock | null };

/** Uhr und Verbindungslage zum Zeitpunkt `now`, für einen Stand von `at`. Unterbrochen steht die Uhr; nach der Partie zählt das nicht mehr. */
export function liveView(v: WatchView, at: number, now: number): { stale: boolean; clock: WatchClock | null } {
  const stale = !v.state.result && now - at > STALE_MS;
  const c = v.clock;
  if (!c) return { stale, clock: null };
  const ms = { ...c.ms };
  if (c.running) ms[c.active] = Math.max(0, ms[c.active] - Math.min(now - at, STALE_MS));
  return { stale, clock: { ms, active: c.active, running: c.running && !stale } };
}

/** Derselbe Stand wie zuvor behält seine Objekte, nur die Uhr ist neu: so springt beim Zuschauer nichts. */
export function mergeView(prev: WatchView | null, next: WatchView): WatchView {
  const rest = ({ clock: _, ...r }: WatchView) => JSON.stringify(r);
  if (!prev || rest(prev) !== rest(next)) return next;
  prev.clock = next.clock;
  return prev;
}

/** Startzustand: derselbe wie bei Replays (replayStates in chess.ts). */
export function makeWatchPayload(
  g: { s: State; actions: Action[]; names: Record<Color, string> | null; tc: TimeControlId; format: GameFormat },
  clock: WatchClock | null,
): WatchPayload {
  return { v: WATCH_V, lo: g.s.loadout, names: g.names ?? { w: '', b: '' }, actions: g.actions, tc: g.tc, format: g.format, clock, ...(g.s.c960 ? { p960: g.s.c960.n } : {}) };
}

const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(x, 1e9)) : null);

/** Prüft den Stand vollständig; ein einziger ungültiger Zug verwirft ihn (null). */
export function readWatchPayload(raw: unknown): WatchView | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Partial<Record<keyof WatchPayload, any>>;
  if (d.v !== WATCH_V || !d.lo || typeof d.lo !== 'object' || !Array.isArray(d.actions) || d.actions.length > MAX_ACTIONS) return null;
  if (!isTimeControlId(d.tc) || !isGameFormat(d.format)) return null;
  const actions: Action[] = [];
  for (const rawAct of d.actions) {
    const a = parseAction(rawAct);
    if (!a) return null;
    actions.push(a);
  }
  const states = replayStates(sanitizeLoadout(d.lo.w), sanitizeLoadout(d.lo.b), actions, pos960(d.p960));
  if (!states) return null;
  const s = states[states.length - 1];
  const names = { w: cleanName(d.names?.w, ''), b: cleanName(d.names?.b, '') };
  let clock: WatchClock | null = null;
  const c = d.clock;
  if (c && typeof c === 'object') {
    const w = num(c.ms?.w), b = num(c.ms?.b);
    if (w !== null && b !== null && (c.active === 'w' || c.active === 'b')) clock = { ms: { w, b }, active: c.active, running: c.running === true && !s.result };
  }
  return { state: s, actions, names, tc: d.tc, format: d.format, clock };
}
