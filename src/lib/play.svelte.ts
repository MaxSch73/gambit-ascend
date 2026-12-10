// Lokale Partie, Bot, Offener Draft, Replay und die Zugabwicklung. Zustand: `app` (session.svelte.ts).
import { untrack } from 'svelte';
import { prefs } from './prefs.svelte';
import { newGame, play, sanitizeLoadout, other, type Action, type Color, type GameResult, type Kind, type Loadout, type State } from '../core/chess';
import { cleanName, deriveMatchKey, makeNonce, type MatchStart, type PlayerSide } from './protocol';
import { canDraftBan, canDraftPick, createDraft, seed960, draftBan, draftLoadouts, draftPick, draftProgress, isDraftComplete, rollMirrorLoadout, restartPlan, type DraftSlot, type DraftState, type GameFormat } from './modes';
import { clockAdvanceMove, clockCheckFlag, clockStop, createClock, isAbandoned, timeoutResult, type TimeControlId } from './clock';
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
import { hostStart, leave } from './online.svelte';
import { rankedOn, signRec, addRecs } from './ranked.svelte';
const DRAFT_SLOTS: readonly DraftSlot[] = ['evo', 'hero', 'champ'];
const PIECE_KINDS: readonly Kind[] = ['p', 'n', 'b', 'r'];
const CHAMP_KINDS: readonly Kind[] = ['k', 'q'];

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
  if (g.id && app.peerConnected && app.seatShown) app.net?.send('emote', { match: g.id, id });
}

export function offerDraw() {
  const g = app.game;
  if (!g || g.s.result || g.bot || app.drawOffer !== 'none') return;
  if (g.id) {
    if (!app.peerConnected || !app.seatShown || app.peerGone) return;
    app.drawOffer = 'outgoing';
    if (rankedOn(g) && g.me) {
      void signRec({ ply: g.s.ply, kind: 'draw', by: g.me }).then((rec) => {
        addRecs([rec]);
        app.net?.send('draw-offer', { match: g.id, sig: rec.sig });
      });
    } else {
      app.net?.send('draw-offer', { match: g.id });
    }
  } else {
    // Lokal: Banner für den Gegner zur Bestätigung
    app.drawOffer = 'incoming';
  }
}

export function replyDraw(accept: boolean) {
  const g = app.game;
  if (!g || g.s.result || app.drawOffer !== 'incoming') return;
  app.drawOffer = 'none';
  if (accept && rankedOn(g) && g.me) {
    // Gewertet: Zustimmung signieren, damit der Server das Remis werten kann
    void signRec({ ply: g.s.ply, kind: 'draw', by: g.me }).then((rec) => {
      addRecs([rec]);
      if (app.peerConnected && app.seatShown) app.net?.send('draw-reply', { match: g.id, accept, sig: rec.sig });
    });
  } else if (g.id && app.peerConnected && app.seatShown) {
    app.net?.send('draw-reply', { match: g.id, accept });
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
export function botDraftStep(d: DraftState): DraftState | null {
  const prog = draftProgress(d);
  if (prog.phase === 'done') return null;
  if (prog.phase === 'ban') {
    const cands: { slot: DraftSlot; kind: Kind }[] = [];
    for (const slot of DRAFT_SLOTS) {
      const kinds = slot === 'champ' ? CHAMP_KINDS : PIECE_KINDS;
      for (const kind of kinds) {
        if (canDraftBan(d, slot, kind)) cands.push({ slot, kind });
      }
    }
    if (!cands.length) return null;
    const pick = cands[Math.floor(Math.random() * cands.length)];
    return draftBan(d, pick.slot, pick.kind);
  }
  const cands: { slot: DraftSlot; kind: Kind | null }[] = [];
  for (const slot of DRAFT_SLOTS) {
    const kinds = slot === 'champ' ? CHAMP_KINDS : PIECE_KINDS;
    for (const kind of kinds) {
      if (canDraftPick(d, slot, kind)) cands.push({ slot, kind });
    }
  }
  if (!cands.length) {
    for (const slot of DRAFT_SLOTS) {
      if (canDraftPick(d, slot, null)) cands.push({ slot, kind: null });
    }
  }
  if (!cands.length) return null;
  const pick = cands[Math.floor(Math.random() * cands.length)];
  return draftPick(d, pick.slot, pick.kind);
}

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
    if (!ds.hostNonce || !ds.guestNonce) return;
    const hostSide: PlayerSide = { name: ds.hostName, loadout: ds.hostColor === 'w' ? los.w : los.b };
    const guestSide: PlayerSide = { name: ds.guestName, loadout: ds.hostColor === 'w' ? los.b : los.w };
    const start: MatchStart =
      ds.hostColor === 'w'
        ? { w: hostSide, b: guestSide, hostColor: 'w' }
        : { w: guestSide, b: hostSide, hostColor: 'b' };
    if (ds.c960) start.p960 = seed960(ds.hostNonce, ds.guestNonce);
    const key = deriveMatchKey(ds.matchId, ds.hostNonce, ds.guestNonce);
    app.draftSession = null;
    begin(start, ds.matchId, key, 'draft', ds.tc);
  }
}

export function handleDraftBan(slot: DraftSlot, kind: Kind) {
  const ds = app.draftSession;
  if (!ds) return;
  const prog = draftProgress(ds.state);
  if (prog.phase !== 'ban' || !prog.actor) return;
  if (ds.mode === 'bot' && prog.actor !== ds.myColor) return;
  if (ds.mode === 'online') {
    const myCol = app.isHost ? ds.hostColor : other(ds.hostColor);
    if (prog.actor !== myCol || !app.peerConnected || app.peerGone) return;
  }
  const prevStep = ds.state.step;
  const next = draftBan(ds.state, slot, kind);
  if (!next) return;
  const updated = { ...ds, state: next };
  app.draftSession = updated;
  if (ds.mode === 'online') app.net?.send('draft-ban', { matchId: ds.matchId, step: prevStep, slot, kind });
  finishDraftIfDone(updated);
}

export function handleDraftPick(slot: DraftSlot, kind: Kind | null) {
  const ds = app.draftSession;
  if (!ds) return;
  const prog = draftProgress(ds.state);
  if (prog.phase !== 'pick' || !prog.actor) return;
  if (ds.mode === 'bot' && prog.actor !== ds.myColor) return;
  if (ds.mode === 'online') {
    const myCol = app.isHost ? ds.hostColor : other(ds.hostColor);
    if (prog.actor !== myCol || !app.peerConnected || app.peerGone) return;
  }
  const prevStep = ds.state.step;
  const next = draftPick(ds.state, slot, kind);
  if (!next) return;
  const updated = { ...ds, state: next };
  app.draftSession = updated;
  if (ds.mode === 'online') app.net?.send('draft-pick', { matchId: ds.matchId, step: prevStep, slot, kind });
  finishDraftIfDone(updated);
}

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

/** Neue Partie mit dem gerade verbundenen Gegner: er kennt unseren Sitz schon. */
export function begin(start: MatchStart, id: string, key: string, format: GameFormat, tc: TimeControlId) {
  applyStart(start, newGame(start.w.loadout, start.b.loadout, start.p960), [], id, key, format, tc);
  app.seatShown = true;
  app.peerN = 0;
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
  let nextClock = app.clock;
  let sentMs: number | undefined;

  if (a.t === 'resign') {
    cancelBot();
    if (nextClock) nextClock = clockStop(nextClock, now);
  } else if (nextClock && nextClock.tc !== 'none') {
    const adv = clockAdvanceMove(nextClock, g.s.turn, now);
    if (adv.flagged) {
      app.clock = clockStop(adv, now);
      finishGame(timeoutResult(g.s, adv.flagged));
      if (g.id && app.peerConnected && app.seatShown) app.net?.send('flag', { match: g.id, c: adv.flagged });
      return;
    }
    nextClock = adv;
    sentMs = adv.ms[g.s.turn];
  }

  const n = play(g.s, a);
  if (!n) return;
  app.drawOffer = 'none';
  app.clock = nextClock && n.result ? clockStop(nextClock, now) : nextClock;
  app.game = { ...g, s: n, actions: [...g.actions, a] };
  // Ohne bestätigten Gegner bleibt der Zug lokal; nach dem Wiederverbinden holt `catchup` ihn nach.
  const payload = sentMs !== undefined ? { ply, a, ms: sentMs } : { ply, a };
  if (rankedOn(g)) {
    // Gewertet: erst signieren, dann senden (der Gegner nimmt nur signierte Züge an)
    void signRec({ ply, kind: 'act', by: a.t === 'resign' ? a.c : g.s.turn, action: a }).then((rec) => {
      addRecs([rec]);
      if (app.game?.id === g.id && app.peerConnected && app.seatShown) app.net?.send('act', { ...payload, sig: rec.sig });
    });
  } else if (g.id && app.peerConnected && app.seatShown) {
    app.net?.send('act', payload);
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
      const next = botDraftStep(cur.state);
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
          app.clock = clockStop({ ...app.clock, flagged, ms: { ...app.clock.ms, [flagged]: 0 } }, now);
          finishGame(timeoutResult(cur.s, flagged));
          if (cur.id && app.peerConnected && app.seatShown) app.net?.send('flag', { match: cur.id, c: flagged });
          return;
        }
      }
      // Gewertet und selbst am Zug: kein Sieg durch Warten, sondern weiterziehen. Dann läuft beim Server seine Uhr.
      if (cur.start && app.peerGone && app.disconnectedAt !== null && isAbandoned(app.disconnectedAt, now) && !(rankedOn(cur) && cur.s.turn === cur.me)) {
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
