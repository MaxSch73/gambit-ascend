// Gemeinsamer Zustand der App (ein Objekt, reaktiv durch Svelte 5): Bildschirme, Partie, Online, gewertete Partie.
// Logik steht in play.svelte.ts (lokal, Bot, Draft), online.svelte.ts (Lobby, Commit-Reveal, Wiederaufnahme) und
// ranked.svelte.ts (Warteschlange, Gerätewechsel) mit rankedLog.ts (Zugprotokoll: signierte Züge); Bildschirme in src/screens/.

import type { Profile, RankedMatch } from './account.svelte';
import type { RankedRecord, SeatKeys } from '../core/ranked';
import { prefs } from './prefs.svelte';
import { connReadyText, netErrorText, t, type NetErrorKey } from './i18n';
import { sanitizeLoadout, type Action, type Color, type Loadout, type State } from '../core/chess';
import { makeNonce, type MatchStart } from './protocol';
import { rollMirrorLoadout, type DraftState, type GameFormat } from './modes';
import type { ClockState, TimeControlId } from './clock';
import type { BotLevel } from './bot';
import { PUZZLES } from './puzzles';
import { sanitizeBotRating } from './botRating';
import { BOTS, defaultBot, type BotId } from './bots';
import { sanitizeProgress } from './campaign';
import { readJson, readSession, readText } from './storage';
import type { Net } from '../net';
import type { PuzzleMode } from './route';
import type { AchId } from './achievements';
/** Online-Partien tragen `id` und `key` (geheimer Partieschlüssel für den Sitz-Nachweis). */
export type GameSession = {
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
  /** Nach Partieende: in dieser Partie neu erreichte Erfolge (gesetzt = schon ausgewertet). */
  ach?: AchId[];
};
/** Ein verschicktes Commitment samt dem, was es verbirgt. */
export type Sent = { lo: Loadout; nonce: string; commit: string };
export type PendingHost = {
  id: string;
  hostColor: Color;
  name: string;
  mine: Sent;
  guestCommit: string;
  format: 'free' | 'mirror';
  tc: TimeControlId;
  c960?: boolean;
};
export type PendingGuest = {
  id: string;
  start: MatchStart;
  key: string;
  format: 'free' | 'mirror';
  tc: TimeControlId;
};
export type DraftSession =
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
      c960?: boolean;
    };

export const MATCH_PREFIX = 's27:match:';
export const recKey = (code: string, host: boolean) => MATCH_PREFIX + code + (host ? ':h' : ':g');
export const CAMPAIGN_KEY = 's27:campaign';
export const BOT_ELO_KEY = 's27:botElo';
export const LAST_BOT_KEY = 's27:lastBot';
/** Zuletzt gewählter Bot; ein Wert, der nicht in BOTS steht, zählt als nicht gesetzt. */
export const readLastBot = (): BotId | null => BOTS.find((b) => b.id === readText(LAST_BOT_KEY, ''))?.id ?? null;
export const DEFAULT_LOADOUT: Loadout = { evo: 'n', hero: 'b', champ: 'k' };
export const FORMATS: readonly GameFormat[] = ['mirror', 'draft', 'free'];
const PUZZLE_IDS = new Set(PUZZLES.map((p) => p.id));

/** Gelöste Rätsel-IDs (gegen die bekannten IDs geprüft). */
export function readSolved(): string[] {
  return readJson<string[]>('s27:puzzles', [], (raw) =>
    Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && PUZZLE_IDS.has(x)) : [],
  );
}

export const readPuzzleCount = (): number => readSolved().length;

export type Screen =
  | 'home' | 'localSetup' | 'botSetup' | 'pickW' | 'handoff' | 'pickB' | 'draft' | 'lobby' | 'game' | 'replay'
  | 'puzzles' | 'campaign' | 'queue' | 'leaderboard' | 'learn' | 'settings' | 'online' | 'watch' | 'stats';

/** Partie, Lobby, Auswahl, Übergabe und Draft: Kopf-Menü und Tab-Leiste sind dort ausgeblendet. */
export const BUSY_SCREENS: readonly Screen[] = ['game', 'lobby', 'draft', 'pickW', 'pickB', 'handoff', 'watch'];

/** Gewertete Partie: `key` eigenes Signaturpaar (privat nur in sessionStorage), `gameId` die gewertete Partie im
 *  Raum (Revanchen zählen nicht), `recs` alle bekannten signierten Einträge, `sent` so viele davon hat der Server,
 *  `done` der Server hat entschieden, `keys` Schlüssel beider Seiten laut Server (Cache), `resuming` dieses Gerät setzt
 *  die Partie fort und wartet auf den Spielstand. */
export type RankedState = RankedMatch & {
  key?: { pub: string; priv: JsonWebKey }; keys?: Record<Color, SeatKeys>; resuming?: boolean; gameId?: string;
  recs?: RankedRecord[]; sent?: number; done?: boolean;
};

/** Gewertete Partie übersteht Neuladen des Tabs (sessionStorage, nur für denselben Raum). */
function readRanked(): RankedState | null {
  try {
    const r = JSON.parse(readSession('s27:ranked') ?? 'null');
    return r && typeof r.id === 'string' && typeof r.room === 'string' && location.hash.includes(r.room) ? r : null;
  } catch {
    return null;
  }
}

class App {
  screen = $state<Screen>('home');
  showAccount = $state(false);
  showRules = $state(false);
  ranked = $state<RankedState | null>(readRanked());
  /** Laufende gewertete Partie des angemeldeten Spielers (Server-ID) oder null, siehe `refreshOngoing`. */
  ongoing = $state<string | null>(null);
  /** Eigene Wertungsänderung der letzten gewerteten Partie (`match`), sobald der Server sie verbucht hat. */
  ratingChange = $state<{ match: string; delta: number; rating: number } | null>(null);
  queueSince = $state<number | null>(null);
  queueErr = $state<string | null>(null);
  queueNow = $state(Date.now());
  rankTc = $state<TimeControlId>('5+0');
  rankFormat = $state<GameFormat>('mirror');
  board = $state<Profile[] | null>(null);
  boardError = $state(false);
  campaignDone = $state(readJson(CAMPAIGN_KEY, 0, sanitizeProgress));
  name = $state(readText('s27:name', t(prefs.lang).defaultPlayer));
  loadout = $state<Loadout>(readJson('s27:loadout', DEFAULT_LOADOUT, sanitizeLoadout));
  loadoutB = $state<Loadout>({ evo: 'p', hero: 'r', champ: 'q' });
  game = $state.raw<GameSession | null>(null);
  hideResult = $state(false);
  /** Handle auf die Partieansicht (Game.svelte): Rückblick und Verlassen mit Bestätigung. */
  gameView = $state<{ review: () => void; leaveClick: () => void }>();
  flipped = $state(false);
  joinInput = $state('');
  puzzleSolved = $state(readPuzzleCount());
  botRating = $state(readJson(BOT_ELO_KEY, sanitizeBotRating(null), sanitizeBotRating));
  puzzleMode = $state<PuzzleMode>('all');

  // Format- und Modus-Einstellungen
  localFormat = $state<GameFormat>('mirror');
  localTc = $state<TimeControlId>('none');
  lastBot = $state<BotId | null>(readLastBot());
  botId = $state<BotId>(this.lastBot ?? defaultBot(2).id);
  botColorPref = $state<'w' | 'b' | 'random'>('w');
  botFormat = $state<GameFormat>('mirror');
  botTc = $state<TimeControlId>('none');
  onlineFormat = $state<GameFormat>(this.ranked ? (this.ranked.format as GameFormat) : 'mirror');
  onlineTc = $state<TimeControlId>(this.ranked ? (this.ranked.tc as TimeControlId) : 'none');
  /** Chess960-Startstellung für Lokal, Bot und Online (nicht gewertet, nicht Kampagne). */
  c960 = $state(false);
  mirrorSeed = $state(makeNonce());
  mirrorLoadout = $derived(rollMirrorLoadout(this.mirrorSeed));

  /** Offener Draft */
  draftSession = $state<DraftSession | null>(null);
  botThinking = $state(false);

  // Schachuhr, Abbruch-Timer, Remis-Angebot, Emotes
  clock = $state<ClockState | null>(null);
  clockNow = $state(Date.now());
  /** Zuschauer im Raum (Gastgeber zählt selbst, der Gast bekommt die Zahl per `watchers`). */
  watchers = $state(0);
  disconnectedAt = $state<number | null>(null);
  drawOffer = $state<'none' | 'outgoing' | 'incoming'>('none');
  emotesMuted = $state(false);
  reactions = $state<Partial<Record<Color, { text: string; seq: number }>>>({});

  // Online
  room = $state('');
  isHost = $state(false);
  peerConnected = $state(false);
  peerName = $state<string | null>(null);
  peerCommit = $state<string | null>(null);
  peerGone = $state(false);
  starting = $state(false);
  netErrorKey = $state<NetErrorKey | null>(null);
  /** Dieses Gerät wurde per Übergabe-Link abgelöst: stumm, die Partie läuft auf einem anderen Gerät weiter. */
  handedOver = $state(false);
  /** Meldung zu einem abgewiesenen Übergabe-Link (Wörterbuch-Schlüssel). */
  handoverError = $state<'handoverInvalid' | 'handoverVersion' | 'handoverStale' | 'handoverEnded' | null>(null);
  /** Frisch erzeugter Übergabe-Link (nur im Speicher, solange der Dialog offen ist). */
  handoverLink = $state<string | null>(null);
  copyState = $state<'copied' | 'selected' | null>(null);
  netKind = $state<'p2p' | 'local' | null>(null);
  linkEl = $state<HTMLInputElement>();
  canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  // Nicht reaktiv: Verbindung und Timer
  net: Net | null = null;
  seatShown = false; // Gegner weiß, dass wir in der aktuellen Partie sitzen
  peerN: number | null = null; // Aktionsanzahl des Gegners laut `resume`
  startTimer: ReturnType<typeof setTimeout> | undefined;
  admitTimer: ReturnType<typeof setTimeout> | undefined;
  copyTimer: ReturnType<typeof setTimeout> | undefined;
  botDraftTimer: ReturnType<typeof setTimeout> | undefined;
  reactionTimers: Partial<Record<Color, ReturnType<typeof setTimeout>>> = {};

  tr = $derived(t(prefs.lang));
  netError = $derived(this.netErrorKey ? netErrorText(this.netErrorKey, prefs.lang) : null);
  copyFeedback = $derived(this.copyState === 'copied' ? this.tr.copied : this.copyState === 'selected' ? this.tr.linkSelected : '');
  gameNames = $derived(this.game?.names ?? { w: this.tr.white, b: this.tr.black });
  rankedLive = $derived(!!this.ranked?.key && !this.ranked.done && !!this.ranked.gameId);
  link = $derived(location.origin + location.pathname + location.search + '#room=' + this.room);
  /** Verbindungszustand für Lobby und Kopfzeile. */
  conn = $derived(!this.room ? null : !this.netKind ? 'connecting' : this.peerGone ? 'lost' : this.peerConnected ? 'ready' : 'waiting');
  connText = $derived(
    this.conn === 'connecting'
      ? this.tr.connConnecting
      : this.conn === 'lost'
        ? this.tr.connLost
        : this.conn === 'ready'
          ? connReadyText(this.peerName ?? this.tr.defaultOpponent, prefs.lang)
          : this.tr.connWaiting,
  );
}

export const app = new App();
