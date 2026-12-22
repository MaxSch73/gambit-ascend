// Reine Schachuhr-Logik mit Inkrement, Zeitüberschreitung, P2P-Toleranz und 60s-Abbruchtimer.
// Vollständig deterministisch über explizite `now`-Zeitstempel (kein DOM, kein Date.now()).
import { cannotMate, other, type Action, type Color, type GameResult, type State } from '../core/chess.ts';

export type TimeControlId =
  | 'none'
  | '2+1'
  | '3+0'
  | '3+2'
  | '5+0'
  | '5+3'
  | '10+0'
  | '10+5'
  | '15+10'
  | '30+0';

export interface TimeControl {
  readonly id: TimeControlId;
  readonly initialMs: number;
  readonly incrementMs: number;
  readonly label: string;
}

export const TIME_CONTROLS: TimeControl[] = [
  { id: 'none', initialMs: 0, incrementMs: 0, label: '∞' },
  { id: '2+1', initialMs: 2 * 60_000, incrementMs: 1_000, label: '2+1' },
  { id: '3+0', initialMs: 3 * 60_000, incrementMs: 0, label: '3+0' },
  { id: '3+2', initialMs: 3 * 60_000, incrementMs: 2_000, label: '3+2' },
  { id: '5+0', initialMs: 5 * 60_000, incrementMs: 0, label: '5+0' },
  { id: '5+3', initialMs: 5 * 60_000, incrementMs: 3_000, label: '5+3' },
  { id: '10+0', initialMs: 10 * 60_000, incrementMs: 0, label: '10+0' },
  { id: '10+5', initialMs: 10 * 60_000, incrementMs: 5_000, label: '10+5' },
  { id: '15+10', initialMs: 15 * 60_000, incrementMs: 10_000, label: '15+10' },
  { id: '30+0', initialMs: 30 * 60_000, incrementMs: 0, label: '30+0' },
];

/** So weit darf die übernommene Restzeit des Gegners über der eigenen Zählung liegen (fängt Netzlatenz ab): je Partie
 *  und Seite insgesamt, nicht je Zug. */
export const P2P_CLOCK_TOLERANCE_MS = 4_000;

/** So viel gemessene Laufzeit zählt je Zug des Gegners höchstens nicht gegen seine Uhr. Ein veränderter Client kann die
 *  Messung verzögern und gewinnt damit je Zug nicht mehr als das. */
export const LAG_CREDIT_MAX_MS = 300;

/** Nach 60 Sekunden ohne Verbindung gilt eine Online-Partie als aufgegeben. */
export const ABANDON_TIMEOUT_MS = 60_000;

export interface ClockState {
  tc: TimeControlId;
  ms: Record<Color, number>;
  running: boolean;
  stopped?: boolean;
  active: Color;
  lastTick: number;
  flagged: Color | null;
  /** Je Seite: so viel liegt `ms` durch übernommene Meldungen über der eigenen Zählung. Fehlt, solange keine kam. */
  lead?: Record<Color, number>;
}

const TC_MAP = new Map<TimeControlId, TimeControl>(TIME_CONTROLS.map((tc) => [tc.id, tc]));

export function isTimeControlId(x: unknown): x is TimeControlId {
  return typeof x === 'string' && TC_MAP.has(x as TimeControlId);
}

export function getTimeControl(id: TimeControlId): TimeControl {
  return TC_MAP.get(id) ?? TIME_CONTROLS[0];
}

/** Erzeugt eine neue Schachuhr. Sie ruht vor dem 1. Zug (damit Weiß in Ruhe Karten lesen kann) und startet nach Zug 1. */
export function createClock(tc: TimeControlId, now: number): ClockState {
  const def = getTimeControl(tc);
  return {
    tc: def.id,
    ms: { w: def.initialMs, b: def.initialMs },
    running: false,
    stopped: false,
    active: 'w',
    lastTick: now,
    flagged: null,
  };
}

/** Aktuelle Restzeit einer Farbe in Millisekunden (immer >= 0). */
export function clockRemaining(c: ClockState, color: Color, now: number): number {
  if (c.tc === 'none') return 0;
  if (c.flagged === color) return 0;
  if (!c.running || c.flagged !== null || c.active !== color) {
    return Math.max(0, c.ms[color]);
  }
  const elapsed = Math.max(0, now - c.lastTick);
  return Math.max(0, c.ms[color] - elapsed);
}

/** Seit `lastTick` verbrauchte Zeit. Beim Gegner online steckt darin der Hin- und Rückweg: bis zu `lagMs` (gemessene
 *  Laufzeit, höchstens `LAG_CREDIT_MAX_MS`) davon zählen nicht. */
function spent(c: ClockState, now: number, lagMs: number): number {
  const elapsed = Math.max(0, now - c.lastTick);
  return elapsed - Math.max(0, Math.min(lagMs, elapsed, LAG_CREDIT_MAX_MS));
}

/** Prüft, ob die aktive Uhr zum Zeitpunkt `now` abgelaufen ist; `graceMs`: Frist darüber hinaus, die ihr noch bleibt;
 *  `lagMs`: Laufzeit zum Gegner (`spent`). */
export function clockCheckFlag(c: ClockState, now: number, graceMs = 0, lagMs = 0): Color | null {
  if (c.tc === 'none') return null;
  if (c.flagged !== null) return c.flagged;
  if (!c.running) return null;
  return spent(c, now, lagMs) >= c.ms[c.active] + graceMs ? c.active : null;
}

/**
 * Schließt den Zug von `mover` ab:
 * 1. Zieht verstrichene Zeit ab (beim Zug des Gegners ohne die Laufzeit `lagMs`).
 * 2. Prüft Zeitüberschreitung VOR dem Inkrement; `graceMs` duldet so viel Überziehung (Zug des Gegners, um die Laufzeit verspätet).
 * 3. Addiert Inkrement (falls nicht gefallen) und übernimmt optional `remoteRemainingMs` innerhalb von
 *    `P2P_CLOCK_TOLERANCE_MS`; nach oben zählt, was frühere Meldungen schon draufgelegt haben (`lead`), mit.
 * 4. Schaltet die Uhr auf den Gegner um.
 */
export function clockAdvanceMove(
  c: ClockState,
  mover: Color,
  now: number,
  remoteRemainingMs?: number,
  graceMs = 0,
  lagMs = 0,
): ClockState {
  if (c.tc === 'none') {
    return {
      tc: c.tc,
      ms: { ...c.ms },
      running: false,
      stopped: Boolean(c.stopped),
      active: other(mover),
      lastTick: now,
      flagged: null,
    };
  }
  if (c.flagged !== null || c.stopped || mover !== c.active) {
    return { ...c, ms: { ...c.ms } };
  }
  if (!c.running) {
    return {
      ...c,
      tc: c.tc,
      ms: { ...c.ms },
      running: true,
      stopped: false,
      active: other(mover),
      lastTick: now,
      flagged: null,
    };
  }

  const def = getTimeControl(c.tc);
  const beforeIncrement = c.ms[mover] - spent(c, now, lagMs);

  // Zeitüberschreitung wird streng vor dem Inkrement geprüft.
  if (beforeIncrement <= -graceMs) {
    return {
      ...c,
      tc: c.tc,
      ms: { ...c.ms, [mover]: 0 },
      running: false,
      stopped: true,
      active: c.active,
      lastTick: now,
      flagged: mover,
    };
  }

  let nextMs = Math.max(0, beforeIncrement) + def.incrementMs;
  let lead = c.lead;
  if (typeof remoteRemainingMs === 'number' && Number.isFinite(remoteRemainingMs)) {
    const before = lead?.[mover] ?? 0;
    const lo = Math.max(0, nextMs - P2P_CLOCK_TOLERANCE_MS);
    const hi = nextMs + Math.min(P2P_CLOCK_TOLERANCE_MS, P2P_CLOCK_TOLERANCE_MS - before);
    const taken = Math.round(Math.min(hi, Math.max(lo, remoteRemainingMs)));
    lead = { w: 0, b: 0, ...lead, [mover]: before + taken - nextMs };
    nextMs = taken;
  }

  return {
    ...(lead ? { lead } : {}),
    tc: c.tc,
    ms: { ...c.ms, [mover]: nextMs },
    running: true,
    stopped: false,
    active: other(mover),
    lastTick: now,
    flagged: null,
  };
}

/** Hält die Uhr an (z. B. bei Partieende durch Matt, Remis oder Aufgabe) und friert die Restzeit ein. */
export function clockStop(c: ClockState, now: number): ClockState {
  if (!c.running) return { ...c, ms: { ...c.ms }, running: false, stopped: true };
  const rem = clockRemaining(c, c.active, now);
  return {
    ...c,
    ms: { ...c.ms, [c.active]: rem },
    running: false,
    stopped: true,
    lastTick: now,
  };
}

/** Ergebnis bei Zeitüberschreitung (FIDE): Hat der Gegner nur König oder König plus eine Figur, die nicht mattsetzen kann (`cannotMate`), ist es Remis. */
// ponytail: zählt nur das Material des Gegners; dass K+S gegen eigene Bauern theoretisch noch matt setzen kann (FIDE-Feinheit), bleibt außen vor.
export function timeoutResult(s: State, flagged: Color): GameResult {
  const opp = other(flagged);
  const rest = s.board.filter((p) => p !== null && p.c === opp && p.k !== 'k');
  const oppHasMaterial = rest.length > 1 || (rest.length === 1 && !cannotMate(s, rest[0]!));
  return oppHasMaterial
    ? { winner: opp, reason: 'timeout' }
    : { winner: null, reason: 'timeout-material' };
}

/** Formatiert Restzeit: `MM:SS` ab 10 Sekunden, darunter mit Zehntelsekunden `0:08.4`. */
export function formatClock(ms: number): string {
  const clamped = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  if (clamped < 10_000) {
    const tenthsTotal = Math.floor(clamped / 100);
    const secs = Math.floor(tenthsTotal / 10);
    const tenths = tenthsTotal % 10;
    return `0:${String(secs).padStart(2, '0')}.${tenths}`;
  }
  const totalSecs = Math.floor(clamped / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** Verbleibende Millisekunden bis zum automatischen Verbindungsabbruch-Verlust (60 s). */
export function abandonRemaining(disconnectedAt: number | null, now: number): number {
  if (disconnectedAt === null || !Number.isFinite(disconnectedAt)) return ABANDON_TIMEOUT_MS;
  const elapsed = Math.max(0, now - disconnectedAt);
  return Math.max(0, ABANDON_TIMEOUT_MS - elapsed);
}

/** Prüft, ob die 60-Sekunden-Abbruchfrist abgelaufen ist. */
export function isAbandoned(disconnectedAt: number | null, now: number): boolean {
  return disconnectedAt !== null && abandonRemaining(disconnectedAt, now) <= 0;
}

/** Ergebnis von `timedAction`: neuer Stand, neue Uhr, gefallene Seite (dann zählt die Aktion nicht) und die Restzeit, die der Ziehende mitschickt. */
export interface TimedAction {
  state: State;
  clock: ClockState | null;
  flagged: Color | null;
  ms?: number;
}

/**
 * Eine schon geprüfte Aktion `a` (`next` = play(s, a)) mit der Uhr zum Zeitpunkt `now` abwickeln, für eigene und fremde Züge gleich.
 * Aufgabe hält die Uhr an. Ein Zug schaltet sie weiter (mit `remoteMs` des Gegners, auf die P2P-Toleranz geklemmt);
 * war die Zeit des Ziehenden schon um (beim Gegner online: um mehr als `graceMs`), endet die Partie auf Zeit und der Zug zählt nicht. Partieende hält die Uhr an.
 */
export function timedAction(s: State, next: State, a: Action, clock: ClockState | null, now: number, remoteMs?: number, graceMs = 0, lagMs = 0): TimedAction {
  if (a.t === 'resign') return { state: next, clock: clock && clockStop(clock, now), flagged: null };
  if (!clock || clock.tc === 'none') return { state: next, clock, flagged: null };
  const mover = s.turn;
  const adv = clockAdvanceMove(clock, mover, now, remoteMs, graceMs, lagMs);
  if (adv.flagged) return { state: { ...s, result: timeoutResult(s, adv.flagged) }, clock: clockStop(adv, now), flagged: adv.flagged };
  return { state: next, clock: next.result ? clockStop(adv, now) : adv, flagged: null, ms: adv.ms[mover] };
}

/** Seite `c` fällt durch die Zeit: Uhr steht mit 0 für `c`, dazu das Ergebnis nach FIDE (`timeoutResult`). */
export function flagSide(clock: ClockState, s: State, c: Color, now: number): { clock: ClockState; result: GameResult } {
  return { clock: clockStop({ ...clock, flagged: c, ms: { ...clock.ms, [c]: 0 } }, now), result: timeoutResult(s, c) };
}
