// Partie-Sitzung: jede Aktion auf die laufende Partie anwenden, für eigenen Zug, Zug des Gegners, nachgeholte Züge,
// Takt der Uhr, Flagge und Partieende gleich (Uhr, Ergebnis, Remis-Angebot, Flagge an den Gegner).
// Ohne Svelte (ADR 0002): Anzeige über den Port `view` (in der App `app`), Netz, Signatur und Bot über schmale Ports.
// Aufrufer: play.svelte.ts (eigener Zug, Takt) und room.ts (Netz). Szenario-Tests mit zwei Räumen: tests/room.test.ts.
import { other, play, type Action, type Color, type GameResult, type State } from '../core/chess.ts';
import { clockCheckFlag, clockRemaining, clockStop, createClock, flagSide, isAbandoned, P2P_CLOCK_TOLERANCE_MS, timedAction, type TimeControlId, type TimedAction } from './clock.ts';
import { forfeitPending, type MatchView } from './matchRules.ts';
import type { MatchStart } from './protocol.ts';
import type { GameFormat } from './modes.ts';
import type { App } from './session.svelte.ts';
import type * as Ranked from './ranked.svelte.ts';

/** Was die Partie-Sitzung von der Oberfläche liest und schreibt. */
export type MatchPort = Pick<App,
  | 'game' | 'clock' | 'clockNow' | 'drawOffer' | 'disconnectedAt' | 'peerGone' | 'handedOver' | 'isHost'
  | 'reactions' | 'reactionTimers' | 'hideResult' | 'flipped' | 'screen'>;

export interface MatchOpts {
  view: MatchPort;
  /** Senden an den Gegner (der Raum entscheidet, ob er gerade darf). */
  send: { act(gameId: string, payload: object): void; flag(match: string, c: Color): void };
  canSend(): boolean;
  /** Gewertet: eigenen Zug signieren, Wertung erkennen. */
  ranked: Pick<typeof Ranked, 'log' | 'rankedOn'>;
  /** Bot-Suche abbrechen (Partieende, Aufgabe, neue Partie). */
  cancelBot(): void;
}

export type Match = ReturnType<typeof createMatch>;
type Game = NonNullable<App['game']>;

export function createMatch(o: MatchOpts) {
  const v = o.view;

  /** Ausschnitt der Partie für die Regeln in matchRules.ts; derselbe für Anzeige und Durchsetzung. */
  function view(g: Game): MatchView {
    return {
      over: !!g.s.result, online: !!g.start, bot: !!g.bot, ranked: o.ranked.rankedOn(g), myTurn: g.s.turn === g.me,
      peerGone: v.peerGone, disconnectedAt: v.disconnectedAt, canSend: o.canSend(), handedOver: v.handedOver,
      drawPending: v.drawOffer !== 'none',
    };
  }

  /** Neue Partie: Uhr, Remis-Angebot, Abbruch-Frist und Reaktionen zurücksetzen. */
  function reset(tc: TimeControlId, now = Date.now()) {
    v.drawOffer = 'none';
    v.disconnectedAt = null;
    clearTimeout(v.reactionTimers.w);
    clearTimeout(v.reactionTimers.b);
    v.reactions = {};
    v.clockNow = now;
    v.clock = tc !== 'none' ? createClock(tc, now) : null;
  }

  /** Online-Partie beginnen oder fortsetzen (Stand schon über play() geprüft). */
  function start(start: MatchStart, state: State, actions: Action[], id: string, key: string, format: GameFormat = 'free', tc: TimeControlId = 'none') {
    const me: Color = v.isHost ? start.hostColor : other(start.hostColor);
    o.cancelBot();
    v.hideResult = false;
    reset(tc);
    // Gleiche Namen (z. B. beide „Spieler“ / „Player“) wären mehrdeutig: dann Farben zeigen.
    const names = start.w.name === start.b.name ? null : { w: start.w.name, b: start.b.name };
    v.game = { s: state, names, me, start, actions, id, key, format, tc };
    v.flipped = me === 'b';
    v.screen = 'game';
  }

  function finish(result: GameResult, now = Date.now()) {
    const g = v.game;
    if (!g || g.s.result) return;
    o.cancelBot();
    v.drawOffer = 'none';
    if (v.clock) v.clock = clockStop(v.clock, now);
    v.game = { ...g, s: { ...g.s, result } };
  }

  /** Eine geprüfte Aktion mit Uhr übernehmen; false, wenn der Ziehende schon auf Zeit verloren hatte. */
  function settle(g: Game, a: Action, r: TimedAction): boolean {
    v.clock = r.clock;
    if (r.flagged) {
      finish(r.state.result!);
      if (g.id) o.send.flag(g.id, r.flagged);
      return false;
    }
    v.drawOffer = 'none';
    v.game = { ...g, s: r.state, actions: [...g.actions, a] };
    return true;
  }

  /** Eigener Zug (auch des Bots und lokal beider Seiten). Online: gewertet erst signieren, dann senden. */
  function own(a: Action, now = Date.now()) {
    const g = v.game;
    if (!g || g.s.result || v.handedOver) return;
    const n = play(g.s, a);
    if (!n) return;
    if (a.t === 'resign') o.cancelBot();
    const ply = g.s.ply;
    const r = timedAction(g.s, n, a, v.clock, now);
    if (!settle(g, a, r) || !g.id) return;
    // Ohne bestätigten Gegner bleibt der Zug lokal; nach dem Wiederverbinden holt `catchup` ihn nach.
    const payload = r.ms !== undefined ? { ply, a, ms: r.ms } : { ply, a };
    void o.ranked.log(g).own(g.s, a).then((sig) => o.send.act(g.id!, sig ? { ...payload, sig } : payload));
  }

  /** Zug des Gegners, schon geprüft (`validateRemoteAct`, gewertet auch die Signatur); `ms` = seine gemeldete Restzeit. */
  function remote(a: Action, next: State, ms?: number, now = Date.now()) {
    const g = v.game;
    if (!g || g.s.result) return;
    settle(g, a, timedAction(g.s, next, a, v.clock, now, ms));
  }

  /** Nachgeholte Züge (schon geprüft): jeder zählt wie ein Zug des Gegners, auch für die Uhr. */
  function catchup(actions: Action[], now = Date.now()) {
    for (const a of actions) {
      const g = v.game;
      const n = g && !g.s.result ? play(g.s, a) : null;
      if (!g || !n || !settle(g, a, timedAction(g.s, n, a, v.clock, now))) return;
    }
  }

  /** Flagge vom Gegner: nur, wenn die Uhr auch hier innerhalb der P2P-Toleranz abgelaufen ist. */
  function remoteFlag(c: Color, now = Date.now()) {
    const g = v.game;
    if (!g || g.s.result || !v.clock || v.clock.tc === 'none') return;
    if (clockRemaining(v.clock, c, now) > P2P_CLOCK_TOLERANCE_MS) return;
    const f = flagSide(v.clock, g.s, c, now);
    v.clock = f.clock;
    finish(f.result, now);
  }

  /** Takt (alle 100 ms, solange Uhr oder Abbruch-Frist läuft): Zeitablauf und Sieg durch Abgang des Gegners. */
  function tick(now = Date.now()) {
    v.clockNow = now;
    const g = v.game;
    if (!g || g.s.result) return;
    if (v.clock?.running) {
      const flagged = clockCheckFlag(v.clock, now);
      if (flagged) {
        const f = flagSide(v.clock, g.s, flagged, now);
        v.clock = f.clock;
        finish(f.result, now);
        if (g.id) o.send.flag(g.id, flagged);
        return;
      }
    }
    // Ausnahme gewertet und selbst am Zug (forfeitPending)
    if (forfeitPending(view(g)) && isAbandoned(v.disconnectedAt, now)) {
      v.disconnectedAt = null;
      finish({ winner: g.me, reason: 'disconnect' }, now);
    }
  }

  return { view, reset, start, finish, own, remote, catchup, remoteFlag, tick };
}
