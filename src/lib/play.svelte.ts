// Lokale Partie, Bot, Offener Draft, Replay und die Zugabwicklung. Zustand: `app` (session.svelte.ts).
import { prefs } from './prefs.svelte';
import { sanitizeLoadout, other, type Action, type Color, type Kind, type Loadout } from '../core/chess';
import { cleanName, makeNonce } from './protocol';
import { applyDraftMove, botDraftMove, draftSeat, createDraft, draftLoadouts, draftProgress, isDraftComplete, rollLoadoutUnlike, rollMirrorLoadout, restartPlan, type DraftSlot, type GameFormat } from './modes';
import { type TimeControlId } from './clock';
import { createMatch, readSavedGame } from './match';
import { saveRecord } from './onlineRecord';
import { createBotClient } from './botClient';
import { counter } from './telemetry';
import { trackGame, type GameMode, type Live } from './counter';
import { canSendEmote, emoteLabel, type EmoteId } from './emotes';
import type { ReplayData } from './replay';
import { botById, botReaction, defaultBot, type BotId, type BotEvent } from './bots';
import { CHAPTERS, chapterAfter } from './campaign';
import { humanThinkMs } from './ui';
import { ACH_KEY, readAch } from './achievements';
import { progressInput, readGamesStarted, recordCampaignWin, recordGameStarted } from './progress';
import { readJson, removeKey, writeJson, writeText } from './storage';
import { FIRST_GAME, firstResult, showFirstGameEnd, type FirstResult } from './onboarding';
import { type DraftSession, BOT_ELO_KEY, LAST_BOT_KEY, SAVED_KEY, app, preferredBot, saveBotPick } from './session.svelte';
import { canSend, finishOnlineDraft, hostStart, latency, leave, send } from './online.svelte';
import { log, rankedLog, rankedOn } from './ranked.svelte';
import { startsViaServer } from './rankedLog';
import { createDraw } from './draw';
import { onlineDraftStep } from './onlineDraft';

// Web Worker Bot und Analyse
export const botClient = createBotClient();
let botReqGen = 0;
let lastEmoteSentAt = -Infinity;
let reactionSeq = 0;
/** Bewertung der letzten Bot-Suche aus Sicht des Bots (für Sprüche nach groben Fehlern). */
let botEval: number | null = null;

/** Partie-Sitzung (match.ts) mit `app`; Netz, Wertung und Speicher über Ports (ADR 0002). */
export const match = createMatch({
  view: app,
  send: { act: (id, p) => send.act(id, p), flag: (id, c) => send.flag(id, c) },
  canSend: () => canSend(),
  latency: () => latency(),
  alive: () => saveRecord(app),
  ranked: { log: (g) => log(g), rankedOn: (g) => rankedOn(g) },
  cancelBot,
  persist: {
    writeSaved: (saved) => { if (saved) writeJson(SAVED_KEY, saved); else removeKey(SAVED_KEY); },
    recordGameStarted,
    gamesStarted: readGamesStarted,
    recordCampaignWin: (ch) => { const before = app.campaignDone; app.campaignDone = recordCampaignWin(ch, before); return before; },
    readBotRating: () => app.botRating,
    writeBotRating: (r) => { app.botRating = r; writeJson(BOT_ELO_KEY, r); },
    readAch,
    writeAch: (next) => { writeJson(ACH_KEY, next); },
    progressInput: (now) => progressInput(app.campaignDone, now),
    onBotEnd: (botId, botColor, won) => {
      if (showFirstGameEnd({ gamesStarted: readGamesStarted(), bot: true, campaign: app.game?.campaign })) rememberFirst(firstResult(botId, won === false)); // `won`: Sieg des Bots (null = Remis)
      botSays(botId, botColor, { kind: 'end', won });
    },
  },
});
export const matchView = match.view;
export const onact = (a: Action) => match.own(a);
/** Remis-Angebot (draw.ts) mit `app`. */
export const { offer: offerDraw, reply: replyDraw } = createDraw({
  view: app,
  matchView,
  log: (g) => log(g),
  finish: (r) => match.finish(r),
  send: { drawOffer: (p) => send.drawOffer(p), drawReply: (p) => send.drawReply(p) },
});

// ---------- Hilfsfunktionen ----------
export function cancelBot() {
  botReqGen++;
  app.botThinking = false;
  botClient.cancel(); // beendet auch eine laufende Partieanalyse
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

export function startCampaign(idx: number) {
  const ch = CHAPTERS[idx];
  startBotGame(ch.me, ch.bot, 'w', defaultBot(ch.level).id, 'free', 'none', null, idx);
}

// ---------- Lokal & Bot ----------
/** Zufällige Chess960-Nummer, wenn eingeschaltet (Zufall nur hier in der Oberfläche, nie in chess.ts). */
const roll960 = (): number | null => (app.c960 ? Math.floor(Math.random() * 960) : null);

export function startLocalGame(wLo: Loadout, bLo: Loadout, format: GameFormat, tc: TimeControlId, n960 = roll960()) {
  match.startLocal(wLo, bLo, format, tc, n960 ?? undefined);
}

export function startBotGame(wLo: Loadout, bLo: Loadout, humanColor: Color, id: BotId, format: GameFormat, tc: TimeControlId, n960 = roll960(), campaign?: number) {
  botEval = null;
  match.startBot(wLo, bLo, humanColor, id, cleanName(app.name, app.tr.defaultPlayer), format, tc, n960 ?? undefined, campaign);
  setTimeout(() => botSays(id, other(humanColor), { kind: 'start' }), 700);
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

/** Stand der ersten Partie festhalten und die Vorwahl nachziehen. */
function rememberFirst(first: FirstResult) {
  saveBotPick({ first });
  app.botId = preferredBot();
}

/** Zuletzt gewählter Bot (Vorauswahl beim nächsten Besuch, Revanche auf der Startseite). */
function rememberBot() {
  app.lastBot = app.botId;
  saveBotPick({ chosen: app.botId });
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

/** Einführung: „Erste Partie“ gegen den festen Bot, Weiß, ohne Uhr, mit den festen Karten (onboarding.ts); der Bot nie mit denselben, damit die Hinweise erscheinen. */
export function startFirstGame() {
  rememberFirst(firstResult(FIRST_GAME.bot, false)); // auch eine nie beendete erste Partie führt zu diesem Bot
  startBotGame(FIRST_GAME.loadout, sanitizeLoadout(rollLoadoutUnlike(makeNonce(), FIRST_GAME.loadout)), 'w', FIRST_GAME.bot, 'free', 'none', null);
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
  if (ds.mode === 'online') {
    const ranked = startsViaServer(app.ranked) ? rankedLog() : null;
    return onlineDraftStep({ view: app, send, finish: finishOnlineDraft, ...(ranked ? { signed: ranked.draft } : {}) }, phase, slot, kind);
  }
  const by = ds.mode === 'local' ? draftProgress(ds.state).actor : draftSeat(ds, app.isHost);
  if (!by) return;
  const next = applyDraftMove(ds.state, by, { phase, slot, kind });
  if (!next) return;
  const updated = { ...ds, state: next };
  app.draftSession = updated;
  finishDraftIfDone(updated);
}
export const handleDraftBan = (slot: DraftSlot, kind: Kind) => handleDraftMove('ban', slot, kind);
export const handleDraftPick = (slot: DraftSlot, kind: Kind | null) => handleDraftMove('pick', slot, kind);

// ---------- Replay ----------
export function openReplay(rep: ReplayData) {
  match.openReplay(rep);
}

export function leaveReplay() {
  cancelBot();
  app.game = null;
  history.replaceState(null, '', location.pathname + location.search);
  app.screen = 'home';
}

/** Neue Partie mit denselben Einstellungen; `swap` = Revanche mit getauschten Farben, `botId` = anderer Bot-Gegner. */
export function restart(swap: boolean, botId?: BotId) {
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
    const nxt = chapterAfter(g.campaign, won, CHAPTERS.length);
    if (nxt !== 'done') return startCampaign(nxt);
    app.game = null; // Sieg im letzten Kapitel: Abschluss statt neuer Partie
    app.screen = 'campaign';
    return;
  }
  const plan = restartPlan({ format: g.format, me: g.me, loadout: g.s.loadout }, swap, makeNonce());
  if (plan.kind === 'draft') {
    app.draftSession = g.bot && plan.me
      ? { mode: 'bot', state: createDraft(), tc: g.tc, botId: botId ?? g.bot.id ?? defaultBot(g.bot.level).id, myColor: plan.me }
      : { mode: 'local', state: createDraft(), tc: g.tc };
    app.screen = 'draft';
  } else if (g.bot && plan.me) {
    startBotGame(plan.w, plan.b, plan.me, botId ?? g.bot.id ?? defaultBot(g.bot.level).id, g.format, g.tc);
  } else {
    startLocalGame(plan.w, plan.b, g.format, g.tc);
  }
}

export function toMenu() {
  if (app.game?.start) return leave();
  match.persist(); // Restzeit beim Verlassen, nicht beim letzten Zug
  cancelBot();
  app.game = null;
  app.screen = 'home';
}

// ---------- Gesicherte Partie ----------
/** Gesicherte Partie für die Startseite: fortsetzbar, der Grund, warum nicht, oder null = keine. */
export function storedGame() {
  const raw = readJson(SAVED_KEY, null);
  return raw === null ? null : readSavedGame(raw);
}

/** Nur auf Wunsch des Spielers, nachdem die Startseite erklärt hat, warum die Partie nicht mehr geht. */
export const removeSavedGame = () => removeKey(SAVED_KEY);

export function continueSaved() {
  botEval = null;
  match.resume(readJson(SAVED_KEY, null));
}

export function leaveDraft() {
  clearTimeout(app.botDraftTimer);
  const ds = app.draftSession;
  app.draftSession = null;
  if (ds?.mode === 'online') app.screen = 'lobby';
  else if (ds?.mode === 'bot') app.screen = 'botSetup';
  else app.screen = 'localSetup';
}

/** Effekte der Partie: Tageszähler, Seitenwechsel-Sicherung, Draft-Bot, Bot-Züge, Schachuhr. Einmal aus App.svelte aufrufen. */
export function initPlayEffects() {
  // Anonyme Tageszähler: Start, Ende und Abbruch jeder Partie (counter.ts)
  let live: Live | null = null;
  $effect(() => {
    const g = app.game;
    const mode: GameMode | null = !g || g.unrated || app.screen === 'replay' ? null
      : g.bot ? 'bot'
      : g.start ? (rankedOn(g) ? 'ranked' : 'online')
      : 'local';
    const r = trackGame(live, g && mode ? { mode, format: g.format, ply: g.s.ply, over: !!g.s.result } : null);
    live = r.live;
    for (const [event, key] of r.events) counter.send(event, key);
  });

  // Gesicherte Partie beim Verbergen/Schließen der Seite festhalten (einmal registriert, ohne Reaktivität auf app.game);
  // online zählt der Stand auch als letztes Lebenszeichen
  $effect(() => {
    const persistNow = () => { match.persist(); if (navigator.onLine) saveRecord(app); };
    const hide = () => { if (document.visibilityState === 'hidden') persistNow(); };
    document.addEventListener('visibilitychange', hide);
    addEventListener('pagehide', persistNow);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      removeEventListener('pagehide', persistNow);
    };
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

  // ---------- Schachuhr, 60s-Abbruch-Timer & Takt der Online-Partie ----------
  $effect(() => {
    const g = app.game;
    const tickClock = app.screen === 'game' && !!g && !g.s.result && !!app.clock && app.clock.running;
    const tickAbandon = app.screen === 'game' && !!g?.start && !g.s.result && app.peerGone && app.disconnectedAt !== null;
    // Auch ohne Uhr: an Lücken im Takt erkennt match.ts, dass das Gerät geschlafen hat.
    const tickOnline = !!g?.start && !g.s.result;
    if (!tickClock && !tickAbandon && !tickOnline) return;

    const id = setInterval(() => match.tick(Date.now()), 100);
    return () => clearInterval(id);
  });

}
