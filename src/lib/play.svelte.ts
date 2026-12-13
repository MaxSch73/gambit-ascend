// Lokale Partie, Bot, Offener Draft, Replay und die Zugabwicklung. Zustand: `app` (session.svelte.ts).
import { untrack } from 'svelte';
import { prefs } from './prefs.svelte';
import { newGame, play, sanitizeLoadout, other, type Action, type Color, type GameResult, type Kind, type Loadout, type State } from '../core/chess';
import { cleanName, makeNonce, type MatchStart } from './protocol';
import { applyDraftMove, botDraftMove, createDraft, draftLoadouts, draftProgress, isDraftComplete, rollMirrorLoadout, restartPlan, type DraftSlot, type GameFormat } from './modes';
import { clockCheckFlag, clockStop, createClock, flagSide, isAbandoned, timedAction, type TimeControlId } from './clock';
import { createBotClient } from './botClient';
import { counter } from './telemetry';
import { trackGame, type GameMode, type Live } from './counter';
import { canSendEmote, emoteLabel, type EmoteId } from './emotes';
import type { ReplayData } from './replay';
import { BOT_RATING, rateVsBot } from './botRating';
import { botById, botReaction, defaultBot, type BotId, type BotEvent } from './bots';
import { CHAPTERS } from './campaign';
import { humanThinkMs, replayStates } from './ui';
import { ACH_KEY, gameFacts, readAch, updateAch } from './achievements';
import { readBasicsSolved, BASICS_TASKS } from './basics';
import { dailyStatus } from './progress';
import { dayNumber } from './puzzles';
import { writeJson, writeText } from './storage';
import { markStep } from './onboarding.svelte';
import { type DraftSession, CAMPAIGN_KEY, BOT_ELO_KEY, LAST_BOT_KEY, app } from './session.svelte';
import { canSend, finishOnlineDraft, hostStart, leave, send } from './online.svelte';
import { log, rankedOn } from './ranked.svelte';
import { forfeitPending, mayOfferDraw, type MatchView } from './matchRules';

/** Ausschnitt der Partie für die Regeln in matchRules.ts; derselbe für Anzeige und Durchsetzung. */
export function matchView(g: NonNullable<typeof app.game>): MatchView {
  return {
    over: !!g.s.result, online: !!g.start, bot: !!g.bot, ranked: rankedOn(g), myTurn: g.s.turn === g.me,
    peerGone: app.peerGone, disconnectedAt: app.disconnectedAt, canSend: canSend(), handedOver: app.handedOver,
    drawPending: app.drawOffer !== 'none',
  };
}

// Web Worker Bot und Analyse
export const botClient = createBotClient();
let botReqGen = 0;
let lastEmoteSentAt = -Infinity;
let reactionSeq = 0;
/** Bewertung der letzten Bot-Suche aus Sicht des Bots (für Sprüche nach groben Fehlern). */
let botEval: number | null = null;

// ---------- Hilfsfunktionen ----------
export function resetMatchExtras(tc: TimeControlId) {
  app.drawOffer = 'none';
  app.disconnectedAt = null;
  clearTimeout(app.reactionTimers.w);
  clearTimeout(app.reactionTimers.b);
  app.reactions = {};
  const now = Date.now();
  app.clockNow = now;
  app.clock = tc !== 'none' ? createClock(tc, now) : null;
}

export function cancelBot() {
  botReqGen++;
  if (app.botThinking) {
    app.botThinking = false;
    botClient.cancel();
  }
}

export function finishGame(result: GameResult) {
  const g = app.game;
  if (!g || g.s.result) return;
  cancelBot();
  app.drawOffer = 'none';
  if (app.clock) app.clock = clockStop(app.clock, Date.now());
  app.game = { ...g, s: { ...g.s, result } };
}

export function rerollMirror() {
  app.mirrorSeed = makeNonce();
}

export function resolveBotColor(): Color {
  if (app.botColorPref === 'w' || app.botColorPref === 'b') return app.botColorPref;
  return Math.random() < 0.5 ? 'w' : 'b';
}

export function botSays(id: BotId, color: Color, e: BotEvent) {
  const emote = botReaction(botById(id), e);
  if (emote && !app.emotesMuted && app.screen === 'game') showReaction(color, emote);
}

export function showReaction(color: Color, id: EmoteId) {
  const text = emoteLabel(id, prefs.lang);
  app.reactions = { ...app.reactions, [color]: { text, seq: ++reactionSeq } };
  clearTimeout(app.reactionTimers[color]);
  app.reactionTimers[color] = setTimeout(() => {
    const next = { ...app.reactions };
    delete next[color];
    app.reactions = next;
  }, 3200);
}

export function sendEmote(id: EmoteId) {
  const g = app.game;
  if (!g) return;
  const now = Date.now();
  if (!canSendEmote(lastEmoteSentAt, now)) return;
  lastEmoteSentAt = now;
  const col = g.me ?? g.s.turn;
  showReaction(col, id);
  if (g.id) send.emote(g.id, id);
}

export function offerDraw() {
  const g = app.game;
  if (!g || !mayOfferDraw(matchView(g))) return;
  if (g.id) {
    app.drawOffer = 'outgoing';
    // Gewertet: Zustimmung signieren, damit der Server das Remis werten kann (ungewertet: keine Signatur)
    void log(g).ownDraw(g.s).then((sig) => send.drawOffer(sig ? { match: g.id, sig } : { match: g.id }));
  } else {
    // Lokal: Banner für den Gegner zur Bestätigung
    app.drawOffer = 'incoming';
  }
}

export function replyDraw(accept: boolean) {
  const g = app.game;
  if (!g || g.s.result || app.drawOffer !== 'incoming') return;
  app.drawOffer = 'none';
  if (g.id) {
    void (accept ? log(g).ownDraw(g.s) : Promise.resolve('')).then((sig) => {
      send.drawReply(sig ? { match: g.id, accept, sig } : { match: g.id, accept });
    });
  }
  if (accept) finishGame({ winner: null, reason: 'agreement' });
}

export function startCampaign(idx: number) {
  const ch = CHAPTERS[idx];
  markStep('campaign');
  startBotGame(ch.me, ch.bot, 'w', defaultBot(ch.level).id, 'free', 'none', null);
  app.game = { ...app.game!, campaign: idx };
}

// ---------- Lokal & Bot ----------
/** Zufällige Chess960-Nummer, wenn eingeschaltet (Zufall nur hier in der Oberfläche, nie in chess.ts). */
const roll960 = (): number | null => (app.c960 ? Math.floor(Math.random() * 960) : null);

export function startLocalGame(wLo: Loadout, bLo: Loadout, format: GameFormat, tc: TimeControlId, n960 = roll960()) {
  cancelBot();
  app.hideResult = false;
  resetMatchExtras(tc);
  app.game = { s: newGame(wLo, bLo, n960 ?? undefined), names: null, me: null, actions: [], format, tc };
  app.flipped = false;
  app.screen = 'game';
}

export function startBotGame(wLo: Loadout, bLo: Loadout, humanColor: Color, id: BotId, format: GameFormat, tc: TimeControlId, n960 = roll960()) {
  cancelBot();
  app.hideResult = false;
  resetMatchExtras(tc);
  const bot = botById(id);
  const botLbl = bot.name;
  const myLbl = cleanName(app.name, app.tr.defaultPlayer);
  const names: Record<Color, string> = humanColor === 'w' ? { w: myLbl, b: botLbl } : { w: botLbl, b: myLbl };
  app.game = { s: newGame(wLo, bLo, n960 ?? undefined), names, me: humanColor, actions: [], format, tc, bot: { level: bot.level, id: bot.id } };
  botEval = null;
  setTimeout(() => botSays(bot.id, other(humanColor), { kind: 'start' }), 700);
  app.flipped = humanColor === 'b';
  app.screen = 'game';
}

export function beginLocalSetup() {
  if (app.localFormat === 'mirror') {
    const lo = app.mirrorLoadout;
    startLocalGame(lo, lo, 'mirror', app.localTc);
  } else if (app.localFormat === 'draft') {
    app.draftSession = { mode: 'local', state: createDraft(), tc: app.localTc };
    app.screen = 'draft';
  } else {
    app.screen = 'pickW';
  }
}

/** Zuletzt gewählter Bot (Vorauswahl beim nächsten Besuch, Revanche auf der Startseite). */
function rememberBot() {
  app.lastBot = app.botId;
  writeText(LAST_BOT_KEY, app.botId);
}

export function beginBotSetup() {
  rememberBot();
  const humanColor = resolveBotColor();
  if (app.botFormat === 'mirror') {
    const lo = app.mirrorLoadout;
    startBotGame(lo, lo, humanColor, app.botId, 'mirror', app.botTc);
  } else if (app.botFormat === 'draft') {
    app.draftSession = { mode: 'bot', state: createDraft(), tc: app.botTc, botId: app.botId, myColor: humanColor };
    app.screen = 'draft';
  } else {
    startFreeBotGame(humanColor);
  }
}

/** Eigene Karten (sanitizeLoadout) gegen eine zufällige Auswahl des Bots, ohne Zwischenschritt. */
function startFreeBotGame(humanColor: Color) {
  const myLo = sanitizeLoadout(app.loadout);
  const botLo = rollMirrorLoadout(makeNonce());
  startBotGame(humanColor === 'w' ? myLo : botLo, humanColor === 'b' ? myLo : botLo, humanColor, app.botId, 'free', app.botTc);
}

/** Startseite: zwei Klicks bis zur Partie (Bot wählen, starten). Karten aus der Standardauswahl, Farbe und Zeit wie eingestellt. */
export function quickStartBot() {
  rememberBot();
  startFreeBotGame(resolveBotColor());
}

// ---------- Offener Draft ----------
export function finishDraftIfDone(ds: DraftSession) {
  if (!isDraftComplete(ds.state)) return;
  const los = draftLoadouts(ds.state);
  if (ds.mode === 'local') {
    app.draftSession = null;
    startLocalGame(los.w, los.b, 'draft', ds.tc);
  } else if (ds.mode === 'bot') {
    app.draftSession = null;
    startBotGame(los.w, los.b, ds.myColor, ds.botId, 'draft', ds.tc);
  } else {
    finishOnlineDraft(ds); // Partiebeginn aus beiden Nonces bildet der Raum (room.ts)
  }
}

/** Eigener Schritt beim Abwechselnd-Wählen; wer am Zug ist, prüft `applyDraftMove`. */
function handleDraftMove(phase: 'ban' | 'pick', slot: DraftSlot, kind: Kind | null) {
  const ds = app.draftSession;
  if (!ds) return;
  if (ds.mode === 'online' && (!app.peerConnected || app.peerGone)) return;
  const by = ds.mode === 'local' ? draftProgress(ds.state).actor : ds.mode === 'bot' ? ds.myColor : app.isHost ? ds.hostColor : other(ds.hostColor);
  if (!by) return;
  const prevStep = ds.state.step;
  const next = applyDraftMove(ds.state, by, { phase, slot, kind });
  if (!next) return;
  const updated = { ...ds, state: next };
  app.draftSession = updated;
  if (ds.mode === 'online') {
    const payload = { matchId: ds.matchId, step: prevStep, slot, kind };
    if (phase === 'ban') send.draftBan(payload); else send.draftPick(payload);
  }
  finishDraftIfDone(updated);
}
export const handleDraftBan = (slot: DraftSlot, kind: Kind) => handleDraftMove('ban', slot, kind);
export const handleDraftPick = (slot: DraftSlot, kind: Kind | null) => handleDraftMove('pick', slot, kind);

// ---------- Replay ----------
export function openReplay(rep: ReplayData) {
  cancelBot();
  app.hideResult = true;
  resetMatchExtras('none');
  app.game = {
    s: rep.states[rep.states.length - 1],
    names: rep.names,
    me: null,
    actions: rep.actions,
    format: 'free',
    tc: 'none',
  };
  app.flipped = false;
  app.screen = 'replay';
}

export function leaveReplay() {
  app.game = null;
  history.replaceState(null, '', location.pathname + location.search);
  app.screen = 'home';
}

export function applyStart(
  start: MatchStart,
  state: State,
  actions: Action[],
  id: string,
  key: string,
  format: GameFormat = 'free',
  tc: TimeControlId = 'none',
) {
  const me: Color = app.isHost ? start.hostColor : other(start.hostColor);
  cancelBot();
  app.hideResult = false;
  resetMatchExtras(tc);
  // Gleiche Namen (z. B. beide „Spieler“ / „Player“) wären mehrdeutig: dann Farben zeigen.
  const names = start.w.name === start.b.name ? null : { w: start.w.name, b: start.b.name };
  app.game = { s: state, names, me, start, actions, id, key, format, tc };
  app.flipped = me === 'b';
  app.screen = 'game';
}

/** Neue Partie mit denselben Einstellungen; `swap` = Revanche mit getauschten Farben. */
export function restart(swap: boolean) {
  const g = app.game;
  if (!g) return;
  cancelBot();
  if (g.start) {
    if (app.isHost) {
      app.onlineFormat = g.format;
      app.onlineTc = g.tc;
      hostStart(swap ? other(g.start.hostColor) : g.start.hostColor);
    } else {
      app.game = null;
      app.screen = 'lobby';
    }
    return;
  }
  if (g.campaign !== undefined) {
    const won = g.s.result?.winner === g.me;
    return startCampaign(won ? Math.min(g.campaign + 1, CHAPTERS.length - 1) : g.campaign);
  }
  const plan = restartPlan({ format: g.format, me: g.me, loadout: g.s.loadout }, swap, makeNonce());
  if (plan.kind === 'draft') {
    app.draftSession = g.bot && plan.me
      ? { mode: 'bot', state: createDraft(), tc: g.tc, botId: g.bot.id ?? defaultBot(g.bot.level).id, myColor: plan.me }
      : { mode: 'local', state: createDraft(), tc: g.tc };
    app.screen = 'draft';
  } else if (g.bot && plan.me) {
    startBotGame(plan.w, plan.b, plan.me, g.bot.id ?? defaultBot(g.bot.level).id, g.format, g.tc);
  } else {
    startLocalGame(plan.w, plan.b, g.format, g.tc);
  }
}

export function toMenu() {
  if (app.game?.start) return leave();
  cancelBot();
  app.game = null;
  app.screen = 'home';
}

export function leaveDraft() {
  clearTimeout(app.botDraftTimer);
  const ds = app.draftSession;
  app.draftSession = null;
  if (ds?.mode === 'online') app.screen = 'lobby';
  else if (ds?.mode === 'bot') app.screen = 'botSetup';
  else app.screen = 'localSetup';
}

export function onact(a: Action) {
  const g = app.game;
  if (!g || g.s.result || app.handedOver) return;
  const now = Date.now();
  const ply = g.s.ply;
  const n = play(g.s, a);
  if (!n) return;
  if (a.t === 'resign') cancelBot();
  const r = timedAction(g.s, n, a, app.clock, now);
  app.clock = r.clock;
  if (r.flagged) {
    finishGame(r.state.result!);
    if (g.id) send.flag(g.id, r.flagged);
    return;
  }
  app.drawOffer = 'none';
  app.game = { ...g, s: r.state, actions: [...g.actions, a] };
  const sentMs = r.ms;
  // Ohne bestätigten Gegner bleibt der Zug lokal; nach dem Wiederverbinden holt `catchup` ihn nach.
  const payload = sentMs !== undefined ? { ply, a, ms: sentMs } : { ply, a };
  if (g.id) {
    // Gewertet: erst signieren, dann senden (der Gegner nimmt nur signierte Züge an)
    void log(g).own(g.s, a).then((sig) => {
      send.act(g.id!, sig ? { ...payload, sig } : payload);
    });
  }
}

/** Effekte der Partie: Bot-Elo, Kampagne, Draft-Bot, Bot-Züge, Schachuhr. Einmal aus App.svelte aufrufen. */
export function initPlayEffects() {
  // Anonyme Tageszähler: Start, Ende und Abbruch jeder Partie (counter.ts)
  let live: Live | null = null;
  $effect(() => {
    const g = app.game;
    const mode: GameMode | null = !g || app.screen === 'replay' ? null
      : g.bot ? 'bot'
      : g.start ? (app.ranked && (!app.ranked.gameId || app.ranked.gameId === g.id) ? 'ranked' : 'online')
      : 'local';
    const r = trackGame(live, g && mode ? { mode, format: g.format, ply: g.s.ply, over: !!g.s.result } : null);
    live = r.live;
    for (const [event, key] of r.events) counter.send(event, key);
  });

  // Bot-Elo: jede beendete Bot-Partie zählt genau einmal (delta markiert sie als gewertet)
  $effect(() => {
    const g = app.game;
    if (!g?.bot || !g.s.result || !g.me || g.bot.delta !== undefined) return;
    const w = g.s.result.winner;
    const cur = untrack(() => app.botRating);
    const oppElo = g.bot.id ? botById(g.bot.id).elo : BOT_RATING[g.bot.level];
    const r = rateVsBot(cur, oppElo, w === null ? 0.5 : w === g.me ? 1 : 0);
    if (g.bot.id) untrack(() => botSays(g.bot!.id!, other(g.me!), { kind: 'end', won: w === null ? null : w !== g.me }));
    app.botRating = r;
    writeJson(BOT_ELO_KEY, app.botRating);
    markStep('game');
    app.game = { ...g, bot: { ...g.bot, delta: Math.round(r.rating) - Math.round(cur.rating) } };
  });

  // Erfolge: jede beendete Partie mit eigener Seite (Bot, online) wird genau einmal ausgewertet (ach markiert sie)
  $effect(() => {
    const g = app.game;
    if (!g?.s.result || !g.me || g.ach !== undefined || app.screen !== 'game') return;
    const lo = g.s.loadout;
    const facts = gameFacts(replayStates(lo.w, lo.b, g.actions, g.s.c960?.n), g.actions, g.me);
    const { next, fresh } = updateAch(readAch(), { game: facts, ...progressInput() }, dayNumber(new Date()));
    writeJson(ACH_KEY, next);
    app.game = { ...g, ach: fresh };
  });

  // Kampagne: Sieg schaltet das nächste Kapitel frei
  $effect(() => {
    const g = app.game;
    if (g?.campaign === undefined || !g.s.result || g.s.result.winner !== g.me) return;
    const done = Math.max(untrack(() => app.campaignDone), g.campaign + 1);
    if (done !== untrack(() => app.campaignDone)) {
      app.campaignDone = done;
      writeJson(CAMPAIGN_KEY, done);
    }
  });

  // Bot macht im Offenen Draft automatisch nach ~350 ms seinen Bann/Pick
  $effect(() => {
    clearTimeout(app.botDraftTimer);
    const ds = app.draftSession;
    if (app.screen !== 'draft' || !ds || ds.mode !== 'bot') return;
    const prog = draftProgress(ds.state);
    if (prog.phase === 'done' || prog.actor === ds.myColor) return;
    app.botDraftTimer = setTimeout(() => {
      const cur = app.draftSession;
      if (!cur || cur.mode !== 'bot' || cur.state.step !== ds.state.step) return;
      const actor = draftProgress(cur.state).actor;
      const m = botDraftMove(cur.state, Math.random());
      const next = actor && m ? applyDraftMove(cur.state, actor, m) : null;
      if (!next) return;
      const updated = { ...cur, state: next };
      app.draftSession = updated;
      finishDraftIfDone(updated);
    }, 350);
    return () => clearTimeout(app.botDraftTimer);
  });

  // ---------- Web Worker Bot ----------
  $effect(() => {
    const g = app.game;
    if (app.screen !== 'game' || !g?.bot || !g.me || g.s.result || g.s.turn === g.me) {
      app.botThinking = false;
      return;
    }
    const gen = ++botReqGen;
    app.botThinking = true;
    const targetPly = g.s.ply;
    const snap = g.s;
    const level = g.bot.level;
    const id = g.bot.id;
    const botColor = snap.turn;
    // Sichtbares Nachdenken: menschlich gestreut, nie kürzer als die Suche selbst
    const until = performance.now() + humanThinkMs(snap, level, Math.random());
    botClient.requestMove(snap, level, { bot: id }).then((res) => {
      if (gen !== botReqGen) return;
      // Spruch, wenn der letzte Zug des Gegners die Bewertung aus Sicht des Bots stark verschoben hat
      if (id && res) {
        const now = res.score * (botColor === 'w' ? 1 : -1);
        if (botEval !== null) botSays(id, botColor, { kind: 'move', before: botEval, after: now });
        botEval = now;
      }
      setTimeout(() => {
        if (gen !== botReqGen) return;
        app.botThinking = false;
        const cur = app.game;
        if (!cur || cur !== g || cur.s.ply !== targetPly || cur.s.result) return;
        if (res?.action) onact(res.action);
      }, Math.max(0, until - performance.now()));
    });
  });

  // ---------- Schachuhr & 60s-Abbruch-Timer ----------
  $effect(() => {
    const g = app.game;
    const tickClock = app.screen === 'game' && !!g && !g.s.result && !!app.clock && app.clock.running;
    const tickAbandon = app.screen === 'game' && !!g?.start && !g.s.result && app.peerGone && app.disconnectedAt !== null;
    if (!tickClock && !tickAbandon) return;

    const id = setInterval(() => {
      const now = Date.now();
      app.clockNow = now;
      const cur = app.game;
      if (!cur || cur.s.result) return;
      if (app.clock && app.clock.running) {
        const flagged = clockCheckFlag(app.clock, now);
        if (flagged) {
          const f = flagSide(app.clock, cur.s, flagged, now);
          app.clock = f.clock;
          finishGame(f.result);
          if (cur.id) send.flag(cur.id, flagged);
          return;
        }
      }
      // Sieg durch Abgang des Gegners; Ausnahme gewertet und selbst am Zug (forfeitPending)
      if (forfeitPending(matchView(cur)) && isAbandoned(app.disconnectedAt, now)) {
        app.disconnectedAt = null;
        finishGame({ winner: cur.me, reason: 'disconnect' });
      }
    }, 100);
    return () => clearInterval(id);
  });

}

/** Fortschritt für die Erfolge (Grundkurs, Kampagne, Tagesrätsel-Serie). */
export function progressInput() {
  const solved = new Set(readBasicsSolved());
  return {
    basicsDone: BASICS_TASKS.length > 0 && BASICS_TASKS.every((t) => solved.has(t.id)),
    campaignDone: app.campaignDone >= CHAPTERS.length,
    dailyStreak: dailyStatus().streak,
  };
}
