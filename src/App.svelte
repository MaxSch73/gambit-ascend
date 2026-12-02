<script lang="ts">
  import { untrack } from 'svelte';
  import Game, { type ClockView, type DrawControl, type EmoteControl, type Reaction } from './Game.svelte';
  import Picker from './Picker.svelte';
  import DraftBoard from './DraftBoard.svelte';
  import RulesDrawer from './RulesDrawer.svelte';
  import AccountPanel from './AccountPanel.svelte';
  import {
    account, initAccount, joinQueue, leaderboard, leaveQueue, leaveQueueOnExit, loadMatch, matchKeys, onlineEnabled,
    pollQueue, registerKey, reportSetup, submitRanked,
    type Profile, type RankedMatch,
  } from './lib/account.svelte';
  import { actionKey, newKeyPair, recordText, signText, verifyText, type RankedRecord } from './core/ranked';
  import CardDiagram from './lib/CardDiagram.svelte';
  import Icon from './lib/Icon.svelte';
  import { pieceUrl } from './lib/pieces';
  import { prefs, PIECE_SETS, nextPieces, nextTheme, toggleLang, toggleSound } from './lib/prefs.svelte';
  import {
    botLevelName, champCopy, connReadyText, evoCopy, formatDesc, formatName, formatResultReason, heroCopy,
    netErrorText, pieceName, piecesAria, t, themeAria, themeName as getThemeName, timeControlName, winsText, type NetErrorKey,
  } from './lib/i18n';
  import { unlockAudio } from './lib/sound';
  import {
    newGame, play, sanitizeLoadout, other,
    type Action, type Color, type GameResult, type Kind, type Loadout, type State,
  } from './core/chess';
  import {
    applyCatchup,
    checkSeatProof,
    cleanName,
    commitLoadout,
    compatTag,
    deriveMatchKey,
    isToken,
    makeNonce,
    parseMatchRecord,
    seatProof,
    validateRemoteAct,
    verifyCommit,
    type MatchRecord,
    type MatchStart,
    type PlayerSide,
  } from './lib/protocol';
  import {
    canDraftBan,
    canDraftPick,
    combineMirrorSeed,
    createDraft,
    draftBan,
    draftLoadouts,
    draftPick,
    draftProgress,
    isDraftComplete,
    rollMirrorLoadout,
    restartPlan,
    type DraftSlot,
    type DraftState,
    type GameFormat,
  } from './lib/modes';
  import {
    abandonRemaining,
    clockAdvanceMove,
    clockCheckFlag,
    clockRemaining,
    clockStop,
    createClock,
    isAbandoned,
    isTimeControlId,
    P2P_CLOCK_TOLERANCE_MS,
    TIME_CONTROLS,
    timeoutResult,
    type ClockState,
    type TimeControlId,
  } from './lib/clock';
  import { createBotClient } from './lib/botClient';
  import type { BotLevel } from './lib/bot';
  import { canSendEmote, emoteLabel, isValidEmoteId, type EmoteId } from './lib/emotes';
  import { decodeReplay, REPLAY_HASH_PREFIX, type ReplayData } from './lib/replay';
  import { PUZZLES } from './lib/puzzles';
  import { BOT_RATING, rate, sanitizeBotRating } from './lib/elo';
  import { BOTS, botById, botReaction, defaultBot, type BotId, type BotEvent } from './lib/bots';
  import BotPortrait from './lib/BotPortrait.svelte';
  import { CHAPTERS, sanitizeProgress } from './lib/campaign';
  import { cardStats, humanThinkMs, replayStates } from './lib/ui';
  import { keysWithPrefix, readJson, readSession, readText, removeKey, writeJson, writeSession, writeText } from './lib/storage';
  import { connect, parseRoom, newRoomCode, type Net } from './net';

  /** Online-Partien tragen `id` und `key` (geheimer Partieschlüssel für den Sitz-Nachweis). */
  type GameSession = {
    s: State;
    names: Record<Color, string> | null;
    me: Color | null;
    start?: MatchStart;
    actions: Action[];
    id?: string;
    key?: string;
    format: GameFormat;
    tc: TimeControlId;
    /** Bot-Partie: Stärkegruppe und Bot mit Charakter (src/lib/bots.ts; fehlt bei älteren gespeicherten Partien). */
    bot?: { level: BotLevel; id?: BotId; delta?: number };
    /** Kapitel der Kampagne (Index in CHAPTERS). */
    campaign?: number;
  };
  /** Ein verschicktes Commitment samt dem, was es verbirgt. */
  type Sent = { lo: Loadout; nonce: string; commit: string };
  type PendingHost = {
    id: string;
    hostColor: Color;
    name: string;
    mine: Sent;
    guestCommit: string;
    format: 'free' | 'mirror';
    tc: TimeControlId;
  };
  type PendingGuest = {
    id: string;
    start: MatchStart;
    key: string;
    format: 'free' | 'mirror';
    tc: TimeControlId;
  };
  type DraftSession =
    | { mode: 'local'; state: DraftState; tc: TimeControlId }
    | { mode: 'bot'; state: DraftState; tc: TimeControlId; botId: BotId; myColor: Color }
    | {
        mode: 'online';
        state: DraftState;
        tc: TimeControlId;
        matchId: string;
        hostColor: Color;
        hostName: string;
        guestName: string;
        hostNonce: string;
        guestNonce: string;
      };

  const COMPAT = compatTag(__RULES_HASH__);
  const MATCH_PREFIX = 's27:match:';
  const MATCH_TTL = 3 * 24 * 60 * 60 * 1000;
  const ADMIT_MS = 8000;
  const recKey = (code: string, host: boolean) => MATCH_PREFIX + code + (host ? ':h' : ':g');

  const DEFAULT_LOADOUT: Loadout = { evo: 'n', hero: 'b', champ: 'k' };
  const FORMATS: readonly GameFormat[] = ['mirror', 'draft', 'free'];
  const PUZZLE_IDS = new Set(PUZZLES.map((p) => p.id));
  const DRAFT_SLOTS: readonly DraftSlot[] = ['evo', 'hero', 'champ'];
  const PIECE_KINDS: readonly Kind[] = ['p', 'n', 'b', 'r'];
  const CHAMP_KINDS: readonly Kind[] = ['k', 'q'];

  function readPuzzleCount(): number {
    const arr = readJson<string[]>('s27:puzzles', [], (raw) =>
      Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && PUZZLE_IDS.has(x)) : [],
    );
    return arr.length;
  }

  function isGameFormat(x: unknown): x is GameFormat {
    return x === 'mirror' || x === 'draft' || x === 'free';
  }

  const tr = $derived(t(prefs.lang));
  let screen = $state<
    'home' | 'localSetup' | 'botSetup' | 'pickW' | 'handoff' | 'pickB' | 'draft' | 'lobby' | 'game' | 'replay' | 'puzzles' | 'campaign' | 'queue' | 'leaderboard'
  >('home');
  let showAccount = $state(false);
  // Gewertete Partie übersteht Neuladen des Tabs (sessionStorage, nur für denselben Raum)
  /**
   * Gewertete Partie. `key`: eigenes Signaturpaar (privat nur in sessionStorage), `gameId`: die gewertete Partie im
   * Raum (Revanchen zählen nicht), `recs`: alle bekannten signierten Einträge, `sent`: so viele davon hat der Server,
   * `done`: der Server hat entschieden.
   */
  let ranked = $state<(RankedMatch & {
    key?: { pub: string; priv: JsonWebKey }; oppKey?: string; gameId?: string;
    recs?: RankedRecord[]; sent?: number; done?: boolean;
  }) | null>(
    (() => {
      try {
        const r = JSON.parse(readSession('s27:ranked') ?? 'null');
        return r && typeof r.id === 'string' && typeof r.room === 'string' && location.hash.includes(r.room) ? r : null;
      } catch {
        return null;
      }
    })(),
  );
  $effect(() => {
    if (ranked) writeSession('s27:ranked', JSON.stringify(ranked));
    else writeSession('s27:ranked', 'null');
  });
  let queueSince = $state<number | null>(null);
  let queueErr = $state<string | null>(null);
  let rankTc = $state<TimeControlId>('5+0');
  let rankFormat = $state<GameFormat>('mirror');
  let board = $state<Profile[] | null>(null);
  void initAccount();

  // Angemeldet: Profilname ist der Spielername
  $effect(() => {
    const n = account.profile?.name;
    if (n) name = n;
  });

  async function startQueue() {
    queueErr = null;
    try {
      queueSince = Date.now();
      const id = await joinQueue(rankTc, rankFormat);
      if (id) await enterRanked(id);
    } catch (e) {
      queueSince = null;
      queueErr = e instanceof Error ? e.message : String(e);
    }
  }

  async function cancelQueue() {
    queueSince = null;
    await leaveQueue().catch(() => {});
  }

  async function enterRanked(id: string) {
    const m = await loadMatch(id);
    if (!m) return;
    queueSince = null;
    // Signaturschlüssel an die eigene Seite binden. Klappt das nicht, läuft die Partie, wird aber nicht gewertet.
    const key = await newKeyPair().then(async (k) => (await registerKey(m.id, k.pub), k)).catch(() => undefined);
    ranked = { ...m, key };
    onlineFormat = m.format as GameFormat;
    onlineTc = m.tc as TimeControlId;
    // Weiß eröffnet den Raum und startet die Partie automatisch
    await openRoom(m.room, m.color === 'w');
  }

  // Warteschlange: alle 2 s nachsehen, ob ein Gegner gefunden wurde
  $effect(() => {
    if (queueSince === null || screen !== 'queue') return;
    const iv = setInterval(async () => {
      try {
        const id = await pollQueue();
        if (id && queueSince !== null) await enterRanked(id);
      } catch {
        // nächster Versuch in 2 s
      }
    }, 2000);
    return () => clearInterval(iv);
  });
  let queueNow = $state(Date.now());
  $effect(() => {
    if (queueSince === null) return;
    const iv = setInterval(() => (queueNow = Date.now()), 1000);
    return () => clearInterval(iv);
  });

  async function openLeaderboard() {
    screen = 'leaderboard';
    board = null;
    board = await leaderboard().catch(() => []);
  }
  const CAMPAIGN_KEY = 's27:campaign';
  let campaignDone = $state(readJson(CAMPAIGN_KEY, 0, sanitizeProgress));
  let name = $state(readText('s27:name', t(prefs.lang).defaultPlayer));
  let loadout = $state<Loadout>(readJson('s27:loadout', DEFAULT_LOADOUT, sanitizeLoadout));
  let loadoutB = $state<Loadout>({ evo: 'p', hero: 'r', champ: 'q' });
  let game = $state.raw<GameSession | null>(null);
  let hideResult = $state(false);
  let gameView = $state<ReturnType<typeof Game>>();
  let flipped = $state(false);
  let joinInput = $state('');
  let showRules = $state(false);
  let puzzleSolved = $state(readPuzzleCount());
  const BOT_ELO_KEY = 's27:botElo';
  let botRating = $state(readJson(BOT_ELO_KEY, sanitizeBotRating(null), sanitizeBotRating));
  let puzzleMode = $state<'all' | 'tutorial' | 'daily' | 'rush'>('all');

  // Format- & Modus-Einstellungen
  let localFormat = $state<GameFormat>('mirror');
  let localTc = $state<TimeControlId>('none');
  let botId = $state<BotId>(defaultBot(2).id);
  let botColorPref = $state<'w' | 'b' | 'random'>('w');
  let botFormat = $state<GameFormat>('mirror');
  let botTc = $state<TimeControlId>('none');
  // svelte-ignore state_referenced_locally
  let onlineFormat = $state<GameFormat>(ranked ? (ranked.format as GameFormat) : 'mirror');
  // svelte-ignore state_referenced_locally
  let onlineTc = $state<TimeControlId>(ranked ? (ranked.tc as TimeControlId) : 'none');
  let mirrorSeed = $state(makeNonce());
  const mirrorLoadout = $derived(rollMirrorLoadout(mirrorSeed));

  // Offener Draft
  let draftSession = $state<DraftSession | null>(null);
  let botDraftTimer: ReturnType<typeof setTimeout> | undefined;

  // Web Worker Bot & Analyse
  const botClient = createBotClient();
  let botThinking = $state(false);
  let botReqGen = 0;

  // Schachuhr & Abbruch-Timer
  let clock = $state<ClockState | null>(null);
  let clockNow = $state(Date.now());
  let disconnectedAt = $state<number | null>(null);

  // Remis-Angebot & Emotes
  let drawOffer = $state<'none' | 'outgoing' | 'incoming'>('none');
  let emotesMuted = $state(false);
  let reactions = $state<Partial<Record<Color, Reaction>>>({});
  let lastEmoteSentAt = -Infinity;
  let reactionSeq = 0;
  let reactionTimers: Partial<Record<Color, ReturnType<typeof setTimeout>>> = {};

  // Online-Zustand & Commit-Reveal (online-hardening)
  let net: Net | null = null;
  let roomGen = 0;
  let nonce = makeNonce();
  let lastLoKey = '';
  let helloSeq = 0;
  let sent: Sent[] = []; // die letzten zwei verschickten Commitments
  let pendingHost: PendingHost | null = null;
  let pendingGuest: PendingGuest | null = null;
  let revealedUnstarted = false; // Gast hat aufgedeckt, aber die Partie begann nicht
  let startTimer: ReturnType<typeof setTimeout> | undefined;
  let admitTimer: ReturnType<typeof setTimeout> | undefined;

  // Pro Verbindung (neu bei jedem Beitritt eines Peers)
  let connSeq = 0;
  let myChal = '';
  let peerChal = '';
  let replied = false;
  let seatShown = false; // Gegner weiß, dass wir in der aktuellen Partie sitzen
  let peerN: number | null = null; // Aktionsanzahl des Gegners laut `resume`
  let copyTimer: ReturnType<typeof setTimeout> | undefined;

  let room = $state('');
  let isHost = $state(false);
  let peerConnected = $state(false);
  let peerName = $state<string | null>(null);
  let peerCommit = $state<string | null>(null);
  let peerGone = $state(false);
  let starting = $state(false);
  let netErrorKey = $state<NetErrorKey | null>(null);
  let copyState = $state<'copied' | 'selected' | null>(null);
  let netKind = $state<'p2p' | 'local' | null>(null);
  let linkEl: HTMLInputElement | undefined = $state();
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  const netError = $derived(netErrorKey ? netErrorText(netErrorKey, prefs.lang) : null);
  const copyFeedback = $derived(copyState === 'copied' ? tr.copied : copyState === 'selected' ? tr.linkSelected : '');
  const gameNames = $derived(game?.names ?? { w: tr.white, b: tr.black });

  const clockView = $derived.by<ClockView | null>(() => {
    if (!clock || clock.tc === 'none') return null;
    return {
      ms: {
        w: clockRemaining(clock, 'w', clockNow),
        b: clockRemaining(clock, 'b', clockNow),
      },
      active: clock.active,
      running: clock.running,
    };
  });

  // Bot-Elo: jede beendete Bot-Partie zählt genau einmal (delta markiert sie als gewertet)
  $effect(() => {
    const g = game;
    if (!g?.bot || !g.s.result || !g.me || g.bot.delta !== undefined) return;
    const w = g.s.result.winner;
    const cur = untrack(() => botRating);
    const oppElo = g.bot.id ? botById(g.bot.id).elo : BOT_RATING[g.bot.level];
    const r = rate(cur.rating, oppElo, w === null ? 0.5 : w === g.me ? 1 : 0, cur.games);
    if (g.bot.id) untrack(() => botSays(g.bot!.id!, other(g.me!), { kind: 'end', won: w === null ? null : w !== g.me }));
    botRating = { rating: r, games: cur.games + 1 };
    writeJson(BOT_ELO_KEY, botRating);
    game = { ...g, bot: { ...g.bot, delta: r - cur.rating } };
  });

  // Kampagne: Sieg schaltet das nächste Kapitel frei
  $effect(() => {
    const g = game;
    if (g?.campaign === undefined || !g.s.result || g.s.result.winner !== g.me) return;
    const done = Math.max(untrack(() => campaignDone), g.campaign + 1);
    if (done !== untrack(() => campaignDone)) {
      campaignDone = done;
      writeJson(CAMPAIGN_KEY, done);
    }
  });

  function startCampaign(idx: number) {
    const ch = CHAPTERS[idx];
    startBotGame(ch.me, ch.bot, 'w', defaultBot(ch.level).id, 'free', 'none');
    game = { ...game!, campaign: idx };
  }

  // ---------- Gewertete Partie: signierte Züge an den Server (src/core/ranked.ts, Edge Function „ranked“) ----------
  // Jeder eigene Zug wird signiert und mit Signatur an den Gegner geschickt; Züge des Gegners gelten nur mit gültiger
  // Signatur. Beide reichen alles beim Server ein, der nachspielt und wertet. Ein Ergebnis melden muss niemand.
  const rankedOn = (g: typeof game) => !!ranked?.key && !ranked.done && !!g?.id && g.id === ranked.gameId;
  const rankedLive = $derived(!!ranked?.key && !ranked.done && !!ranked.gameId);

  // Erste Partie im Raum ist die gewertete: Karten melden, sobald sie aufgedeckt sind
  $effect(() => {
    const g = game;
    const r = ranked;
    if (!r || r.gameId || !g?.id || !g.me) return;
    ranked = { ...r, gameId: g.id };
    if (r.key) setupSent = reportSetup(r.id, g.s.loadout).catch(() => {});
  });
  /** Karten müssen beim Server sein, bevor der erste eigene Zug ankommt (report_setup nimmt sie nur bis Halbzug 2). */
  let setupSent: Promise<void> = Promise.resolve();

  async function oppKey(): Promise<string | null> {
    for (let i = 0; i < 10; i++) {
      const r = ranked;
      if (!r) return null;
      if (r.oppKey) return r.oppKey;
      const k = (await matchKeys(r.id).catch(() => null))?.[other(r.color)];
      if (k) {
        if (ranked?.id === r.id) ranked = { ...ranked, oppKey: k };
        return k;
      }
      await new Promise((res) => setTimeout(res, 1000));
    }
    return null;
  }
  async function signRec(rec: Omit<RankedRecord, 'sig'>): Promise<RankedRecord> {
    const r = ranked!;
    return { ...rec, sig: await signText(r.key!.priv, recordText(r.id, rec)) };
  }
  async function checkRec(rec: RankedRecord): Promise<boolean> {
    const id = ranked?.id, k = await oppKey();
    return !!id && !!k && verifyText(k, recordText(id, rec), rec.sig);
  }
  function addRecs(recs: RankedRecord[]) {
    if (!ranked || !recs.length) return;
    ranked = { ...ranked, recs: [...(ranked.recs ?? []), ...recs] };
    void flushRanked();
  }
  /** Signatur zu Aktion Nr. i (Index = Halbzug, die Aufgabe ist immer die letzte Aktion). */
  function sigFor(i: number, a: Action): string {
    return ranked?.recs?.find((r) => r.kind === 'act' && r.ply === i && r.action && actionKey(r.action) === actionKey(a))?.sig ?? '';
  }
  let flushing = false;
  async function flushRanked() {
    const r = ranked;
    if (!r?.key || r.done || flushing) return;
    const batch = (r.recs ?? []).slice(r.sent ?? 0, (r.sent ?? 0) + 60);
    flushing = true;
    try {
      await setupSent;
      const status = await submitRanked(r.id, batch);
      if (ranked?.id === r.id) ranked = { ...ranked, sent: (ranked.sent ?? 0) + batch.length, done: status !== 'active' };
    } catch {
      // nächster Versuch beim nächsten Zug oder Lebenszeichen
    } finally {
      flushing = false;
    }
    if (ranked?.id === r.id && !ranked.done && (ranked.recs?.length ?? 0) > (ranked.sent ?? 0)) void flushRanked();
  }
  // Lebenszeichen alle 20 s, auch nach Partieende, bis der Server entschieden hat (Zeit, Abwesenheit)
  $effect(() => {
    if (!rankedLive) return;
    const iv = setInterval(() => void flushRanked(), 20_000);
    return () => clearInterval(iv);
  });

  // Tab zu während der Suche: sofort aus der Warteschlange
  $effect(() => {
    const exit = () => { if (queueSince !== null) leaveQueueOnExit(); };
    addEventListener('pagehide', exit);
    return () => removeEventListener('pagehide', exit);
  });

  // Gewertete Partie: Gastgeber (Weiß) startet automatisch, sobald der Gegner da ist
  $effect(() => {
    if (!ranked || ranked.gameId || screen !== 'lobby' || !isHost || !peerConnected || starting || game) return;
    if (onlineFormat !== 'draft' && !peerCommit) return;
    hostStart('w');
  });

  const resultCards = $derived.by(() => {
    const g = game;
    if (!g?.s.result) return null;
    const lo = g.s.loadout;
    return { lo, st: cardStats(replayStates(lo.w, lo.b, g.actions), g.actions) };
  });

  const forfeitSecs = $derived.by<number | null>(() => {
    if (!game?.start || game.s.result || !peerGone || disconnectedAt === null) return null;
    if (rankedOn(game) && game.s.turn === game.me) return null;
    return Math.ceil(abandonRemaining(disconnectedAt, clockNow) / 1000);
  });

  const drawControl = $derived.by<DrawControl | null>(() => {
    const g = game;
    if (!g || g.bot || screen === 'replay') return null;
    const canOffer = !g.s.result && (!g.start || (peerConnected && seatShown && !peerGone));
    return {
      incoming: drawOffer === 'incoming',
      outgoing: drawOffer === 'outgoing',
      canOffer,
      onoffer: offerDraw,
      onreply: replyDraw,
    };
  });

  const emoteControl = $derived.by<EmoteControl | null>(() => {
    const g = game;
    if (!g?.start || screen === 'replay') return null;
    return {
      muted: emotesMuted,
      onsend: sendEmote,
      ontoggleMute: () => {
        emotesMuted = !emotesMuted;
      },
    };
  });

  const draftNames = $derived.by<Record<Color, string>>(() => {
    const ds = draftSession;
    if (!ds) return { w: tr.white, b: tr.black };
    if (ds.mode === 'local') return { w: tr.white, b: tr.black };
    if (ds.mode === 'bot') {
      const botLbl = botById(ds.botId).name;
      const myLbl = cleanName(name, tr.defaultPlayer);
      return ds.myColor === 'w' ? { w: myLbl, b: botLbl } : { w: botLbl, b: myLbl };
    }
    return ds.hostColor === 'w'
      ? { w: ds.hostName, b: ds.guestName }
      : { w: ds.guestName, b: ds.hostName };
  });

  const draftMyColor = $derived.by<Color | null>(() => {
    const ds = draftSession;
    if (!ds || ds.mode === 'local') return null;
    if (ds.mode === 'bot') return ds.myColor;
    return isHost ? ds.hostColor : other(ds.hostColor);
  });

  let prevLang = prefs.lang;
  $effect(() => {
    const l = prefs.lang;
    document.documentElement.lang = l;
    document.title = t(l).title;
    if (l !== prevLang) {
      const curName = untrack(() => name);
      if (curName === t(prevLang).defaultPlayer) name = t(l).defaultPlayer;
      prevLang = l;
    }
  });

  $effect(() => {
    writeText('s27:name', name);
    writeJson('s27:loadout', loadout);
  });

  $effect(() => {
    return () => {
      clearTimeout(startTimer);
      clearTimeout(admitTimer);
      clearTimeout(copyTimer);
      clearTimeout(botDraftTimer);
      clearTimeout(reactionTimers.w);
      clearTimeout(reactionTimers.b);
      botClient.dispose();
    };
  });

  // ---------- Hilfsfunktionen ----------
  function resetMatchExtras(tc: TimeControlId) {
    drawOffer = 'none';
    disconnectedAt = null;
    clearTimeout(reactionTimers.w);
    clearTimeout(reactionTimers.b);
    reactions = {};
    const now = Date.now();
    clockNow = now;
    clock = tc !== 'none' ? createClock(tc, now) : null;
  }

  function cancelBot() {
    botReqGen++;
    if (botThinking) {
      botThinking = false;
      botClient.cancel();
    }
  }

  function finishGame(result: GameResult) {
    const g = game;
    if (!g || g.s.result) return;
    cancelBot();
    drawOffer = 'none';
    if (clock) clock = clockStop(clock, Date.now());
    game = { ...g, s: { ...g.s, result } };
  }

  function rerollMirror() {
    mirrorSeed = makeNonce();
  }

  function resolveBotColor(): Color {
    if (botColorPref === 'w' || botColorPref === 'b') return botColorPref;
    return Math.random() < 0.5 ? 'w' : 'b';
  }

  /** Bewertung der letzten Bot-Suche aus Sicht des Bots (für Sprüche nach groben Fehlern). */
  let botEval: number | null = null;

  function botSays(id: BotId, color: Color, e: BotEvent) {
    const emote = botReaction(botById(id), e);
    if (emote && !emotesMuted && screen === 'game') showReaction(color, emote);
  }

  function showReaction(color: Color, id: EmoteId) {
    const text = emoteLabel(id, prefs.lang);
    reactions = { ...reactions, [color]: { text, seq: ++reactionSeq } };
    clearTimeout(reactionTimers[color]);
    reactionTimers[color] = setTimeout(() => {
      const next = { ...reactions };
      delete next[color];
      reactions = next;
    }, 3200);
  }

  function sendEmote(id: EmoteId) {
    const g = game;
    if (!g) return;
    const now = Date.now();
    if (!canSendEmote(lastEmoteSentAt, now)) return;
    lastEmoteSentAt = now;
    const col = g.me ?? g.s.turn;
    showReaction(col, id);
    if (g.id && peerConnected && seatShown) net?.send('emote', { match: g.id, id });
  }

  function offerDraw() {
    const g = game;
    if (!g || g.s.result || g.bot || drawOffer !== 'none') return;
    if (g.id) {
      if (!peerConnected || !seatShown || peerGone) return;
      drawOffer = 'outgoing';
      if (rankedOn(g) && g.me) {
        void signRec({ ply: g.s.ply, kind: 'draw', by: g.me }).then((rec) => {
          addRecs([rec]);
          net?.send('draw-offer', { match: g.id, sig: rec.sig });
        });
      } else {
        net?.send('draw-offer', { match: g.id });
      }
    } else {
      // Lokal: Banner für den Gegner zur Bestätigung
      drawOffer = 'incoming';
    }
  }

  function replyDraw(accept: boolean) {
    const g = game;
    if (!g || g.s.result || drawOffer !== 'incoming') return;
    drawOffer = 'none';
    if (accept && rankedOn(g) && g.me) {
      // Gewertet: Zustimmung signieren, damit der Server das Remis werten kann
      void signRec({ ply: g.s.ply, kind: 'draw', by: g.me }).then((rec) => {
        addRecs([rec]);
        if (peerConnected && seatShown) net?.send('draw-reply', { match: g.id, accept, sig: rec.sig });
      });
    } else if (g.id && peerConnected && seatShown) {
      net?.send('draw-reply', { match: g.id, accept });
    }
    if (accept) finishGame({ winner: null, reason: 'agreement' });
  }

  // ---------- Lokal & Bot ----------
  function startLocalGame(wLo: Loadout, bLo: Loadout, format: GameFormat, tc: TimeControlId) {
    cancelBot();
    hideResult = false;
    resetMatchExtras(tc);
    game = { s: newGame(wLo, bLo), names: null, me: null, actions: [], format, tc };
    flipped = false;
    screen = 'game';
  }

  function startBotGame(wLo: Loadout, bLo: Loadout, humanColor: Color, id: BotId, format: GameFormat, tc: TimeControlId) {
    cancelBot();
    hideResult = false;
    resetMatchExtras(tc);
    const bot = botById(id);
    const botLbl = bot.name;
    const myLbl = cleanName(name, tr.defaultPlayer);
    const names: Record<Color, string> = humanColor === 'w' ? { w: myLbl, b: botLbl } : { w: botLbl, b: myLbl };
    game = { s: newGame(wLo, bLo), names, me: humanColor, actions: [], format, tc, bot: { level: bot.level, id: bot.id } };
    botEval = null;
    setTimeout(() => botSays(bot.id, other(humanColor), { kind: 'start' }), 700);
    flipped = humanColor === 'b';
    screen = 'game';
  }

  function beginLocalSetup() {
    if (localFormat === 'mirror') {
      const lo = mirrorLoadout;
      startLocalGame(lo, lo, 'mirror', localTc);
    } else if (localFormat === 'draft') {
      draftSession = { mode: 'local', state: createDraft(), tc: localTc };
      screen = 'draft';
    } else {
      screen = 'pickW';
    }
  }

  function beginBotSetup() {
    const humanColor = resolveBotColor();
    if (botFormat === 'mirror') {
      const lo = mirrorLoadout;
      startBotGame(lo, lo, humanColor, botId, 'mirror', botTc);
    } else if (botFormat === 'draft') {
      draftSession = { mode: 'bot', state: createDraft(), tc: botTc, botId, myColor: humanColor };
      screen = 'draft';
    } else {
      const myLo = sanitizeLoadout(loadout);
      const botLo = rollMirrorLoadout(makeNonce());
      const wLo = humanColor === 'w' ? myLo : botLo;
      const bLo = humanColor === 'b' ? myLo : botLo;
      startBotGame(wLo, bLo, humanColor, botId, 'free', botTc);
    }
  }

  // ---------- Offener Draft ----------
  function botDraftStep(d: DraftState): DraftState | null {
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

  function finishDraftIfDone(ds: DraftSession) {
    if (!isDraftComplete(ds.state)) return;
    const los = draftLoadouts(ds.state);
    if (ds.mode === 'local') {
      draftSession = null;
      startLocalGame(los.w, los.b, 'draft', ds.tc);
    } else if (ds.mode === 'bot') {
      draftSession = null;
      startBotGame(los.w, los.b, ds.myColor, ds.botId, 'draft', ds.tc);
    } else {
      if (!ds.hostNonce || !ds.guestNonce) return;
      const hostSide: PlayerSide = { name: ds.hostName, loadout: ds.hostColor === 'w' ? los.w : los.b };
      const guestSide: PlayerSide = { name: ds.guestName, loadout: ds.hostColor === 'w' ? los.b : los.w };
      const start: MatchStart =
        ds.hostColor === 'w'
          ? { w: hostSide, b: guestSide, hostColor: 'w' }
          : { w: guestSide, b: hostSide, hostColor: 'b' };
      const key = deriveMatchKey(ds.matchId, ds.hostNonce, ds.guestNonce);
      draftSession = null;
      begin(start, ds.matchId, key, 'draft', ds.tc);
    }
  }

  function handleDraftBan(slot: DraftSlot, kind: Kind) {
    const ds = draftSession;
    if (!ds) return;
    const prog = draftProgress(ds.state);
    if (prog.phase !== 'ban' || !prog.actor) return;
    if (ds.mode === 'bot' && prog.actor !== ds.myColor) return;
    if (ds.mode === 'online') {
      const myCol = isHost ? ds.hostColor : other(ds.hostColor);
      if (prog.actor !== myCol || !peerConnected || peerGone) return;
    }
    const prevStep = ds.state.step;
    const next = draftBan(ds.state, slot, kind);
    if (!next) return;
    const updated = { ...ds, state: next };
    draftSession = updated;
    if (ds.mode === 'online') net?.send('draft-ban', { matchId: ds.matchId, step: prevStep, slot, kind });
    finishDraftIfDone(updated);
  }

  function handleDraftPick(slot: DraftSlot, kind: Kind | null) {
    const ds = draftSession;
    if (!ds) return;
    const prog = draftProgress(ds.state);
    if (prog.phase !== 'pick' || !prog.actor) return;
    if (ds.mode === 'bot' && prog.actor !== ds.myColor) return;
    if (ds.mode === 'online') {
      const myCol = isHost ? ds.hostColor : other(ds.hostColor);
      if (prog.actor !== myCol || !peerConnected || peerGone) return;
    }
    const prevStep = ds.state.step;
    const next = draftPick(ds.state, slot, kind);
    if (!next) return;
    const updated = { ...ds, state: next };
    draftSession = updated;
    if (ds.mode === 'online') net?.send('draft-pick', { matchId: ds.matchId, step: prevStep, slot, kind });
    finishDraftIfDone(updated);
  }

  // Bot macht im Offenen Draft automatisch nach ~350 ms seinen Bann/Pick
  $effect(() => {
    clearTimeout(botDraftTimer);
    const ds = draftSession;
    if (screen !== 'draft' || !ds || ds.mode !== 'bot') return;
    const prog = draftProgress(ds.state);
    if (prog.phase === 'done' || prog.actor === ds.myColor) return;
    botDraftTimer = setTimeout(() => {
      const cur = draftSession;
      if (!cur || cur.mode !== 'bot' || cur.state.step !== ds.state.step) return;
      const next = botDraftStep(cur.state);
      if (!next) return;
      const updated = { ...cur, state: next };
      draftSession = updated;
      finishDraftIfDone(updated);
    }, 350);
    return () => clearTimeout(botDraftTimer);
  });

  // ---------- Web Worker Bot ----------
  $effect(() => {
    const g = game;
    if (screen !== 'game' || !g?.bot || !g.me || g.s.result || g.s.turn === g.me) {
      botThinking = false;
      return;
    }
    const gen = ++botReqGen;
    botThinking = true;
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
        botThinking = false;
        const cur = game;
        if (!cur || cur !== g || cur.s.ply !== targetPly || cur.s.result) return;
        if (res?.action) onact(res.action);
      }, Math.max(0, until - performance.now()));
    });
  });

  // ---------- Schachuhr & 60s-Abbruch-Timer ----------
  $effect(() => {
    const g = game;
    const tickClock = screen === 'game' && !!g && !g.s.result && !!clock && clock.running;
    const tickAbandon = screen === 'game' && !!g?.start && !g.s.result && peerGone && disconnectedAt !== null;
    if (!tickClock && !tickAbandon) return;

    const id = setInterval(() => {
      const now = Date.now();
      clockNow = now;
      const cur = game;
      if (!cur || cur.s.result) return;
      if (clock && clock.running) {
        const flagged = clockCheckFlag(clock, now);
        if (flagged) {
          clock = clockStop({ ...clock, flagged, ms: { ...clock.ms, [flagged]: 0 } }, now);
          finishGame(timeoutResult(cur.s, flagged));
          if (cur.id && peerConnected && seatShown) net?.send('flag', { match: cur.id, c: flagged });
          return;
        }
      }
      // Gewertet und selbst am Zug: kein Sieg durch Warten, sondern weiterziehen. Dann läuft beim Server seine Uhr.
      if (cur.start && peerGone && disconnectedAt !== null && isAbandoned(disconnectedAt, now) && !(rankedOn(cur) && cur.s.turn === cur.me)) {
        disconnectedAt = null;
        finishGame({ winner: cur.me, reason: 'disconnect' });
      }
    }, 100);
    return () => clearInterval(id);
  });

  // ---------- Replay ----------
  function openReplay(rep: ReplayData) {
    cancelBot();
    hideResult = true;
    resetMatchExtras('none');
    game = {
      s: rep.states[rep.states.length - 1],
      names: rep.names,
      me: null,
      actions: rep.actions,
      format: 'free',
      tc: 'none',
    };
    flipped = false;
    screen = 'replay';
  }

  function leaveReplay() {
    game = null;
    history.replaceState(null, '', location.pathname + location.search);
    screen = 'home';
  }

  // ---------- Online (online-hardening 100% bewahrt) ----------
  // Ablauf: `hello` (Commitment, Herausforderung, Partie-ID) -> beim Start `reveal-req`/`reveal-res`/`start`.
  // Im Spiegel-Match nutzen beide Nonces aus demselben Commit-Reveal-Handshake für `combineMirrorSeed`.
  // Nach dem Wiederverbinden beweisen beide mit `resume` ihren Sitz und holen fehlende Züge per `catchup` nach.
  // Wer in einer laufenden Partie seinen Sitz nicht beweist, wird abgewiesen (`busy`) und übersprungen.

  async function sendHello() {
    const cur = net;
    if (!cur || cur.closed) return;
    const seq = ++helloSeq;
    const lo = sanitizeLoadout(loadout);
    const n = nonce;
    const commit = await commitLoadout(lo, n);
    if (net !== cur || cur.closed || seq !== helloSeq) return;
    if (sent.at(-1)?.commit !== commit) sent = [...sent.slice(-1), { lo, nonce: n, commit }];
    cur.send('hello', {
      v: COMPAT,
      name: cleanName(name, tr.defaultPlayer),
      commit,
      chal: myChal,
      match: game?.id ?? null,
    });
    if (isHost && screen === 'lobby') {
      cur.send('lobby-cfg', { format: onlineFormat, tc: onlineTc });
    }
  }

  function applyStart(
    start: MatchStart,
    state: State,
    actions: Action[],
    id: string,
    key: string,
    format: GameFormat = 'free',
    tc: TimeControlId = 'none',
  ) {
    const me: Color = isHost ? start.hostColor : other(start.hostColor);
    cancelBot();
    hideResult = false;
    resetMatchExtras(tc);
    // Gleiche Namen (z. B. beide „Spieler“ / „Player“) wären mehrdeutig: dann Farben zeigen.
    const names = start.w.name === start.b.name ? null : { w: start.w.name, b: start.b.name };
    game = { s: state, names, me, start, actions, id, key, format, tc };
    flipped = me === 'b';
    screen = 'game';
  }

  /** Neue Partie mit dem gerade verbundenen Gegner: er kennt unseren Sitz schon. */
  function begin(start: MatchStart, id: string, key: string, format: GameFormat, tc: TimeControlId) {
    applyStart(start, newGame(start.w.loadout, start.b.loadout), [], id, key, format, tc);
    seatShown = true;
    peerN = 0;
  }

  function resetConn() {
    connSeq++;
    clearTimeout(admitTimer);
    myChal = makeNonce();
    peerChal = '';
    replied = false;
    seatShown = false;
    peerN = null;
    peerConnected = false;
    peerName = null;
    peerCommit = null;
  }

  function sendResume(cur: Net) {
    const g = game;
    if (!g?.id || !g.key || !peerChal || seatShown) return;
    cur.send('resume', { match: g.id, n: g.actions.length, proof: seatProof(g.key, peerChal, isHost ? 'h' : 'g') });
    seatShown = true;
    maybeCatchup(cur);
  }

  /** Schickt dem Gegner die Aktionen, die ihm laut `resume` fehlen. */
  function maybeCatchup(cur: Net) {
    const g = game;
    if (!g?.id || !peerConnected || !seatShown || peerN === null || g.actions.length <= peerN) return;
    const from = peerN;
    const actions = g.actions.slice(from);
    cur.send('catchup', rankedOn(g)
      ? { match: g.id, from, actions, sigs: actions.map((a, i) => sigFor(from + i, a)) }
      : { match: g.id, from, actions });
    peerN = g.actions.length;
  }

  function rejectPeer(cur: Net) {
    cur.send('busy', {});
    resetConn();
    peerGone = true;
    if (game?.id && !game.s.result && disconnectedAt === null) disconnectedAt = Date.now();
    if (netErrorKey !== 'versionMismatch') netErrorKey = 'intruder';
    cur.skip();
  }

  async function openRoom(code: string, host: boolean) {
    net?.leave();
    net = null;
    clearTimeout(startTimer);
    const gen = ++roomGen;
    pendingHost = null;
    pendingGuest = null;
    revealedUnstarted = false;
    draftSession = null;
    sent = [];
    nonce = makeNonce();
    lastLoKey = JSON.stringify(loadout);

    room = code;
    isHost = host;
    resetConn();
    peerGone = false;
    starting = false;
    netErrorKey = null;
    netKind = null;
    game = null;
    resetMatchExtras('none');

    if (host) writeSession('s27:host:' + code, '1');
    history.replaceState(null, '', '#room=' + code);
    screen = 'lobby';

    // Eigene gespeicherte Partie in diesem Raum fortsetzen (komplett über play() geprüft).
    const rec = readJson(recKey(code, host), null, parseMatchRecord);
    if (rec) {
      applyStart(rec.start, rec.state, rec.actions, rec.id, rec.key, rec.format, rec.tc);
      if (clock && rec.clock) {
        clock = {
          ...clock,
          ...rec.clock,
          running: rec.state.result ? false : rec.clock.running,
          flagged: null,
          stopped: !!rec.state.result,
        };
      }
      peerGone = true;
      if (!rec.state.result) disconnectedAt = Date.now();
    }

    const connNet = await connect(code);
    if (gen !== roomGen) {
      connNet.leave();
      return;
    }
    net = connNet;
    netKind = connNet.kind;

    connNet.onError = () => {
      if (gen !== roomGen) return;
      netErrorKey = 'connProblem';
    };

    connNet.onJoin = () => {
      if (gen !== roomGen) return;
      resetConn();
      netErrorKey = null;
      if (game?.id) {
        // Laufende oder beendete Partie: Neuer Peer muss sich rechtzeitig ausweisen.
        const seq = connSeq;
        admitTimer = setTimeout(() => {
          if (gen === roomGen && seq === connSeq && net === connNet && !peerConnected) rejectPeer(connNet);
        }, ADMIT_MS);
      } else {
        peerGone = false;
      }
      void sendHello();
    };

    connNet.onLeave = () => {
      if (gen !== roomGen) return;
      resetConn();
      peerGone = true;
      starting = false;
      pendingHost = null;
      clearTimeout(startTimer);
      if (game?.id && !game.s.result && disconnectedAt === null) disconnectedAt = Date.now();
      if (draftSession?.mode === 'online') {
        draftSession = null;
        screen = 'lobby';
      }
    };

    connNet.on('hello', (d) => {
      if (gen !== roomGen || !d || typeof d !== 'object') return;
      if (!replied) {
        replied = true;
        void sendHello();
      }
      if (d.v !== COMPAT) {
        peerConnected = false;
        netErrorKey = 'versionMismatch';
        return;
      }
      if (!isToken(d.commit, 64) || !isToken(d.chal, 32) || (peerChal && d.chal !== peerChal)) return;
      const first = !peerChal;
      peerChal = d.chal;
      peerName = cleanName(d.name, '') || null;
      peerCommit = d.commit;
      if (netErrorKey === 'versionMismatch') netErrorKey = null;

      // Verbindung brach nach dem Aufdecken ab: Hat der Gastgeber die Partie begonnen, steigen wir ein.
      if (first && pendingGuest) {
        const pg = pendingGuest;
        pendingGuest = null;
        if (d.match === pg.id) {
          revealedUnstarted = false;
          begin(pg.start, pg.id, pg.key, pg.format, pg.tc);
          seatShown = false;
          peerN = null;
        }
      }

      const g = game;
      if (g?.id && d.match === g.id) sendResume(connNet);
      // In einer Partie zählt nur der Sitz-Nachweis (`resume`). Laufende Partie ohne Nachweis: Zeitlimit aus onJoin.
      if (peerConnected || (g?.id && (d.match === g.id || !g.s.result))) return;
      peerConnected = true;
      peerGone = false;
      disconnectedAt = null;
      if (isHost && screen === 'lobby') {
        connNet.send('lobby-cfg', { format: onlineFormat, tc: onlineTc });
      }
    });

    connNet.on('lobby-cfg', (d) => {
      if (gen !== roomGen || isHost || !d || typeof d !== 'object') return;
      if (isGameFormat(d.format)) onlineFormat = d.format;
      if (isTimeControlId(d.tc)) onlineTc = d.tc;
    });

    connNet.on('resume', (d) => {
      const g = game;
      if (gen !== roomGen || peerConnected || !g?.id || !g.key || !d || d.match !== g.id) return;
      if (!checkSeatProof(g.key, myChal, isHost ? 'g' : 'h', d.proof)) return rejectPeer(connNet);
      clearTimeout(admitTimer);
      peerConnected = true;
      peerGone = false;
      disconnectedAt = null;
      netErrorKey = null;
      peerN = Number.isInteger(d.n) && d.n >= 0 ? d.n : g.actions.length;
      sendResume(connNet);
      maybeCatchup(connNet);
    });

    connNet.on('catchup', (d) => { actQueue = actQueue.then(() => onCatchup(d)); });
    async function onCatchup(d: any) {
      const g = game;
      if (gen !== roomGen || !peerConnected || !g?.id || !g.me || !d || d.match !== g.id || d.from !== g.actions.length) return;
      let raw: unknown = d.actions;
      if (rankedOn(g) && Array.isArray(raw)) {
        // Gewertet: nur der signierte Anfang zählt
        const all = applyCatchup(g.s, g.me, raw).actions;
        const recs: RankedRecord[] = [];
        let s = g.s;
        for (const [i, a] of all.entries()) {
          const rec: RankedRecord = { ply: s.ply, kind: 'act', by: a.t === 'resign' ? a.c : s.turn, action: a, sig: String(d.sigs?.[i] ?? '') };
          if (!(await checkRec(rec))) break;
          recs.push(rec);
          s = play(s, a) ?? s;
        }
        if (game !== g) return;
        addRecs(recs);
        raw = all.slice(0, recs.length);
      }
      const res = applyCatchup(g.s, g.me, raw);
      if (res.actions.length) {
        drawOffer = 'none';
        game = { ...g, s: res.state, actions: [...g.actions, ...res.actions] };
        if (clock && res.state.result) clock = clockStop(clock, Date.now());
      }
    }

    connNet.on('busy', () => {
      if (gen !== roomGen) return;
      peerConnected = false;
      if (netErrorKey !== 'versionMismatch') netErrorKey = 'roomBusy';
    });

    connNet.on('reveal-req', async (d) => {
      if (gen !== roomGen || isHost || !d || !isToken(d.matchId, 32) || (d.hostColor !== 'w' && d.hostColor !== 'b')) return;
      const refuse = (reason: string, key: NetErrorKey | null) => {
        if (key && netErrorKey !== 'versionMismatch') netErrorKey = key;
        connNet.send('reveal-err', { matchId: d.matchId, reason });
      };
      if (!peerConnected || !peerCommit) return refuse('missing-commit', 'missingHostCommit');
      if (game?.id && !game.s.result) return refuse('in-game', null);
      // Nach einem abgebrochenen Start nicht sofort wieder aufdecken: Der Gastgeber kennt das Loadout schon.
      if (revealedUnstarted) {
        revealedUnstarted = false;
        return refuse('reveal-pending', 'revealedAborted');
      }
      // Genau das Commitment aufdecken, das der Gastgeber beim Klick eingefroren hat.
      const mine = sent.find((c) => c.commit === d.expect);
      if (!mine) return refuse('commit-mismatch', 'startAborted');
      const hostCommit = peerCommit;
      const hostLo = sanitizeLoadout(d.loadout);
      const hostNonce = isToken(d.nonce, 32) ? d.nonce : '';
      const ok = hostNonce !== '' && (await verifyCommit(hostLo, hostNonce, hostCommit));
      if (gen !== roomGen || !peerConnected) return;
      if (!ok) return refuse('commit-mismatch', 'hostCommitMismatch');
      const fmt: 'free' | 'mirror' = d.format === 'mirror' ? 'mirror' : 'free';
      const tc: TimeControlId = isTimeControlId(d.tc) ? d.tc : 'none';
      const myName = cleanName(name, tr.defaultPlayer);
      const finalHostLo = fmt === 'mirror' ? rollMirrorLoadout(combineMirrorSeed(hostNonce, mine.nonce)) : hostLo;
      const finalGuestLo = fmt === 'mirror' ? finalHostLo : mine.lo;
      const hostSide: PlayerSide = { name: cleanName(d.name, peerName ?? tr.defaultOpponent), loadout: finalHostLo };
      const guestSide: PlayerSide = { name: myName, loadout: finalGuestLo };
      const start: MatchStart =
        d.hostColor === 'w'
          ? { w: hostSide, b: guestSide, hostColor: 'w' }
          : { w: guestSide, b: hostSide, hostColor: 'b' };
      pendingGuest = { id: d.matchId, start, key: deriveMatchKey(d.matchId, hostNonce, mine.nonce), format: fmt, tc };
      revealedUnstarted = true;
      netErrorKey = null;
      connNet.send('reveal-res', { matchId: d.matchId, name: myName, loadout: mine.lo, nonce: mine.nonce });
      // Aufgedeckte Nonce nie wiederverwenden, sonst wäre ein neues Loadout durchprobierbar.
      nonce = makeNonce();
      void sendHello();
    });

    connNet.on('reveal-res', async (d) => {
      const pm = pendingHost;
      if (gen !== roomGen || !isHost || !pm || !d || d.matchId !== pm.id) return;
      pendingHost = null;
      starting = false;
      clearTimeout(startTimer);
      const guestLo = sanitizeLoadout(d.loadout);
      const guestNonce = isToken(d.nonce, 32) ? d.nonce : '';
      // Gegen das beim Klick eingefrorene Commitment prüfen, nicht gegen ein später geschicktes.
      const ok = guestNonce !== '' && (await verifyCommit(guestLo, guestNonce, pm.guestCommit));
      if (gen !== roomGen || !peerConnected) return;
      if (!ok) {
        netErrorKey = 'peerCommitMismatch';
        connNet.send('reveal-err', { matchId: pm.id, reason: 'commit-mismatch' });
        return;
      }
      const finalHostLo = pm.format === 'mirror' ? rollMirrorLoadout(combineMirrorSeed(pm.mine.nonce, guestNonce)) : pm.mine.lo;
      const finalGuestLo = pm.format === 'mirror' ? finalHostLo : guestLo;
      const hostSide: PlayerSide = { name: pm.name, loadout: finalHostLo };
      const guestSide: PlayerSide = { name: cleanName(d.name, peerName ?? tr.defaultOpponent), loadout: finalGuestLo };
      const start: MatchStart =
        pm.hostColor === 'w'
          ? { w: hostSide, b: guestSide, hostColor: 'w' }
          : { w: guestSide, b: hostSide, hostColor: 'b' };
      connNet.send('start', { matchId: pm.id });
      netErrorKey = null;
      begin(start, pm.id, deriveMatchKey(pm.id, pm.mine.nonce, guestNonce), pm.format, pm.tc);
    });

    connNet.on('start', (d) => {
      const pg = pendingGuest;
      if (gen !== roomGen || isHost || !pg || !d || d.matchId !== pg.id) return;
      pendingGuest = null;
      revealedUnstarted = false;
      netErrorKey = null;
      begin(pg.start, pg.id, pg.key, pg.format, pg.tc);
    });

    connNet.on('reveal-err', (d) => {
      if (gen !== roomGen || !d) return;
      if (pendingHost && d.matchId === pendingHost.id) {
        pendingHost = null;
        starting = false;
        clearTimeout(startTimer);
        netErrorKey = 'startUnconfirmed';
      }
      if (pendingGuest && d.matchId === pendingGuest.id) {
        pendingGuest = null;
        netErrorKey = 'revealedAborted';
      }
    });

    // Online Offener Draft
    connNet.on('draft-start', (d) => {
      if (gen !== roomGen || isHost || !peerConnected || !d) return;
      if (game?.id && !game.s.result) return;
      if (!isToken(d.matchId, 32) || (d.hostColor !== 'w' && d.hostColor !== 'b') || !isToken(d.nonce, 32)) return;
      const tc: TimeControlId = isTimeControlId(d.tc) ? d.tc : 'none';
      const myName = cleanName(name, tr.defaultPlayer);
      const hostName = cleanName(d.name, peerName ?? tr.defaultOpponent);
      const guestNonce = makeNonce();
      onlineFormat = 'draft';
      onlineTc = tc;
      draftSession = {
        mode: 'online',
        state: createDraft(),
        tc,
        matchId: d.matchId,
        hostColor: d.hostColor,
        hostName,
        guestName: myName,
        hostNonce: d.nonce,
        guestNonce,
      };
      netErrorKey = null;
      connNet.send('draft-ready', { matchId: d.matchId, name: myName, nonce: guestNonce });
      screen = 'draft';
    });

    connNet.on('draft-ready', (d) => {
      const ds = draftSession;
      if (gen !== roomGen || !isHost || !ds || ds.mode !== 'online' || !d || d.matchId !== ds.matchId) return;
      if (!isToken(d.nonce, 32)) return;
      const updated: DraftSession = {
        ...ds,
        guestName: cleanName(d.name, ds.guestName),
        guestNonce: d.nonce,
      };
      draftSession = updated;
      finishDraftIfDone(updated);
    });

    connNet.on('draft-ban', (d) => {
      const ds = draftSession;
      if (gen !== roomGen || !peerConnected || !ds || ds.mode !== 'online' || !d || d.matchId !== ds.matchId) return;
      if (d.step !== ds.state.step) return;
      const prog = draftProgress(ds.state);
      const oppColor = isHost ? other(ds.hostColor) : ds.hostColor;
      if (prog.phase !== 'ban' || prog.actor !== oppColor) return;
      const next = draftBan(ds.state, d.slot, d.kind);
      if (!next) return;
      const updated = { ...ds, state: next };
      draftSession = updated;
      finishDraftIfDone(updated);
    });

    connNet.on('draft-pick', (d) => {
      const ds = draftSession;
      if (gen !== roomGen || !peerConnected || !ds || ds.mode !== 'online' || !d || d.matchId !== ds.matchId) return;
      if (d.step !== ds.state.step) return;
      const prog = draftProgress(ds.state);
      const oppColor = isHost ? other(ds.hostColor) : ds.hostColor;
      if (prog.phase !== 'pick' || prog.actor !== oppColor) return;
      const next = draftPick(ds.state, d.slot, d.kind ?? null);
      if (!next) return;
      const updated = { ...ds, state: next };
      draftSession = updated;
      finishDraftIfDone(updated);
    });

    // Nacheinander abarbeiten: Signaturprüfung ist asynchron, ein Zug darf den nächsten nicht überholen
    let actQueue = Promise.resolve();
    connNet.on('act', (d) => { actQueue = actQueue.then(() => onRemoteAct(d)); });
    async function onRemoteAct(d: any) {
      const g = game;
      if (gen !== roomGen || !peerConnected || !g?.id || !g.me) return;
      const res = validateRemoteAct(g.s, g.me, d?.a, d?.ply);
      if (res.ok && rankedOn(g)) {
        const rec: RankedRecord = {
          ply: g.s.ply, kind: 'act', by: res.action.t === 'resign' ? res.action.c : g.s.turn, action: res.action,
          sig: typeof d?.sig === 'string' ? d.sig : '',
        };
        if (!(await checkRec(rec)) || game !== g) return;
        addRecs([rec]);
      }
      if (res.ok) {
        drawOffer = 'none';
        const now = Date.now();
        if (clock && clock.tc !== 'none') {
          const adv =
            res.action.t === 'resign'
              ? clockStop(clock, now)
              : clockAdvanceMove(clock, other(g.me), now, typeof d?.ms === 'number' ? d.ms : undefined);
          clock = res.next.result ? clockStop(adv, now) : adv;
        }
        game = { ...g, s: res.next, actions: [...g.actions, res.action] };
      }
    }

    connNet.on('flag', (d) => {
      const g = game;
      if (gen !== roomGen || !peerConnected || !g?.id || g.s.result || !clock || clock.tc === 'none') return;
      if (!d || d.match !== g.id || (d.c !== 'w' && d.c !== 'b')) return;
      const now = Date.now();
      // Nur akzeptieren, wenn die Uhr auch lokal innerhalb der P2P-Toleranz abgelaufen ist.
      if (clockRemaining(clock, d.c, now) <= P2P_CLOCK_TOLERANCE_MS) {
        clock = clockStop({ ...clock, flagged: d.c, ms: { ...clock.ms, [d.c]: 0 } }, now);
        finishGame(timeoutResult(g.s, d.c));
      }
    });

    /** Gewertet: Remis-Signatur des Gegners für den aktuellen Halbzug prüfen und aufheben. */
    async function oppDrawOk(g: NonNullable<typeof game>, sig: unknown): Promise<boolean> {
      if (!rankedOn(g) || !g.me) return true;
      const rec: RankedRecord = { ply: g.s.ply, kind: 'draw', by: other(g.me), sig: typeof sig === 'string' ? sig : '' };
      if (!(await checkRec(rec)) || game !== g) return false;
      addRecs([rec]);
      return true;
    }

    connNet.on('draw-offer', async (d) => {
      const g = game;
      if (gen !== roomGen || !peerConnected || !g?.id || g.s.result || !d || d.match !== g.id) return;
      if (!(await oppDrawOk(g, d.sig))) return;
      if (drawOffer === 'none') drawOffer = 'incoming';
    });

    connNet.on('draw-reply', async (d) => {
      const g = game;
      if (gen !== roomGen || !peerConnected || !g?.id || g.s.result || !d || d.match !== g.id) return;
      if (drawOffer !== 'outgoing') return;
      if (d.accept === true && !(await oppDrawOk(g, d.sig))) return;
      drawOffer = 'none';
      if (d.accept === true) finishGame({ winner: null, reason: 'agreement' });
    });

    connNet.on('emote', (d) => {
      const g = game;
      if (gen !== roomGen || !peerConnected || emotesMuted || !g?.id || !g.me || !d || d.match !== g.id) return;
      if (!isValidEmoteId(d.id)) return;
      showReaction(other(g.me), d.id);
    });
  }

  function hostStart(hostColor: Color) {
    if (!isHost || !peerConnected || peerGone || starting || !net) return;
    if (game?.id && !game.s.result) return;
    if (onlineFormat === 'draft') {
      const matchId = makeNonce();
      const hostNonce = makeNonce();
      const myName = cleanName(name, tr.defaultPlayer);
      draftSession = {
        mode: 'online',
        state: createDraft(),
        tc: onlineTc,
        matchId,
        hostColor,
        hostName: myName,
        guestName: peerName ?? tr.defaultOpponent,
        hostNonce,
        guestNonce: '',
      };
      netErrorKey = null;
      net.send('draft-start', { matchId, hostColor, tc: onlineTc, name: myName, nonce: hostNonce });
      screen = 'draft';
      return;
    }

    const mine = sent.at(-1);
    if (!peerCommit || !mine) return;
    const matchId = makeNonce();
    const myName = cleanName(name, tr.defaultPlayer);
    const fmt: 'free' | 'mirror' = onlineFormat === 'mirror' ? 'mirror' : 'free';
    // Commitment des Gasts jetzt einfrieren: Ein später geschicktes (Konter-Loadout) zählt nicht.
    pendingHost = { id: matchId, hostColor, name: myName, mine, guestCommit: peerCommit, format: fmt, tc: onlineTc };
    starting = true;
    netErrorKey = null;
    clearTimeout(startTimer);
    startTimer = setTimeout(() => {
      // Knöpfe wieder freigeben; eine späte, gültige Antwort startet die Partie trotzdem.
      if (pendingHost?.id === matchId) {
        starting = false;
        netErrorKey = 'startTimeout';
      }
    }, 5000);
    net.send('reveal-req', {
      matchId,
      hostColor,
      name: myName,
      loadout: mine.lo,
      nonce: mine.nonce,
      expect: peerCommit,
      format: fmt,
      tc: onlineTc,
    });
    nonce = makeNonce();
    void sendHello();
  }

  /** Neue Partie mit denselben Einstellungen; `swap` = Revanche mit getauschten Farben. */
  function restart(swap: boolean) {
    const g = game;
    if (!g) return;
    cancelBot();
    if (g.start) {
      if (isHost) {
        onlineFormat = g.format;
        onlineTc = g.tc;
        hostStart(swap ? other(g.start.hostColor) : g.start.hostColor);
      } else {
        game = null;
        screen = 'lobby';
      }
      return;
    }
    if (g.campaign !== undefined) {
      const won = g.s.result?.winner === g.me;
      return startCampaign(won ? Math.min(g.campaign + 1, CHAPTERS.length - 1) : g.campaign);
    }
    const plan = restartPlan({ format: g.format, me: g.me, loadout: g.s.loadout }, swap, makeNonce());
    if (plan.kind === 'draft') {
      draftSession = g.bot && plan.me
        ? { mode: 'bot', state: createDraft(), tc: g.tc, botId: g.bot.id ?? defaultBot(g.bot.level).id, myColor: plan.me }
        : { mode: 'local', state: createDraft(), tc: g.tc };
      screen = 'draft';
    } else if (g.bot && plan.me) {
      startBotGame(plan.w, plan.b, plan.me, g.bot.id ?? defaultBot(g.bot.level).id, g.format, g.tc);
    } else {
      startLocalGame(plan.w, plan.b, g.format, g.tc);
    }
  }

  function toMenu() {
    if (game?.start) return leave();
    cancelBot();
    game = null;
    screen = 'home';
  }

  function leave() {
    roomGen++;
    cancelBot();
    clearTimeout(startTimer);
    clearTimeout(botDraftTimer);
    net?.leave();
    net = null;
    netKind = null;
    game = null;
    draftSession = null;
    resetConn();
    resetMatchExtras('none');
    peerGone = false;
    starting = false;
    pendingHost = null;
    pendingGuest = null;
    revealedUnstarted = false;
    sent = [];
    netErrorKey = null;
    room = '';
    ranked = null;
    history.replaceState(null, '', location.pathname + location.search);
    screen = 'home';
  }

  function leaveDraft() {
    clearTimeout(botDraftTimer);
    const ds = draftSession;
    draftSession = null;
    if (ds?.mode === 'online') screen = 'lobby';
    else if (ds?.mode === 'bot') screen = 'botSetup';
    else screen = 'localSetup';
  }

  function onact(a: Action) {
    const g = game;
    if (!g || g.s.result) return;
    const now = Date.now();
    const ply = g.s.ply;
    let nextClock = clock;
    let sentMs: number | undefined;

    if (a.t === 'resign') {
      cancelBot();
      if (nextClock) nextClock = clockStop(nextClock, now);
    } else if (nextClock && nextClock.tc !== 'none') {
      const adv = clockAdvanceMove(nextClock, g.s.turn, now);
      if (adv.flagged) {
        clock = clockStop(adv, now);
        finishGame(timeoutResult(g.s, adv.flagged));
        if (g.id && peerConnected && seatShown) net?.send('flag', { match: g.id, c: adv.flagged });
        return;
      }
      nextClock = adv;
      sentMs = adv.ms[g.s.turn];
    }

    const n = play(g.s, a);
    if (!n) return;
    drawOffer = 'none';
    clock = nextClock && n.result ? clockStop(nextClock, now) : nextClock;
    game = { ...g, s: n, actions: [...g.actions, a] };
    // Ohne bestätigten Gegner bleibt der Zug lokal; nach dem Wiederverbinden holt `catchup` ihn nach.
    const payload = sentMs !== undefined ? { ply, a, ms: sentMs } : { ply, a };
    if (rankedOn(g)) {
      // Gewertet: erst signieren, dann senden (der Gegner nimmt nur signierte Züge an)
      void signRec({ ply, kind: 'act', by: a.t === 'resign' ? a.c : g.s.turn, action: a }).then((rec) => {
        addRecs([rec]);
        if (game?.id === g.id && peerConnected && seatShown) net?.send('act', { ...payload, sig: rec.sig });
      });
    } else if (g.id && peerConnected && seatShown) {
      net?.send('act', payload);
    }
  }

  // Online-Partie nach jeder Aktion speichern, damit Neuladen oder Tab-Schließen sie nicht beendet.
  $effect(() => {
    const g = game;
    if (!g?.id || !g.key || !g.start || !room) return;
    const c = clock;
    const rec: MatchRecord = {
      id: g.id, key: g.key, start: g.start, actions: g.actions, at: Date.now(), end: g.s.result, format: g.format, tc: g.tc,
      ...(c ? { clock: { ms: c.ms, active: c.active, lastTick: c.lastTick, running: c.running } } : {}),
    };
    writeJson(recKey(room, isHost), rec);
  });

  const link = $derived(location.origin + location.pathname + location.search + '#room=' + room);

  async function copy() {
    clearTimeout(copyTimer);
    try {
      await navigator.clipboard.writeText(link);
      copyState = 'copied';
    } catch {
      linkEl?.focus();
      linkEl?.select();
      copyState = 'selected';
    }
    copyTimer = setTimeout(() => (copyState = null), 1800);
  }

  function share() {
    navigator.share?.({ title: tr.title, text: tr.shareText, url: link }).catch(() => {});
  }

  /** Verbindungszustand für Lobby und Kopfzeile. */
  const conn = $derived(!room ? null : !netKind ? 'connecting' : peerGone ? 'lost' : peerConnected ? 'ready' : 'waiting');
  const connText = $derived(
    conn === 'connecting'
      ? tr.connConnecting
      : conn === 'lost'
        ? tr.connLost
        : conn === 'ready'
          ? connReadyText(peerName ?? tr.defaultOpponent, prefs.lang)
          : tr.connWaiting,
  );
  const curThemeName = $derived(getThemeName(prefs.board, prefs.lang));
  const curPiecesName = $derived(PIECE_SETS.find((p) => p.id === prefs.pieces)?.name ?? 'Merida');

  $effect(() => {
    document.documentElement.classList.toggle('no-motion', !prefs.motion);
  });

  // Tischfarbe folgt dem Brett-Theme (Variablen in app.css)
  $effect(() => {
    document.documentElement.dataset.board = prefs.board;
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--table').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
  });

  // Gespeicherte Online-Partien nach einigen Tagen aufräumen
  for (const k of keysWithPrefix(MATCH_PREFIX)) {
    const at = readJson(k, 0, (r) => (r && typeof r === 'object' && typeof (r as { at?: unknown }).at === 'number' ? (r as { at: number }).at : 0));
    if (Date.now() - at > MATCH_TTL) removeKey(k);
  }

  // Beim Start: erst #replay= prüfen, dann #room=
  if (location.hash.includes(REPLAY_HASH_PREFIX)) {
    const rep = decodeReplay(location.hash);
    if (rep) openReplay(rep);
  } else {
    // Einladungslink geöffnet. Ohne Tab-Merker zählt als Gastgeber, wer hier nur die Gastgeber-Partie gespeichert hat
    // (Tab geschlossen und Link neu geöffnet).
    const fromUrl = parseRoom(location.hash);
    if (fromUrl) {
      const hostTab = readSession('s27:host:' + fromUrl) === '1';
      const hostRec = readText(recKey(fromUrl, true), '') !== '' && readText(recKey(fromUrl, false), '') === '';
      void openRoom(fromUrl, hostTab || hostRec);
    }
  }

  // Gegner bekommt Commitment-Updates in der Lobby (nie das Klartext-Loadout!)
  $effect(() => {
    const loKey = JSON.stringify(loadout);
    const nm = name;
    if (screen === 'lobby' && net && !net.closed) {
      if (loKey !== lastLoKey) {
        lastLoKey = loKey;
        nonce = makeNonce();
      }
      void nm;
      void sendHello();
    }
  });

  // Gastgeber synchronisiert Format & Bedenkzeit in der Lobby
  $effect(() => {
    const fmt = onlineFormat;
    const tc = onlineTc;
    if (screen === 'lobby' && isHost && peerConnected && net && !net.closed) {
      net.send('lobby-cfg', { format: fmt, tc });
    }
  });

  function onHashChange() {
    if (location.hash.includes(REPLAY_HASH_PREFIX)) {
      const rep = decodeReplay(location.hash);
      if (rep) {
        if (net && !net.closed) net.leave();
        openReplay(rep);
      }
    }
  }

  function onGlobalKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && screen === 'game' && game?.s.result && !hideResult && !showRules) {
      hideResult = true;
    }
  }
</script>

<svelte:window onpointerdown={unlockAudio} onkeydown={onGlobalKey} onhashchange={onHashChange} />

{#snippet mirrorPreview(lo: Loadout, color: Color)}
  <div class="mirror-box">
    <div class="mirror-head">
      <div>
        <h3>{tr.mirrorLoadoutTitle}</h3>
        <p class="muted">{tr.formatMirrorDesc}</p>
      </div>
      <button type="button" class="ghost sm-btn" onclick={rerollMirror}>{tr.rerollMirror}</button>
    </div>
    <div class="mirror-grid">
      {#if lo.evo}
        {@const c = evoCopy(lo.evo, prefs.lang)!}
        <div class="mcard evo">
          <CardDiagram slot="evo" kind={lo.evo} {color} size={48} />
          <div class="mbody">
            <span class="mtag evo">{tr.slotEvo} · {pieceName(lo.evo, prefs.lang)}</span>
            <b>{c.name}</b>
            <small>{c.text}</small>
          </div>
        </div>
      {/if}
      {#if lo.hero}
        {@const c = heroCopy(lo.hero, prefs.lang)!}
        <div class="mcard hero">
          <CardDiagram slot="hero" kind={lo.hero} {color} size={48} />
          <div class="mbody">
            <span class="mtag hero">{tr.slotHero} · {pieceName(lo.hero, prefs.lang)}</span>
            <b>{c.name}</b>
            <small>{c.text}</small>
          </div>
        </div>
      {/if}
      {#if lo.champ}
        {@const c = champCopy(lo.champ, prefs.lang)}
        <div class="mcard champ">
          <CardDiagram slot="champ" kind={lo.champ} {color} size={48} />
          <div class="mbody">
            <span class="mtag champ">{tr.slotChamp} · {pieceName(lo.champ, prefs.lang)}</span>
            <b>{c.name}</b>
            <small>{c.text}</small>
          </div>
        </div>
      {/if}
    </div>
  </div>
{/snippet}

<header class="top">
  {#if screen === 'game' || screen === 'lobby' || screen === 'draft'}
    <span class="logo static">{tr.brand} <span>Ascend</span></span>
  {:else}
    <button
      type="button"
      class="logo"
      onclick={() => {
        if (screen === 'replay') leaveReplay();
        else {
          if (screen === 'puzzles') puzzleSolved = readPuzzleCount();
          screen = 'home';
        }
      }}
    >
      {tr.brand} <span>Ascend</span>
    </button>
  {/if}
  <nav>
    {#if conn && (screen === 'game' || screen === 'draft')}
      <span
        class="conn {conn}"
        aria-label={connText}
        title={netKind === 'local' ? `${connText} · ${tr.netModeLocal}` : `${connText} · ${tr.netModeP2p}`}
      ><i></i><span class="lbl">{connText}</span></span>
    {/if}
    <button
      type="button"
      class="link"
      onclick={toggleSound}
      aria-label={prefs.sound ? tr.soundOffAria : tr.soundOnAria}
      title={prefs.sound ? tr.soundOffTitle : tr.soundOnTitle}
    >
      <span class="ico"><Icon name={prefs.sound ? 'sound' : 'mute'} /></span>
    </button>
    <button
      type="button"
      class="link"
      onclick={nextTheme}
      aria-label={themeAria(curThemeName, prefs.lang)}
      title={tr.themeTitle}
    >
      <span class="swatch" data-board={prefs.board}></span><span class="lbl">{curThemeName}</span>
    </button>
    <button
      type="button"
      class="link"
      onclick={nextPieces}
      aria-label={piecesAria(curPiecesName, prefs.lang)}
      title={tr.piecesTitle}
    >
      <img class="piece-ico" src={pieceUrl('w', 'n')} alt="" /><span class="lbl">{curPiecesName}</span>
    </button>
    <button
      type="button"
      class="link lang-btn"
      onclick={toggleLang}
      aria-label={tr.langAria}
      title={tr.langTitle}
    >
      <span class:on={prefs.lang === 'de'}>DE</span><span class="sep">/</span><span class:on={prefs.lang === 'en'}>EN</span>
    </button>
    <button type="button" class="link" onclick={() => (showRules = true)}>{tr.rules}</button>
    {#if onlineEnabled}
      <button type="button" class="link acct" onclick={() => (showAccount = true)}>
        {#if account.profile}<span class="lbl">{account.profile.name}</span> <b class="tnum">{account.profile.rating}</b>{:else}{tr.accSignIn}{/if}
      </button>
    {/if}
  </nav>
</header>

<main class:play={screen === 'game' || screen === 'replay'}>
  {#if screen === 'home'}
    <section class="intro">
      <h1>{tr.homeH1Before}<em class="evo">{tr.homeEvoPlural}</em>{tr.homeH1Mid}<em class="hero">{tr.homeHeroPlural}</em>{tr.homeH1And}<em class="champ">{tr.homeChampPlural}</em>{tr.homeH1After}</h1>
      <p class="lead">{tr.homeLead}</p>
      <label class="name">{tr.yourName} <input bind:value={name} maxlength="20" /></label>
      <div class="modes">
        <button type="button" class="big" onclick={() => (screen = 'localSetup')}>
          <b>{tr.modeLocalTitle}</b>
          <small>{tr.modeLocalDesc}</small>
        </button>
        <button type="button" class="big" onclick={() => (screen = 'botSetup')}>
          <b>{tr.modeBotTitle}</b>
          <small>{tr.modeBotDesc}</small>
        </button>
        <button type="button" class="big primary" onclick={() => openRoom(newRoomCode(), true)}>
          <b>{tr.modeOnlineTitle}</b>
          <small>{tr.modeOnlineDesc}</small>
        </button>
        <button type="button" class="big" onclick={() => { puzzleMode = 'all'; screen = 'puzzles'; }}>
          <span class="big-top">
            <b>{tr.modePuzzlesTitle}</b>
            <span class="badge tnum">{puzzleSolved} / {PUZZLES.length}</span>
          </span>
          <small>{tr.modePuzzlesDesc}</small>
        </button>
        {#if onlineEnabled}
          <button type="button" class="big primary" onclick={() => (screen = 'queue')}>
            <b>{tr.modeRankedTitle}</b>
            <small>{tr.modeRankedDesc}</small>
          </button>
          <button type="button" class="big" onclick={openLeaderboard}>
            <b>{tr.leaderboardTitle}</b>
            <small>{tr.leaderboardDesc}</small>
          </button>
        {/if}
        <button type="button" class="big campaign-btn" onclick={() => (screen = 'campaign')}>
          <span class="big-top">
            <b>{tr.modeCampaignTitle}</b>
            <span class="badge tnum">{campaignDone} / {CHAPTERS.length}</span>
          </span>
          <small>{tr.modeCampaignDesc}</small>
        </button>
        <div class="mini-modes">
          {#each [['tutorial', tr.modeTutorialTitle, tr.modeTutorialDesc], ['daily', tr.modeDailyTitle, tr.modeDailyDesc], ['rush', tr.modeRushTitle, tr.modeRushDesc]] as [m, title, desc]}
            <button type="button" class="big small-mode" onclick={() => { puzzleMode = m as typeof puzzleMode; screen = 'puzzles'; }}>
              <b>{title}</b>
              <small>{desc}</small>
            </button>
          {/each}
        </div>
        <form
          class="join"
          onsubmit={(e) => {
            e.preventDefault();
            const c = parseRoom(joinInput);
            if (c) openRoom(c, false);
          }}
        >
          <input placeholder={tr.joinPlaceholder} aria-label={tr.joinAria} bind:value={joinInput} />
          <button type="submit" disabled={!parseRoom(joinInput)}>{tr.joinBtn}</button>
        </form>
        <p class="legal">
          {tr.p2pNote}
          <a href="datenschutz.html">{tr.privacy}</a> · <a href="impressum.html">{tr.imprint}</a>
        </p>
      </div>
    </section>
  {:else if screen === 'localSetup'}
    <section class="setup">
      <h2>{tr.modeLocalTitle}</h2>
      <p class="muted">{tr.modeLocalDesc}</p>

      <div class="cfg-panel">
        <div class="cfg-row">
          <span class="cfg-lbl">{tr.formatLabel}</span>
          <div class="seg-grid" role="radiogroup" aria-label={tr.formatLabel}>
            {#each FORMATS as f}
              <button
                type="button"
                class="seg-card"
                role="radio"
                aria-checked={localFormat === f}
                class:on={localFormat === f}
                onclick={() => (localFormat = f)}
              >
                <b>{formatName(f, prefs.lang)}</b>
                <small>{formatDesc(f, prefs.lang)}</small>
              </button>
            {/each}
          </div>
        </div>

        <div class="cfg-row">
          <span class="cfg-lbl">{tr.timeControlLabel}</span>
          <div class="pills" role="radiogroup" aria-label={tr.timeControlLabel}>
            {#each TIME_CONTROLS as tc}
              <button
                type="button"
                class="pill tnum"
                role="radio"
                aria-checked={localTc === tc.id}
                class:on={localTc === tc.id}
                onclick={() => (localTc = tc.id)}
              >
                {timeControlName(tc.id, prefs.lang)}
              </button>
            {/each}
          </div>
        </div>
      </div>

      {#if localFormat === 'mirror'}
        {@render mirrorPreview(mirrorLoadout, 'w')}
      {/if}

      <div class="row actions">
        <button type="button" class="ghost" onclick={() => (screen = 'home')}>{tr.back}</button>
        <button type="button" class="primary" onclick={beginLocalSetup}>
          {localFormat === 'mirror' ? tr.startMatch : localFormat === 'draft' ? tr.formatDraft : tr.pickWhiteTitle}
        </button>
      </div>
    </section>
  {:else if screen === 'botSetup'}
    <section class="setup" class:wide={botFormat === 'free'}>
      <h2>{tr.modeBotTitle}</h2>
      <p class="muted">{tr.modeBotDesc} <span class="tnum">{tr.botElo} <b>{botRating.rating}</b></span></p>

      <div class="cfg-panel">
        <div class="cfg-two">
          <div class="cfg-row bot-row">
            <span class="cfg-lbl">{tr.botLevelLabel}</span>
            <div class="bots" role="radiogroup" aria-label={tr.botLevelLabel}>
              {#each BOTS as b (b.id)}
                <button
                  type="button"
                  class="bot-card"
                  role="radio"
                  aria-checked={botId === b.id}
                  class:on={botId === b.id}
                  onclick={() => (botId = b.id)}
                >
                  <BotPortrait bot={b} size={40} />
                  <span class="bot-txt">
                    <b>{b.name}</b>
                    <small class="tnum">{b.elo} · {botLevelName(b.level, prefs.lang)}</small>
                  </span>
                </button>
              {/each}
            </div>
            <p class="bot-style muted">{botById(botId).style[prefs.lang]}</p>
          </div>

          <div class="cfg-row">
            <span class="cfg-lbl">{tr.botColorLabel}</span>
            <div class="pills" role="radiogroup" aria-label={tr.botColorLabel}>
              <button type="button" class="pill" role="radio" aria-checked={botColorPref === 'w'} class:on={botColorPref === 'w'} onclick={() => (botColorPref = 'w')}>{tr.white}</button>
              <button type="button" class="pill" role="radio" aria-checked={botColorPref === 'b'} class:on={botColorPref === 'b'} onclick={() => (botColorPref = 'b')}>{tr.black}</button>
              <button type="button" class="pill" role="radio" aria-checked={botColorPref === 'random'} class:on={botColorPref === 'random'} onclick={() => (botColorPref = 'random')}>{tr.colorRandom}</button>
            </div>
          </div>
        </div>

        <div class="cfg-row">
          <span class="cfg-lbl">{tr.formatLabel}</span>
          <div class="seg-grid" role="radiogroup" aria-label={tr.formatLabel}>
            {#each FORMATS as f}
              <button
                type="button"
                class="seg-card"
                role="radio"
                aria-checked={botFormat === f}
                class:on={botFormat === f}
                onclick={() => (botFormat = f)}
              >
                <b>{formatName(f, prefs.lang)}</b>
                <small>{formatDesc(f, prefs.lang)}</small>
              </button>
            {/each}
          </div>
        </div>

        <div class="cfg-row">
          <span class="cfg-lbl">{tr.timeControlLabel}</span>
          <div class="pills" role="radiogroup" aria-label={tr.timeControlLabel}>
            {#each TIME_CONTROLS as tc}
              <button
                type="button"
                class="pill tnum"
                role="radio"
                aria-checked={botTc === tc.id}
                class:on={botTc === tc.id}
                onclick={() => (botTc = tc.id)}
              >
                {timeControlName(tc.id, prefs.lang)}
              </button>
            {/each}
          </div>
        </div>
      </div>

      {#if botFormat === 'mirror'}
        {@render mirrorPreview(mirrorLoadout, botColorPref === 'b' ? 'b' : 'w')}
      {:else if botFormat === 'free'}
        <div class="subpick">
          <h3>{tr.yourLoadout}</h3>
          <Picker bind:loadout color={botColorPref === 'b' ? 'b' : 'w'} />
        </div>
      {/if}

      <div class="row actions">
        <button type="button" class="ghost" onclick={() => (screen = 'home')}>{tr.back}</button>
        <button type="button" class="primary" onclick={beginBotSetup}>
          {botFormat === 'draft' ? tr.formatDraft : tr.startMatch}
        </button>
      </div>
    </section>
  {:else if screen === 'pickW' || screen === 'pickB'}
    <section class="pick">
      <h2>{screen === 'pickW' ? tr.pickWhiteTitle : tr.pickBlackTitle}</h2>
      <p class="muted">{screen === 'pickW' ? tr.lookAwayBlack : tr.lookAwayWhite}</p>
      {#if screen === 'pickW'}
        <Picker bind:loadout color="w" />
      {:else}
        <Picker bind:loadout={loadoutB} color="b" />
      {/if}
      <div class="row actions">
        <button type="button" class="ghost" onclick={() => (screen = screen === 'pickW' ? 'localSetup' : 'handoff')}>{tr.back}</button>
        <button
          type="button"
          class="primary"
          onclick={() => (screen === 'pickW' ? (screen = 'handoff') : startLocalGame(loadout, loadoutB, 'free', localTc))}
        >
          {screen === 'pickW' ? tr.nextToBlack : tr.startMatch}
        </button>
      </div>
    </section>
  {:else if screen === 'handoff'}
    <section class="handoff">
      <div class="handoff-card">
        <span class="handoff-dot"></span>
        <h2>{tr.handoffTitle}</h2>
        <p class="muted">{tr.handoffDesc}</p>
        <div class="row handoff-actions">
          <button type="button" class="ghost" onclick={() => (screen = 'pickW')}>{tr.backToWhite}</button>
          <button type="button" class="primary" onclick={() => (screen = 'pickB')}>{tr.blackPicks}</button>
        </div>
      </div>
    </section>
  {:else if screen === 'draft' && draftSession}
    <section class="pick">
      <DraftBoard
        draft={draftSession.state}
        myColor={draftMyColor}
        names={draftNames}
        onban={handleDraftBan}
        onpick={handleDraftPick}
      />
      <div class="row actions">
        <button type="button" class="ghost" onclick={leaveDraft}>{tr.back}</button>
      </div>
    </section>
  {:else if screen === 'queue'}
    <section class="setup">
      <h2>{tr.modeRankedTitle}</h2>
      {#if !account.profile}
        <p class="muted">{tr.rankedNeedLogin}</p>
        <div class="row actions">
          <button type="button" class="ghost" onclick={() => (screen = 'home')}>{tr.back}</button>
          <button type="button" class="primary" onclick={() => (showAccount = true)}>{tr.accSignIn}</button>
        </div>
      {:else}
        <p class="muted">{tr.modeRankedDesc} <span class="tnum">Elo <b>{account.profile.rating}</b></span></p>
        <div class="cfg-panel">
          <div class="cfg-row">
            <span class="cfg-lbl">{tr.formatLabel}</span>
            <div class="seg-grid" role="radiogroup" aria-label={tr.formatLabel}>
              {#each FORMATS as f}
                <button type="button" class="seg-card" role="radio" aria-checked={rankFormat === f} class:on={rankFormat === f}
                  disabled={queueSince !== null} onclick={() => (rankFormat = f)}>
                  <b>{formatName(f, prefs.lang)}</b>
                  <small>{formatDesc(f, prefs.lang)}</small>
                </button>
              {/each}
            </div>
          </div>
          <div class="cfg-row">
            <span class="cfg-lbl">{tr.timeControlLabel}</span>
            <div class="pills" role="radiogroup" aria-label={tr.timeControlLabel}>
              {#each TIME_CONTROLS.filter((x) => x.id !== 'none') as tc}
                <button type="button" class="pill tnum" role="radio" aria-checked={rankTc === tc.id} class:on={rankTc === tc.id}
                  disabled={queueSince !== null} onclick={() => (rankTc = tc.id)}>
                  {timeControlName(tc.id, prefs.lang)}
                </button>
              {/each}
            </div>
          </div>
        </div>
        {#if rankFormat === 'free'}
          <div class="subpick">
            <h3>{tr.yourLoadout}</h3>
            <Picker bind:loadout color="w" />
          </div>
        {/if}
        {#if queueErr}<p class="neterr" role="alert">{queueErr}</p>{/if}
        <div class="row actions">
          <button type="button" class="ghost" onclick={() => { void cancelQueue(); screen = 'home'; }}>{tr.back}</button>
          {#if queueSince === null}
            <button type="button" class="primary" onclick={startQueue}>{tr.rankedSearch}</button>
          {:else}
            <button type="button" class="primary searching" onclick={cancelQueue}>
              {tr.rankedSearching} <span class="tnum">{Math.max(0, Math.floor((queueNow - queueSince) / 1000))} s</span> · {tr.cancel}
            </button>
          {/if}
        </div>
      {/if}
    </section>
  {:else if screen === 'leaderboard'}
    <section class="setup">
      <h2>{tr.leaderboardTitle}</h2>
      {#if board === null}
        <p class="muted">{tr.loading}</p>
      {:else if board.length === 0}
        <p class="muted">{tr.leaderboardEmpty}</p>
      {:else}
        <table class="lb tnum">
          <thead><tr><th>#</th><th>{tr.yourName}</th><th>Elo</th><th>{tr.accGames}</th><th>{tr.accWdl}</th></tr></thead>
          <tbody>
            {#each board as p, i}
              <tr class:me={p.id === account.userId}><td>{i + 1}</td><td>{p.name}</td><td><b>{p.rating}</b></td><td>{p.games}</td><td>{p.wins} / {p.draws} / {p.losses}</td></tr>
            {/each}
          </tbody>
        </table>
      {/if}
      <div class="row actions">
        <button type="button" class="ghost" onclick={() => (screen = 'home')}>{tr.back}</button>
      </div>
    </section>
  {:else if screen === 'campaign'}
    <section class="setup">
      <h2>{tr.modeCampaignTitle}</h2>
      <p class="muted">{tr.modeCampaignDesc}</p>
      <ol class="chapters">
        {#each CHAPTERS as ch, i}
          {@const locked = i > campaignDone}
          <li class:done={i < campaignDone} class:locked>
            <div>
              <b>{i + 1}. {ch.title[prefs.lang]}</b>
              <small>{ch.story[prefs.lang]}</small>
              <small class="ch-meta">{defaultBot(ch.level).name} · {botLevelName(ch.level, prefs.lang)}</small>
            </div>
            <button type="button" class={i === campaignDone ? 'primary' : 'ghost'} disabled={locked} onclick={() => startCampaign(i)}>
              {locked ? tr.campaignLocked : i < campaignDone ? tr.campaignReplay : tr.campaignPlay}
            </button>
          </li>
        {/each}
      </ol>
      <div class="row actions">
        <button type="button" class="ghost" onclick={() => (screen = 'home')}>{tr.back}</button>
      </div>
    </section>
  {:else if screen === 'puzzles'}
    <!-- Rätsel samt Rush-Daten als eigener Chunk, erst beim Öffnen geladen -->
    {#await import('./PuzzleView.svelte') then { default: PuzzleView }}
      <PuzzleView
        mode={puzzleMode}
        onback={() => {
          puzzleSolved = readPuzzleCount();
          screen = 'home';
        }}
      />
    {/await}
  {:else if screen === 'lobby'}
    <section class="pick">
      {#if ranked}
      <div class="roombox ranked-box">
        <div class="rc">
          <span class="muted">{tr.rankedOpponent}</span>
          <div class="code opp">{ranked.opponent.name} <span class="tnum">{ranked.opponent.rating}</span></div>
        </div>
        <span class="muted">{ranked.color === 'w' ? tr.rankedYouWhite : tr.rankedYouBlack}</span>
      </div>
      {:else}
      <div class="roombox">
        <div class="rc">
          <span class="muted">{tr.room}</span>
          <div class="code">{room}</div>
        </div>
        <div class="share">
          <input class="linkin" readonly value={link} bind:this={linkEl} onfocus={(e) => e.currentTarget.select()} aria-label={tr.inviteLinkAria} />
          <div class="row tight">
            <button type="button" class="ghost ib" onclick={copy}>
              <span class="ico"><Icon name={copyFeedback ? 'check' : 'link'} /></span>
              {copyFeedback || tr.copyLink}
            </button>
            {#if canShare}
              <button type="button" class="ghost ib" onclick={share}>
                <span class="ico"><Icon name="share" /></span>{tr.share}
              </button>
            {/if}
          </div>
        </div>
      </div>
      {/if}

      <p class="lobbystate">
        <span class="conn {conn}"><i></i>{connText}</span>
        <span class="muted">
          {#if conn === 'ready'}
            {isHost ? tr.lobbyReadyHost : tr.lobbyReadyGuest}
          {:else if conn === 'waiting' && !ranked}
            {tr.lobbyWaitHint}{netKind === 'p2p' ? ' ' + tr.lobbyWaitP2p : ''}
          {/if}
          {#if netKind === 'local'} · {tr.lobbyLocalTest}{/if}
        </span>
      </p>

      {#if netError}
        <p class="neterr" role="alert">{netError}</p>
      {/if}

      <div class="lobby-cfg">
        <div class="cfg-row">
          <span class="cfg-lbl">{tr.formatLabel}</span>
          {#if isHost}
            <div class="pills" role="radiogroup" aria-label={tr.formatLabel}>
              {#each FORMATS as f}
                <button
                  type="button"
                  class="pill"
                  role="radio"
                  aria-checked={onlineFormat === f}
                  class:on={onlineFormat === f}
                  onclick={() => (onlineFormat = f)}
                >
                  {formatName(f, prefs.lang)}
                </button>
              {/each}
            </div>
          {:else}
            <span class="cfg-val">{formatName(onlineFormat, prefs.lang)}</span>
          {/if}
        </div>
        <div class="cfg-row">
          <span class="cfg-lbl">{tr.timeControlLabel}</span>
          {#if isHost}
            <div class="pills" role="radiogroup" aria-label={tr.timeControlLabel}>
              {#each TIME_CONTROLS as tc}
                <button
                  type="button"
                  class="pill tnum"
                  role="radio"
                  aria-checked={onlineTc === tc.id}
                  class:on={onlineTc === tc.id}
                  onclick={() => (onlineTc = tc.id)}
                >
                  {timeControlName(tc.id, prefs.lang)}
                </button>
              {/each}
            </div>
          {:else}
            <span class="cfg-val tnum">{timeControlName(onlineTc, prefs.lang)}</span>
          {/if}
        </div>
      </div>

      {#if onlineFormat === 'free'}
        <h2>{tr.yourLoadout}</h2>
        <p class="muted">{tr.sealedHint}</p>
        <Picker bind:loadout />
      {:else}
        <div class="fmt-note">
          <b>{formatName(onlineFormat, prefs.lang)}</b>
          <p class="muted">{formatDesc(onlineFormat, prefs.lang)}</p>
        </div>
      {/if}

      <div class="row actions lobby-actions">
        <button type="button" class="ghost" onclick={leave}>{tr.leave}</button>
        {#if isHost}
          <div class="start-pair">
            <button
              type="button"
              class="primary"
              disabled={!peerConnected || (onlineFormat !== 'draft' && !peerCommit) || peerGone || starting}
              onclick={() => hostStart('w')}
            >
              {starting ? tr.starting : tr.startWhite}
            </button>
            <button
              type="button"
              class="primary"
              disabled={!peerConnected || (onlineFormat !== 'draft' && !peerCommit) || peerGone || starting}
              onclick={() => hostStart('b')}
            >
              {starting ? tr.starting : tr.startBlack}
            </button>
          </div>
        {/if}
      </div>
    </section>
  {:else if (screen === 'game' || screen === 'replay') && game}
    <Game
      s={game.s}
      actions={game.actions}
      me={game.me}
      names={gameNames}
      {flipped}
      {onact}
      peerGone={!!game.start && peerGone}
      notice={game.start && !game.s.result ? netError : null}
      clock={clockView}
      {botThinking}
      replay={screen === 'replay'}
      draw={drawControl}
      emotes={emoteControl}
      {reactions}
      {forfeitSecs}
      analyze={(states) => botClient.analyzeGame(states, 3)}
      onflip={screen === 'replay' || !game.me ? () => (flipped = !flipped) : undefined}
      onleave={screen === 'replay' ? leaveReplay : toMenu}
      leaveLabel={game.start ? tr.leaveRoom : tr.menu}
      onnewgame={screen === 'replay' ? undefined : !game.start || isHost ? () => restart(false) : undefined}
      onshowresult={screen === 'game' && hideResult ? () => (hideResult = false) : undefined}
      bind:this={gameView}
    />
    {#if screen === 'game' && game.s.result && !hideResult}
      {@const canRestart = !game.start || isHost}
      {@const busy = !!game.start && (peerGone || starting)}
      <div class="result" class:after-mate={game.s.result.reason === 'mate'} role="dialog" aria-label={tr.resultAria}>
        <button type="button" class="result-x" aria-label={tr.close} title={tr.close} onclick={() => (hideResult = true)}>×</button>
        <h2>{game.s.result.winner ? winsText(game.s.result.winner === 'w' ? gameNames.w : gameNames.b, prefs.lang) : tr.draw}</h2>
        <p>{formatResultReason(game.s.result, prefs.lang)}</p>
        {#if game.bot?.delta !== undefined}
          <p class="elo-line tnum">{tr.botElo} <b>{botRating.rating}</b> <span class:up={game.bot.delta > 0} class:down={game.bot.delta < 0}>({game.bot.delta > 0 ? '+' : ''}{game.bot.delta})</span></p>
        {/if}
        {#if resultCards}
          {@const { lo, st } = resultCards}
          <table class="card-stats tnum">
            <thead><tr><th></th><th>{gameNames.w}</th><th>{gameNames.b}</th></tr></thead>
            <tbody>
              <tr><th>{tr.slotEvo}</th>{#each ['w', 'b'] as const as c}<td>{lo[c].evo ? `${evoCopy(lo[c].evo!, prefs.lang)!.name}: ${st[c].evoMoves}×` : '–'}</td>{/each}</tr>
              <tr><th>{tr.slotHero}</th>{#each ['w', 'b'] as const as c}<td>{lo[c].hero ? `${heroCopy(lo[c].hero!, prefs.lang)!.name}: ${st[c].heroPly === null ? tr.cardUnused : `${tr.cardMove} ${Math.floor(st[c].heroPly! / 2) + 1}`}` : '–'}</td>{/each}</tr>
              <tr><th>{tr.slotChamp}</th>{#each ['w', 'b'] as const as c}<td>{lo[c].champ ? `${champCopy(lo[c].champ!, prefs.lang).name}: ${st[c].champUses}×` : '–'}</td>{/each}</tr>
            </tbody>
          </table>
        {/if}
        {#if netError}<p class="neterr small" role="alert">{netError}</p>{/if}
        {#if canRestart}
          <button type="button" class="primary result-main" disabled={busy} onclick={() => restart(false)}>
            <b>{starting ? tr.starting : game.campaign !== undefined ? (game.s.result.winner === game.me && game.campaign + 1 < CHAPTERS.length ? tr.campaignNext : tr.campaignRetry) : tr.newGame}</b>
            <small>{[formatName(game.format, prefs.lang), timeControlName(game.tc, prefs.lang), game.bot ? (game.bot.id ? `${botById(game.bot.id).name} (${botById(game.bot.id).elo})` : `Bot ${botLevelName(game.bot.level, prefs.lang)}`) : null].filter(Boolean).join(' · ')}</small>
          </button>
        {:else}
          <p class="muted">{tr.hostCanRematch}</p>
        {/if}
        <div class="row">
          {#if canRestart && game.campaign === undefined}
            <button type="button" class="ghost" disabled={busy} onclick={() => restart(true)}>{tr.rematchSwap}</button>
          {/if}
          <button type="button" class="ghost" onclick={() => { hideResult = true; gameView?.review(); }}>{tr.reviewGame}</button>
          <button type="button" class="ghost" onclick={toMenu}>{game.start ? tr.leaveRoom : tr.mainMenu}</button>
        </div>
      </div>
    {/if}
  {/if}

  {#if showRules}<RulesDrawer onclose={() => (showRules = false)} />{/if}
  {#if showAccount}<AccountPanel onclose={() => (showAccount = false)} />{/if}
</main>

<style>
  .top {
    height: var(--bar); display: flex; justify-content: space-between; align-items: center;
    padding: 0 12px 0 16px; border-bottom: 1px solid var(--line);
  }
  .top nav { display: flex; gap: 6px; align-items: center; }
  .logo { all: unset; cursor: pointer; font: 600 20px/1 var(--display); letter-spacing: .01em; }
  .logo.static { cursor: default; }
  .logo:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; border-radius: 3px; }
  .logo span { color: var(--muted); font-weight: 400; }

  .link {
    all: unset; cursor: pointer; color: var(--muted); font-size: 14px;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    min-height: 36px; min-width: 36px; padding: 0 8px; border-radius: 5px;
    transition: background-color 120ms var(--ease), color 120ms var(--ease);
  }
  .link:hover { color: var(--ink); background: var(--panel); }
  .link:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  .lang-btn { font-size: 12px; letter-spacing: .04em; gap: 2px; padding: 0 7px; }
  .lang-btn .on { color: var(--ink); font-weight: 600; }
  .lang-btn .sep { opacity: .45; }
  .swatch {
    width: 15px; height: 15px; border-radius: 2px; flex: none;
    background: conic-gradient(var(--sq-light) 0 25%, var(--sq-dark) 0 50%, var(--sq-light) 0 75%, var(--sq-dark) 0);
    box-shadow: 0 0 0 1px rgb(0 0 0 / .45);
  }
  .piece-ico { width: 18px; height: 18px; display: block; flex: none; }
  @media (max-width: 640px) {
    .lbl { display: none; }
  }
  @media (max-width: 560px) {
    .top { padding: 0 8px 0 14px; }
    .top nav { gap: 3px; }
    .link { min-width: 32px; padding: 0 6px; }
  }

  main { max-width: 1120px; margin: 0 auto; padding: 24px 16px 40px; }
  main.play { max-width: none; padding: 0; }

  .intro { max-width: 680px; margin: 6vh auto 0; }
  h1 { font: 600 clamp(30px, 5vw, 50px)/1.1 var(--display); margin: 0 0 14px; letter-spacing: -.01em; color: var(--ink); }
  h2 { font: 600 24px/1.2 var(--display); margin: 18px 0 6px; }
  h3 { font: 600 18px/1.2 var(--display); margin: 0; }
  h1 em { font-style: normal; }
  h1 .evo { color: var(--evo-hi); }
  h1 .hero { color: var(--hero-hi); }
  h1 .champ { color: var(--champ-hi); }
  .lead { color: var(--muted); font-size: 18px; margin: 0 0 28px; }

  .name { display: grid; gap: 6px; color: var(--muted); font-size: 14px; margin-bottom: 18px; max-width: 280px; }
  input { background: var(--panel); border: 1px solid var(--line); border-radius: 5px; padding: 10px 12px; font-size: 16px; color: var(--ink); }

  .modes { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .big {
    text-align: left; padding: 16px 18px; border-radius: 6px; border: 1px solid var(--line);
    background: var(--panel); color: var(--ink); cursor: pointer; display: grid; gap: 3px; align-content: start; font-size: 17px;
    transition: background-color 120ms var(--ease), border-color 120ms var(--ease);
  }
  .big:hover { background: var(--panel-2); border-color: var(--muted); }
  .big b { font-weight: 600; color: var(--ink); }
  .big small { color: var(--muted); font-size: 14px; line-height: 1.35; }
  .big.primary { background: var(--panel-2); border-color: var(--muted); border-left: 3px solid var(--ink); }
  .big.primary:hover { background: #372e26; border-color: var(--ink); }
  .big-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .badge {
    font-size: 12px; font-weight: 600; color: var(--muted); padding: 1px 7px; border-radius: 99px;
    border: 1px solid var(--line); background: var(--table); white-space: nowrap;
  }

  .acct b { margin-left: 4px; }
  .searching { animation: pulse 1.6s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity: .7; } }
  .lb { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 15px; }
  .lb th, .lb td { text-align: left; padding: 7px 10px; border-bottom: 1px solid var(--line); }
  .lb th { color: var(--muted); font-weight: 600; font-size: 13px; }
  .lb tr.me { background: var(--panel-2); }
  .campaign-btn { grid-column: 1 / -1; border-left: 3px solid var(--champ, #b22a40); }
  .chapters { list-style: none; padding: 0; margin: 16px 0; display: grid; gap: 8px; }
  .chapters li { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 6px; background: var(--panel); }
  .chapters li > div { display: grid; gap: 3px; }
  .chapters li small { color: var(--muted); font-size: 13.5px; }
  .chapters li.done { border-left: 3px solid var(--evo); }
  .chapters li.locked { opacity: .55; }
  .chapters .ch-meta { font-size: 12px; }
  .mini-modes { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
  .small-mode { padding: 12px 14px; font-size: 15px; }
  @media (max-width: 640px) { .mini-modes { grid-template-columns: 1fr; } }
  .join { grid-column: 1 / -1; display: flex; gap: 8px; }
  .join input { flex: 1; min-width: 0; }

  button.primary:not(.big), .join button, button.ghost {
    border-radius: 5px; padding: 10px 16px; font-weight: 600; font-size: 15px; cursor: pointer;
    border: 1px solid var(--ink); background: var(--ink); color: var(--ink-dark);
    transition: background-color 120ms var(--ease), opacity 120ms var(--ease);
  }
  button.primary:not(.big):hover:not(:disabled), .join button:hover:not(:disabled) { opacity: .92; }
  button.ghost { background: transparent; color: var(--ink); border-color: var(--line); font-weight: 500; }
  button.ghost:hover:not(:disabled) { background: var(--panel); }
  button.ghost.sm-btn { padding: 7px 12px; font-size: 13.5px; }
  button:disabled { opacity: .4; cursor: not-allowed; }

  .row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 18px; align-items: center; }
  .pick { max-width: 980px; margin: 0 auto; }
  .pick > h2:first-child { margin-top: 0; }
  .pick > p.muted { margin: 0 0 14px; }
  .muted { color: var(--muted); }

  /* Setup-Ansichten (Lokal & Bot) */
  .setup { max-width: 780px; margin: 0 auto; display: grid; gap: 14px; }
  .setup.wide { max-width: 980px; }
  .setup > h2 { margin: 0; }
  .setup > p.muted { margin: -8px 0 0; }
  .cfg-panel {
    display: grid; gap: 14px; padding: 16px; border-radius: 6px;
    background: var(--panel); border: 1px solid var(--line);
  }
  .cfg-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
  .cfg-row { display: grid; gap: 7px; }
  .cfg-lbl { font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
  .cfg-val { font-size: 15px; font-weight: 600; color: var(--ink); }

  .seg-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .seg-card {
    text-align: left; padding: 10px 12px; border-radius: 5px; border: 1px solid var(--line);
    background: var(--table); color: var(--ink); cursor: pointer; display: grid; gap: 3px; align-content: start;
    transition: background-color 120ms var(--ease), border-color 120ms var(--ease);
  }
  .seg-card:hover { background: var(--panel-2); border-color: var(--muted); }
  .seg-card.on { background: var(--panel-2); border-color: var(--ink); box-shadow: inset 3px 0 0 var(--ink); }
  .seg-card b { font-size: 14.5px; font-weight: 600; }
  .seg-card small { font-size: 12.5px; color: var(--muted); line-height: 1.35; }

  .pills { display: flex; flex-wrap: wrap; gap: 6px; }
  .pill {
    height: 34px; padding: 0 12px; border-radius: 5px; border: 1px solid var(--line);
    background: var(--table); color: var(--ink); cursor: pointer; font-size: 14px; white-space: nowrap;
    transition: background-color 120ms var(--ease), border-color 120ms var(--ease);
  }
  .pill:hover { background: var(--panel-2); border-color: var(--muted); }
  .pill.on { background: var(--ink); color: var(--ink-dark); border-color: var(--ink); font-weight: 600; }

  /* Bots mit Charakter */
  .legal {
    margin: 0.5rem 0 0;
    font-size: 0.8rem;
    opacity: 0.7;
    text-align: center;
  }
  .legal a {
    color: inherit;
  }
  .bot-row { grid-column: 1 / -1; }
  .bots { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .bot-card {
    display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 6px; text-align: left;
    border: 1px solid var(--line); background: var(--table); color: var(--ink); cursor: pointer; min-width: 0;
    transition: background-color 120ms var(--ease), border-color 120ms var(--ease);
  }
  .bot-card:hover { background: var(--panel-2); border-color: var(--muted); }
  .bot-card.on { border-color: var(--ink); box-shadow: inset 0 0 0 1px var(--ink); }
  .bot-txt { display: grid; gap: 1px; min-width: 0; }
  .bot-txt b { font-size: 15px; }
  .bot-txt small { font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bot-style { margin: 2px 0 0; font-size: 14px; }
  @media (max-width: 640px) { .bots { grid-template-columns: repeat(2, minmax(0, 1fr)); } }

  /* Spiegel-Loadout Vorschau */
  .mirror-box {
    display: grid; gap: 12px; padding: 14px 16px; border-radius: 6px;
    background: var(--panel); border: 1px solid var(--line);
  }
  .mirror-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
  .mirror-head p { margin: 2px 0 0; font-size: 13.5px; }
  .mirror-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .mcard {
    display: flex; gap: 10px; align-items: flex-start; padding: 9px 10px; border-radius: 6px;
    background: var(--table); border: 1px solid var(--line); border-left-width: 3px;
  }
  .mcard.evo { border-left-color: var(--evo); }
  .mcard.hero { border-left-color: var(--hero); }
  .mcard.champ { border-left-color: var(--champ); }
  .mbody { display: grid; gap: 2px; min-width: 0; }
  .mtag { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; }
  .mtag.evo { color: var(--evo-hi); }
  .mtag.hero { color: var(--hero-hi); }
  .mtag.champ { color: var(--champ-hi); }
  .mbody b { font-size: 14.5px; font-weight: 600; }
  .mbody small { font-size: 12.5px; color: var(--muted); line-height: 1.35; }

  .subpick { display: grid; gap: 10px; }

  /* Online-Lobby Konfiguration */
  .lobby-cfg {
    display: flex; flex-wrap: wrap; gap: 14px 24px; align-items: flex-start;
    margin: 12px 0 6px; padding: 12px 14px; border-radius: 6px;
    background: var(--panel); border: 1px solid var(--line);
  }
  .fmt-note {
    margin-top: 14px; padding: 14px 16px; border-radius: 6px;
    background: var(--panel); border: 1px solid var(--line); border-left: 3px solid var(--muted);
  }
  .fmt-note b { font-size: 16px; font-weight: 600; }
  .fmt-note p { margin: 4px 0 0; font-size: 14px; }

  /* Lokale Übergabe zwischen Weiß und Schwarz */
  .handoff { max-width: 480px; margin: 12vh auto 0; }
  .handoff-card {
    background: var(--panel); border: 1px solid var(--line); border-radius: 8px;
    padding: 28px 24px; text-align: center;
  }
  .handoff-dot {
    display: inline-block; width: 16px; height: 16px; border-radius: 50%;
    background: #15120f; box-shadow: 0 0 0 2px rgb(241 233 218 / .5); margin-bottom: 10px;
  }
  .handoff-card h2 { margin: 0 0 8px; }
  .handoff-card p { margin: 0; }
  .handoff-actions { justify-content: center; margin-top: 22px; }

  .roombox {
    display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap;
    background: var(--panel); border-radius: 6px; padding: 14px 18px; border: 1px solid var(--line);
  }
  .code.opp { letter-spacing: 0; font-size: 24px; }
  .code.opp span { color: var(--muted); font-size: 18px; }
  .code { font: 600 30px/1.1 var(--ui); letter-spacing: .14em; font-variant-numeric: tabular-nums; }
  .share { display: grid; gap: 8px; flex: 1; min-width: 240px; max-width: 460px; }
  .linkin { width: 100%; font-size: 13px; color: var(--muted); padding: 7px 10px; }
  .row.tight { margin-top: 0; gap: 8px; }
  .ib { display: inline-flex; align-items: center; gap: 8px; padding: 8px 12px; }
  .ico { display: inline-block; width: 16px; height: 16px; flex: none; }

  .lobbystate { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; margin: 14px 0 4px; font-size: 14px; }
  .neterr {
    margin: 10px 0 0; padding: 10px 12px; border-radius: 6px; font-size: 14px; line-height: 1.4;
    background: rgb(216 67 47 / .12); border: 1px solid var(--danger); color: #f7c3ba;
  }
  .neterr.small { font-size: 13px; padding: 7px 10px; }

  .conn { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--ink); white-space: nowrap; }
  .conn i { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); flex: none; }
  .conn.ready i { background: #8fbf7a; }
  .conn.lost i { background: var(--danger); } .conn.lost { color: #f6b3a8; }
  .conn.waiting i, .conn.connecting i { animation: blink 1.4s infinite; }
  @keyframes blink { 50% { opacity: .25; } }

  .actions {
    position: sticky; bottom: 0; margin-top: 20px; padding: 12px 0;
    background: var(--table); border-top: 1px solid var(--line); z-index: 4;
  }
  .lobby-actions { justify-content: space-between; }
  .start-pair { display: flex; gap: 8px; flex-wrap: wrap; }

  .result {
    position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%);
    background: var(--panel); border: 1px solid var(--muted); border-radius: 8px; padding: 16px 22px;
    box-shadow: 0 16px 40px rgb(0 0 0 / .55); text-align: center; z-index: 5;
    width: max-content; max-width: calc(100vw - 32px);
    animation: result-in var(--dur-m) var(--ease) backwards;
  }
  /* Nach Matt erst den kippenden König zeigen, dann das Ergebnis */
  .result.after-mate { animation-delay: 750ms; }
  @keyframes result-in { from { visibility: hidden; opacity: 0; translate: 0 12px; } }
  :global(.no-motion) .result { animation: none; }
  @media (prefers-reduced-motion: reduce) { .result { animation: none; } }
  .result h2 { margin: 0; font-size: 26px; padding: 0 22px; }
  .result p { margin: 4px 0 0; color: var(--muted); }
  .result .row { justify-content: center; margin-top: 10px; gap: 8px; }
  .elo-line { color: var(--ink) !important; }
  .elo-line .up { color: #6fbf73; }
  .elo-line .down { color: #d0503c; }
  .card-stats { margin: 12px auto 0; border-collapse: collapse; font-size: 13px; text-align: left; }
  .card-stats th, .card-stats td { padding: 3px 8px; border-bottom: 1px solid var(--line); }
  .card-stats thead th { color: var(--muted); font-weight: 600; }
  .card-stats tbody th { color: var(--muted); font-weight: 500; }
  .result-main { display: grid; gap: 2px; width: 100%; margin-top: 14px; padding: 10px 16px; }
  .result-main b { font-size: 17px; }
  .result-main small { font-size: 12.5px; font-weight: 500; opacity: .75; }
  .result-x {
    position: absolute; top: 6px; right: 8px; width: 30px; height: 30px; border: 0; background: none;
    color: var(--muted); font-size: 22px; line-height: 1; cursor: pointer; border-radius: 4px;
  }
  .result-x:hover { color: var(--ink); background: var(--panel-2); }

  @media (max-width: 760px) {
    .seg-grid, .mirror-grid { grid-template-columns: 1fr; }
    .cfg-two { grid-template-columns: 1fr; }
  }

  @media (max-width: 640px) {
    .modes { grid-template-columns: 1fr; }
    main { padding: 16px 14px 32px; }
    .actions { padding: 8px 0; gap: 8px; }
    .lobby-actions { flex-wrap: nowrap; align-items: center; gap: 6px; }
    .lobby-actions > .ghost { padding: 8px 10px; font-size: 13px; white-space: nowrap; flex: none; }
    .start-pair { flex: 1; flex-wrap: nowrap; gap: 6px; min-width: 0; }
    .start-pair button.primary:not(.big) { flex: 1; padding: 8px 6px; font-size: 13px; white-space: nowrap; text-align: center; }
  }
</style>
