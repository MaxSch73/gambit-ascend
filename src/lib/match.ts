// Partie-Sitzung: Partie-Start, jede Aktion (eigen, Gegner, Nachholen, Takt, Flagge), Gesicherte Partie und atomare
// Abrechnung nach Partieende (Kampagne → Bot-Wertung → Erfolge → Einführung → Gesicherte Partie löschen).
// Ohne Svelte (ADR 0002): Anzeige über den Port `view` (in der App `app`), Netz, Signatur, Bot und Speicher über schmale Ports.
// Aufrufer: play.svelte.ts und room.ts. Tests: tests/match.test.ts und tests/room.test.ts.
import { newGame, other, play, replayStates, type Action, type Color, type GameResult, type Loadout, type State } from '../core/chess.ts';
import { gameFacts, updateAch, type AchId, type AchInput, type AchState } from './achievements.ts';
import type { Glicko } from '../core/glicko.ts';
import { BOT_RATING, rateVsBot } from './botRating.ts';
import { botById, BOTS, type BotId } from './bots.ts';
import { CHAPTERS } from './campaign.ts';
import { isFirstGame } from './onboarding.ts';
import { ABANDON_TIMEOUT_MS, clockCheckFlag, clockRemaining, clockStop, createClock, flagSide, isAbandoned, isTimeControlId, P2P_CLOCK_TOLERANCE_MS, timedAction, timeoutResult, type TimeControlId, type TimedAction } from './clock.ts';
import { forfeitAgainstMe, forfeitPending, type MatchView } from './matchRules.ts';
import { isGameFormat, pairNames, seatColor, type GameFormat } from './modes.ts';
import { cleanName, endedByMove, mergeResults, serverResult, withoutUnmoved, type MatchStart } from './protocol.ts';
import { dayNumber } from './puzzles.ts';
import { encodeReplay, readReplay, rulesProblem, type ReplayData, type ReplayProblem } from './replay.ts';
import type { App } from './session.svelte.ts';
import type { ServerReason } from '../core/ranked.ts';
import type * as Ranked from './ranked.svelte.ts';

/** Was die Partie-Sitzung von der Oberfläche liest und schreibt. */
export type MatchPort = Pick<App,
  | 'game' | 'clock' | 'clockNow' | 'drawOffer' | 'disconnectedAt' | 'peerGone' | 'handedOver' | 'isHost'
  | 'reactions' | 'reactionTimers' | 'hideResult' | 'flipped' | 'screen'>;

/** Port für Gerätespeicher und Partieende-Abrechnung (optional, damit reine Raum-Tests ohne Speicher auskommen). */
export interface MatchPersist {
  /** Gesicherte Partie ablegen oder löschen (`null` = löschen). */
  writeSaved(saved: SavedGame | null): void;
  /** Neue echte Partie gestartet: erhöht den Zähler und liefert den Stand *davor* (für den Puls in den ersten zwei Partien). */
  recordGameStarted(): number;
  /** Bisher gestartete Partien (für `resume`, ohne neu zu zählen). */
  gamesStarted(): number;
  /** Sieg in einem Kampagnen-Kapitel verbuchen; liefert den Kapitelstand *davor* (für „Fortschritt sichern“ nur beim ersten Sieg). */
  recordCampaignWin(chapter: number): number;
  /** Bot-Wertung lesen und speichern. */
  readBotRating(): Glicko;
  writeBotRating(next: Glicko): void;
  /** Erfolge lesen und speichern. */
  readAch(): AchState;
  writeAch(next: AchState): void;
  /** Aktueller Fortschritt (Grundkurs, Kampagne, Tagesserie) für die Erfolgsprüfung. */
  progressInput(now: Date): Omit<AchInput, 'game'>;
  /** Bot-Spruch nach Partieende (optional). */
  onBotEnd?(botId: BotId, botColor: Color, botWon: boolean | null): void;
}

export interface MatchOpts {
  view: MatchPort;
  /** Senden an den Gegner (der Raum entscheidet, ob er gerade darf). */
  send: { act(gameId: string, payload: object): void; flag(match: string, c: Color): void };
  canSend(): boolean;
  /** Gemessene Laufzeit zum Gegner in ms (net.ts); fehlt oder 0 = nichts gemessen. */
  latency?(): number;
  /** Fehlt diesem Gerät gerade die eigene Verbindung? Ohne Angabe `navigator.onLine`. */
  offline?(): boolean;
  /** Online-Partie läuft: Stand mit frischem Lebenszeichen sichern (`MatchRecord.seenAt`). */
  alive?(): void;
  /** Gewertet: eigenen Zug signieren, Wertung erkennen. */
  ranked: Pick<typeof Ranked, 'log' | 'rankedOn'>;
  /** Bot-Suche abbrechen (Partieende, Aufgabe, neue Partie). */
  cancelBot(): void;
  /** Speicher- und Abrechnungs-Adapter (fehlt in reinen Raum-Sync-Tests). */
  persist?: MatchPersist;
}

export type Match = ReturnType<typeof createMatch>;
type Game = NonNullable<App['game']>;

/** Ab dieser Lücke im Takt hat das Gerät geschlafen (eingefroren). Gedrosselte Hintergrund-Tabs takten mindestens einmal
 *  je Minute und bleiben erreichbar; die Toleranz fängt die Streuung dieses Takts ab. */
const SLEEP_GAP_MS = ABANDON_TIMEOUT_MS + P2P_CLOCK_TOLERANCE_MS;

/** So lange wartet, wer ein Remis zugesagt hat, nach dem Ablauf der Uhr des Anbieters auf dessen Antwort (draw.ts). */
const ACCEPTED_FLAG_GRACE_MS = 5 * P2P_CLOCK_TOLERANCE_MS;

/** Gesicherte Partie (GLOSSARY.md): die laufende lokale, Bot- oder Kampagnen-Partie im Gerätespeicher.
 *  Uhr als Restzeiten ohne Zeitstempel, sie steht also, solange die App zu ist. */
export interface SavedGame {
  v: 1;
  /** Karten, Startstellung und Züge im kompakten Replay-Format (replay.ts). */
  r: string;
  names: [string, string] | null;
  me: Color | null;
  format: GameFormat;
  tc: TimeControlId;
  ms?: Record<Color, number>;
  bot?: BotId;
  campaign?: number;
}

/** Fortsetzbare Gesicherte Partie; `outdated` = aus einer älteren Regelversion, aber noch nachspielbar. */
export type ReadGame = { game: Game; ms?: Record<Color, number>; outdated: boolean };

/** Gesicherte Partie aus dem Speicher (fremde Eingabe): Züge über play() (readReplay), sonst null = nicht fortsetzbar. */
export function parseSavedGame(raw: unknown): ReadGame | null {
  const x = readSavedGame(raw);
  return typeof x === 'string' ? null : x;
}

/** Wie `parseSavedGame`, aber mit dem Grund, warum sich der Stand nicht fortsetzen lässt. */
export function readSavedGame(raw: unknown): ReadGame | ReplayProblem {
  if (typeof raw !== 'object' || raw === null) return 'invalid';
  const x = raw as Partial<Record<keyof SavedGame, unknown>>;
  if (x.v !== 1 || typeof x.r !== 'string') return 'invalid';
  const rep = readReplay(x.r);
  if (typeof rep === 'string') return rep;
  const s = rep.states[rep.states.length - 1];
  // Gesichert wird nur Laufendes: ein Ergebnis heißt, dass erst neuere Regeln die Partie beenden
  if (s.result) return rulesProblem(rep.h);
  if (!isGameFormat(x.format)) return 'invalid';
  if (!isTimeControlId(x.tc) || (x.me !== null && x.me !== 'w' && x.me !== 'b')) return 'invalid';
  const bot = x.bot === undefined ? undefined : BOTS.find((b) => b.id === x.bot);
  if (bot === undefined ? x.bot !== undefined || x.me !== null : x.me === null) return 'invalid';
  const campaign = x.campaign;
  if (campaign !== undefined && !(bot && Number.isInteger(campaign) && (campaign as number) >= 0 && (campaign as number) < CHAPTERS.length)) return 'invalid';
  const n = x.names;
  if (n !== null && !(Array.isArray(n) && n.length === 2 && n.every((y) => typeof y === 'string'))) return 'invalid';
  const ok = (y: unknown) => typeof y === 'number' && Number.isFinite(y) && y >= 0;
  const ms = x.ms as Record<Color, unknown> | undefined;
  if (x.tc !== 'none' && !(typeof ms === 'object' && ms !== null && ok(ms.w) && ok(ms.b))) return 'invalid';
  const game: Game = {
    s, names: n ? { w: cleanName(n[0]), b: cleanName(n[1]) } : null, me: x.me, actions: rep.actions, format: x.format, tc: x.tc,
    ...(bot ? { bot: { level: bot.level, id: bot.id } } : {}),
    ...(campaign !== undefined ? { campaign: campaign as number } : {}),
  };
  const outdated = !!rep.outdated;
  return x.tc !== 'none' ? { game, ms: { w: ms!.w as number, b: ms!.b as number }, outdated } : { game, outdated };
}

/** Gesicherte Partie aus dem Speichertext; null = keine. Kein gültiges JSON gilt als beschädigt, nicht als „keine“. */
export function readStoredGame(text: string | null): ReadGame | ReplayProblem | null {
  if (text === null) return null;
  try {
    return readSavedGame(JSON.parse(text));
  } catch {
    return 'invalid';
  }
}

export function createMatch(o: MatchOpts) {
  const v = o.view;
  let lastBeat = 0;
  let slept: { from: number; woke: number } | null = null;
  let offlineSince: number | null = null;
  let aliveAt = 0;

  const offline = () => o.offline?.() ?? globalThis.navigator?.onLine === false;

  /** Die eigene Verbindung ist wieder da oder das Gerät aufgewacht; `from`: seit wann wir fehlten. Kurz ohne Verbindung: Die
   *  Frist stand solange still. So lange weg, dass der Gegner den Abbruch feststellen durfte: Sie beginnt neu, erst jetzt lässt
   *  er sich wieder antreffen. */
  function comeBack(now: number, from: number) {
    const g = v.game;
    if (!g?.start || g.s.result) return;
    const away = now - from;
    const long = away >= ABANDON_TIMEOUT_MS;
    if (v.peerGone && v.disconnectedAt !== null) v.disconnectedAt = long ? now : Math.min(now, v.disconnectedAt + away);
    if (long) v.game = { ...g, returnedAt: now };
    else if (g.returnedAt !== undefined) v.game = { ...g, returnedAt: g.returnedAt + away };
  }

  /** Lebenszeichen dieses Geräts; eine zu große Lücke davor war Schlaf und damit Abwesenheit. */
  function beat(now: number) {
    const from = lastBeat;
    lastBeat = now;
    if (now - from <= SLEEP_GAP_MS) return;
    slept = { from, woke: now };
    comeBack(now, from);
  }

  /** Ausschnitt der Partie für die Regeln in matchRules.ts; derselbe für Anzeige und Durchsetzung. */
  function view(g: Game): MatchView {
    return {
      over: !!g.s.result, online: !!g.start, bot: !!g.bot, ranked: o.ranked.rankedOn(g), myTurn: g.s.turn === g.me,
      peerGone: v.peerGone, disconnectedAt: v.disconnectedAt, returnedAt: g.returnedAt, canSend: o.canSend(), offline: offline(), handedOver: v.handedOver,
      drawPending: v.drawOffer !== 'none', drawClosed: o.ranked.log(g).drawClosed(g.s.ply),
    };
  }

  /** Neue Partie: Uhr, Remis-Angebot, Abbruch-Frist und Reaktionen zurücksetzen. */
  function reset(tc: TimeControlId, now = Date.now()) {
    v.drawOffer = 'none';
    v.disconnectedAt = null;
    lastBeat = now;
    slept = null;
    offlineSince = null;
    clearTimeout(v.reactionTimers.w);
    clearTimeout(v.reactionTimers.b);
    v.reactions = {};
    v.clockNow = now;
    v.clock = tc !== 'none' ? createClock(tc, now) : null;
  }

  /** Gemeinsamer Start aller Spielarten: Bot abbrechen, Uhr/Status zurücksetzen, Puls bestimmen, Ansicht öffnen. */
  function beginGame(
    g: Game,
    tc: TimeControlId,
    opts: { screen?: 'game' | 'replay'; hideResult?: boolean; flipped: boolean; countStart: boolean; persistNow: boolean },
    now = Date.now(),
  ) {
    o.cancelBot();
    v.hideResult = opts.hideResult ?? false;
    reset(tc, now);
    const pulse = opts.screen === 'replay' ? false
      : opts.countStart ? (o.persist ? o.persist.recordGameStarted() < 2 : false)
      : (o.persist ? o.persist.gamesStarted() <= 2 : false);
    v.game = { ...g, pulse };
    v.flipped = opts.flipped;
    v.screen = opts.screen ?? 'game';
    if (opts.persistNow) persist(now);
  }

  /** Gesicherte Partie ablegen oder bei Partieende löschen (nur laufende lokale, Bot- oder Kampagnen-Partie). */
  function persist(now = Date.now()) {
    const g = v.game;
    if (!o.persist || !g || g.start || g.id || v.screen !== 'game') return;
    o.persist.writeSaved(save(now));
  }

  /** Atomare Abrechnung nach Partieende in fester Reihenfolge:
   *  Kampagne → Bot-Wertung (+ Einführung) → Erfolge → eine einzige `v.game`-Zuweisung → Gesicherte Partie löschen. */
  function settleEnded(now = Date.now()) {
    const g = v.game;
    const p = o.persist;
    if (!g || !g.s.result || g.unrated || !p || v.screen !== 'game') return;
    const res = g.s.result;

    // 1. Kampagne zuerst, damit ein Sieg im letzten Kapitel den Erfolg `campaign` noch in derselben Partie auslöst
    let campaignBefore = g.campaignBefore;
    if (g.campaign !== undefined && res.winner === g.me && campaignBefore === undefined) {
      campaignBefore = p.recordCampaignWin(g.campaign);
    }

    // 2. Bot-Wertung (einmalig, über `bot.delta` geschützt)
    let bot = g.bot;
    if (g.bot && g.me && g.bot.delta === undefined) {
      const cur = p.readBotRating();
      const oppElo = g.bot.id ? botById(g.bot.id).elo : BOT_RATING[g.bot.level];
      const score = res.winner === null ? 0.5 : res.winner === g.me ? 1 : 0;
      // Die erste Partie zählt nicht: Ausprobieren kostet keine Punkte
      const next = isFirstGame(p.gamesStarted()) ? cur : rateVsBot(cur, oppElo, score);
      if (next !== cur) p.writeBotRating(next);
      if (g.bot.id) p.onBotEnd?.(g.bot.id, other(g.me), res.winner === null ? null : res.winner !== g.me);
      bot = { ...g.bot, delta: Math.round(next.rating) - Math.round(cur.rating) };
    }

    // 3. Erfolge (einmalig, über `ach` geschützt; liest den eben aktualisierten Kampagnenstand)
    let ach: AchId[] | undefined = g.ach;
    if (g.me && g.ach === undefined) {
      const lo = g.s.loadout;
      const states = replayStates(lo.w, lo.b, g.actions, g.s.c960?.n) ?? [newGame(lo.w, lo.b, g.s.c960?.n)];
      const facts = gameFacts(states, g.actions, g.me);
      const d = new Date(now);
      const { next, fresh } = updateAch(p.readAch(), { game: facts, ...p.progressInput(d) }, dayNumber(d));
      p.writeAch(next);
      ach = fresh;
    }

    if (bot !== g.bot || ach !== g.ach || campaignBefore !== g.campaignBefore) {
      v.game = { ...g, ...(bot ? { bot } : {}), ...(ach !== undefined ? { ach } : {}), ...(campaignBefore !== undefined ? { campaignBefore } : {}) };
    }

    // 4. Gesicherte Partie löschen (Partie ist beendet)
    if (!g.start && !g.id) p.writeSaved(null);
  }

  /** Online-Partie beginnen oder fortsetzen (Stand schon über play() geprüft). */
  function start(start: MatchStart, state: State, actions: Action[], id: string, key: string, format: GameFormat = 'free', tc: TimeControlId = 'none', now = Date.now(), unrated = false) {
    const me = seatColor(start.hostColor, v.isHost);
    // Gleiche Namen (z. B. beide „Spieler“ / „Player“) wären mehrdeutig: dann Farben zeigen.
    const names = start.w.name === start.b.name ? null : { w: start.w.name, b: start.b.name };
    beginGame({ s: state, names, me, start, actions, id, key, format, tc, ...(unrated ? { unrated } : {}) }, tc, { flipped: me === 'b', countStart: true, persistNow: false }, now);
    if (state.result) settleEnded(now);
  }

  /** Lokale Partie an einem Gerät beginnen. */
  function startLocal(wLo: Loadout, bLo: Loadout, format: GameFormat, tc: TimeControlId, n960?: number, now = Date.now()) {
    beginGame({ s: newGame(wLo, bLo, n960), names: null, me: null, actions: [], format, tc }, tc, { flipped: false, countStart: true, persistNow: true }, now);
  }

  /** Bot- oder Kampagnen-Partie beginnen (`campaign` = Kapitelindex). */
  function startBot(
    wLo: Loadout, bLo: Loadout, humanColor: Color, id: BotId, playerName: string,
    format: GameFormat, tc: TimeControlId, n960?: number, campaign?: number, now = Date.now(),
  ) {
    const bot = botById(id);
    const names = pairNames(humanColor, playerName, bot.name);
    beginGame(
      { s: newGame(wLo, bLo, n960), names, me: humanColor, actions: [], format, tc, bot: { level: bot.level, id: bot.id }, ...(campaign !== undefined ? { campaign } : {}) },
      tc,
      { flipped: humanColor === 'b', countStart: true, persistNow: true },
      now,
    );
  }

  /** Geteiltes Replay schreibgeschützt öffnen (zählt nicht als neue Partie, überschreibt keine Gesicherte Partie). */
  function openReplay(rep: ReplayData, now = Date.now()) {
    beginGame(
      { s: rep.states[rep.states.length - 1], names: rep.names, me: null, actions: rep.actions, format: 'free', tc: 'none', outdatedRules: rep.outdated, rulesHash: rep.outdated ? rep.h : undefined },
      'none',
      { screen: 'replay', hideResult: true, flipped: false, countStart: false, persistNow: false },
      now,
    );
  }

  function finish(result: GameResult, now = Date.now()) {
    const g = v.game;
    if (!g || g.s.result) return;
    o.cancelBot();
    // Nach Zeitablauf oder Abbruch bleibt eine Remis-Zusage gemerkt: Hat der Anbieter doch bestätigt, geht sein Remis vor (peerEnd)
    if (v.drawOffer !== 'accepted' || result.reason === 'agreement') v.drawOffer = 'none';
    if (v.clock) v.clock = clockStop(v.clock, now);
    v.game = { ...g, s: { ...g.s, result } };
    settleEnded(now);
  }

  /** Eine geprüfte Aktion mit Uhr übernehmen; false, wenn der Ziehende schon auf Zeit verloren hatte. */
  function settle(g: Game, a: Action, r: TimedAction, now: number): boolean {
    v.clock = r.clock;
    if (r.flagged) {
      finish(r.state.result!, now);
      if (g.id) o.send.flag(g.id, r.flagged);
      return false;
    }
    v.drawOffer = 'none';
    v.game = { ...g, s: r.state, actions: [...g.actions, a] };
    if (r.state.result) settleEnded(now);
    else persist(now);
    return true;
  }

  /** Gewertet stellt nur der Server Zeit und Abwesenheit fest: die eigene Uhr beendet nichts. */
  const clockGrace = (g: Game, ms: number) => (o.ranked.rankedOn(g) ? Infinity : ms);

  /** Eigener Zug (auch des Bots und lokal beider Seiten). Online: gewertet erst signieren, dann senden. */
  function own(a: Action, now = Date.now()) {
    const g = v.game;
    // Nach der Remis-Zusage bis zur Antwort des Anbieters kein eigener Zug (draw.ts)
    if (!g || g.s.result || v.handedOver || v.drawOffer === 'accepted') return;
    const n = play(g.s, a);
    if (!n) return;
    if (a.t === 'resign') o.cancelBot();
    const ply = g.s.ply;
    const r = timedAction(g.s, n, a, v.clock, now, undefined, clockGrace(g, 0));
    if (!settle(g, a, r, now) || !g.id) return;
    // Ohne bestätigten Gegner bleibt der Zug lokal; nach dem Wiederverbinden holt `catchup` ihn nach.
    const payload = r.ms !== undefined ? { ply, a, ms: r.ms } : { ply, a };
    void o.ranked.log(g).own(g.s, a).then((sig) => o.send.act(g.id!, sig ? { ...payload, sig } : payload));
  }

  const lag = () => o.latency?.() ?? 0;

  /** Zug des Gegners, schon geprüft (`validateRemoteAct`, gewertet auch die Signatur); `ms` = seine gemeldete Restzeit. */
  function remote(a: Action, next: State, ms?: number, now = Date.now()) {
    if (!v.game || v.game.s.result) return;
    const { returnedAt: _met, ...g } = v.game; // ein Zug von ihm: angetroffen
    settle(g, a, timedAction(g.s, next, a, v.clock, now, ms, clockGrace(g, P2P_CLOCK_TOLERANCE_MS), lag()), now);
  }

  /** Nachgeholte Züge (schon geprüft): jeder zählt wie ein Zug des Gegners, auch für die Uhr. */
  function catchup(actions: Action[], now = Date.now()) {
    const over = v.game?.s.result;
    if (over) {
      if (v.game?.decided !== undefined) return; // der Server hat entschieden
      if (!endedByMove(over)) overrule(actions, now);
      return;
    }
    for (const a of actions) {
      const g = v.game;
      const n = g && !g.s.result ? play(g.s, a) : null;
      if (!g || !n || !settle(g, a, timedAction(g.s, n, a, v.clock, now, undefined, clockGrace(g, P2P_CLOCK_TOLERANCE_MS), lag()), now)) return;
    }
  }

  /** Nachgeholte Züge nach einem Ende ohne Zug: sie zählen nur, wenn sie selbst zum Ergebnis führen. */
  function overrule(actions: Action[], now: number) {
    const g = v.game!;
    let s = withoutUnmoved(g.s);
    const done: Action[] = [];
    for (const a of actions) {
      const n = play(s, a);
      if (!n) return;
      s = n;
      done.push(a);
      if (s.result) break;
    }
    if (!s.result) return;
    v.game = { ...g, s, actions: [...g.actions, ...done] };
    settleEnded(now);
  }

  /** Passt ein Ergebnis ohne Zug zu dem, was dieses Gerät selbst gesehen hat? `awayMs`: so lange fehlte die Verbindung. */
  function observed(g: Game, r: GameResult, awayMs: number, now: number): boolean {
    if (r.reason === 'disconnect') return awayMs >= ABANDON_TIMEOUT_MS - P2P_CLOCK_TOLERANCE_MS;
    if (r.reason === 'agreement') return r.winner === null && (v.drawOffer === 'outgoing' || v.drawOffer === 'accepted');
    const c = v.clock;
    if (!c || c.tc === 'none') return false;
    // Ein festgestellter Abbruch hat die Uhr angehalten; für den Zeitablauf zählt sie weiter.
    const running = c.running || (g.s.result?.reason === 'disconnect' && g.actions.length > 0);
    const left = c.ms[c.active] - (running ? now - c.lastTick : 0);
    const expected = timeoutResult(g.s, c.active);
    return left <= P2P_CLOCK_TOLERANCE_MS && r.winner === expected.winner && r.reason === expected.reason;
  }

  /** Ergebnis des Gegners nach dem Wiederverbinden (schon geprüft), nach den nachgeholten Zügen. `cameBack`: Wir waren
   *  beim Wiederverbinden selbst gerade lange weg gewesen. true = wir haben anders entschieden, er muss es erfahren. */
  function peerEnd(theirs: GameResult, awayMs: number, cameBack = false, now = Date.now()) {
    let g = v.game;
    // Ein Ende ohne Zug stellt gewertet nur der Server fest
    if (!g || g.decided !== undefined || (o.ranked.rankedOn(g) && !endedByMove(theirs))) return;
    beat(now); // die Meldung kann vor dem ersten Takt nach dem Aufwachen ankommen
    g = v.game!;
    // Frisch aufgewacht zählt der Schlaf als eigene Abwesenheit, auch wenn die Trennung erst jetzt auffiel.
    const away = slept && now - slept.woke <= ABANDON_TIMEOUT_MS ? Math.max(awayMs, now - slept.from) : awayMs;
    const goneAs = cameBack || g.returnedAt !== undefined ? g.me ?? undefined : undefined;
    const r = mergeResults(g.s.result, theirs, observed(g, theirs, away, now), goneAs);
    if (!r || r === g.s.result) return;
    if (!g.s.result) {
      finish(r, now);
      return r.winner !== theirs.winner;
    }
    v.game = { ...g, s: { ...g.s, result: r } };
  }

  /** Ergebnis, das der Server verbucht hat: gilt auch gegen ein abweichendes eigenes. */
  function verdict(result: 'w' | 'b' | 'd', reason?: ServerReason, now = Date.now()) {
    const g = v.game;
    if (!g) return;
    const r = serverResult(result, reason);
    v.game = { ...g, decided: reason ?? '' };
    if (!g.s.result) finish(r, now);
    else if (g.s.result.winner !== r.winner) v.game = { ...v.game, s: { ...g.s, result: r } };
  }

  /** Der Server hat die Partie ohne Wertung beendet: Brett sperren und Uhr anhalten; sie zählt nirgends mit. */
  function abandoned(now = Date.now()) {
    const g = v.game;
    if (!g || g.s.result) return;
    if (v.clock) v.clock = clockStop(v.clock, now);
    v.drawOffer = 'none';
    v.disconnectedAt = null;
    v.game = { ...g, unrated: true, s: { ...g.s, result: { winner: null, reason: 'agreement' } } };
  }

  /** Flagge vom Gegner: nur, wenn die Uhr auch hier innerhalb der P2P-Toleranz abgelaufen ist. */
  function remoteFlag(c: Color, now = Date.now()) {
    const g = v.game;
    if (!g || g.s.result || o.ranked.rankedOn(g) || !v.clock || v.clock.tc === 'none') return;
    if (clockRemaining(v.clock, c, now) > P2P_CLOCK_TOLERANCE_MS) return;
    const f = flagSide(v.clock, g.s, c, now);
    v.clock = f.clock;
    finish(f.result, now);
  }

  /** Takt (alle 100 ms, solange eine Online-Partie, Uhr oder Abbruch-Frist läuft): eigener Schlaf, Zeitablauf und Ende
   *  durch Abbruch (Sieg durch Abgang des Gegners oder eigene Niederlage nach langer Abwesenheit). */
  function tick(now = Date.now()) {
    const before = lastBeat;
    beat(now);
    v.clockNow = now;
    const cut = !!v.game?.start && offline();
    if (cut) offlineSince ??= before; // ab dem letzten Takt mit Verbindung, ein Schlaf direkt davor zählt mit
    else if (offlineSince !== null) {
      comeBack(now, offlineSince);
      offlineSince = null;
    }
    const g = v.game;
    if (!g || g.s.result) return;
    // Nur mit Verbindung: Sonst liefe das Lebenszeichen über eine Abwesenheit hinweg
    if (g.start && !cut && now - aliveAt >= 1000) { aliveAt = now; o.alive?.(); }
    // Nach der Remis-Zusage stellt nur der Anbieter den Ablauf der eigenen Uhr fest: er entscheidet, ob das Remis noch
    // rechtzeitig kam. Schweigt er, verliert er selbst nach einer langen Frist auf Zeit.
    const accepted = v.drawOffer === 'accepted';
    if (v.clock?.running && !(accepted && v.clock.active === g.me) && !o.ranked.rankedOn(g)) {
      // Online entscheidet zuerst, wer am Zug ist, der Gegner erst nach einer Frist: sein Zug kann noch unterwegs sein.
      const grace = !g.id || v.clock.active === g.me ? 0 : accepted ? ACCEPTED_FLAG_GRACE_MS : P2P_CLOCK_TOLERANCE_MS;
      const theirs = !!g.id && v.clock.active !== g.me;
      const flagged = clockCheckFlag(v.clock, now, grace, theirs ? lag() : 0);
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
      const winner = forfeitAgainstMe(view(g)) ? other(g.me!) : g.me;
      v.disconnectedAt = null;
      finish({ winner, reason: 'disconnect' }, now);
    }
  }

  /** Gesicherte Partie zum Zeitpunkt `now`; null ohne laufende lokale, Bot- oder Kampagnen-Partie. */
  function save(now = Date.now()): SavedGame | null {
    const g = v.game;
    if (!g || g.start || g.id || g.s.result) return null;
    const c = v.clock;
    return {
      v: 1, r: encodeReplay({ w: g.s.loadout.w, b: g.s.loadout.b, actions: g.actions, p960: g.s.c960?.n }),
      names: g.names && [g.names.w, g.names.b], me: g.me, format: g.format, tc: g.tc,
      ...(c && c.tc !== 'none' ? { ms: { w: clockRemaining(c, 'w', now), b: clockRemaining(c, 'b', now) } } : {}),
      ...(g.bot?.id ? { bot: g.bot.id } : {}),
      ...(g.campaign !== undefined ? { campaign: g.campaign } : {}),
    };
  }

  /** Gesicherte Partie fortsetzen; die Uhr der Seite am Zug läuft ab `now` weiter. false = keine gesicherte Partie. */
  function resume(raw: unknown, now = Date.now()): boolean {
    const p = parseSavedGame(raw);
    if (!p) return false;
    const g = p.game;
    beginGame(g, g.tc, { flipped: g.me === 'b', countStart: false, persistNow: false }, now);
    // Die Uhr läuft ab dem ersten Zug (createClock) und steht bei der Seite am Zug.
    if (v.clock && p.ms) v.clock = { ...v.clock, ms: p.ms, active: g.s.turn, running: g.actions.length > 0, lastTick: now };
    return true;
  }

  return { view, reset, start, startLocal, startBot, openReplay, finish, own, remote, catchup, peerEnd, verdict, abandoned, remoteFlag, tick, save, persist, resume };
}
