// Gemeinsamer Zustand der App (ein Objekt, reaktiv durch Svelte 5): Bildschirme, Partie, Online, gewertete Partie.
// Logik steht in play.svelte.ts (lokal, Bot, Draft) mit draw.ts (Remis-Angebot), online.svelte.ts mit room.ts (Raum, Commit-Reveal, Wiederaufnahme) und
// ranked.svelte.ts (Warteschlange mit queue.ts, Gerätewechsel) mit rankedLog.ts (Zugprotokoll: signierte Züge); Bildschirme in src/screens/.

import type { AccountErrorKey } from './accountError';
import type { AccMode } from './accountForm';
import type { Profile, RankedMatch } from './account.svelte';
import type { RankedRecord, SeatKeys, ServerReason } from '../core/ranked';
import { prefs } from './prefs.svelte';
import { connReadyText, netErrorText, t, type NetErrorKey } from './i18n';
import { sanitizeLoadout, type Action, type Color, type Loadout, type State } from '../core/chess';
import { makeNonce, type MatchStart } from './protocol';
import { rollMirrorLoadout, type DraftState, type GameFormat } from './modes';
import type { ClockState, TimeControlId } from './clock';
import type { BotLevel } from './bot';
import { sanitizeBotRating } from './botRating';
import { BOTS, defaultBot, type BotId } from './bots';
import { readCampaignDone, readPuzzleCount } from './progress';
import { readJson, readSession, readText, writeJson } from './storage';
import { BOT_PICK_KEY, ONB_KEY, knowsChess, sanitizeBotPick, suggestBot, type FirstResult } from './onboarding';
import type { PuzzleMode, Screen } from './route';
import type { ReplayProblem } from './replay';
export type { Screen };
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
  /** Online: seit wann (ms) die Verbindung zum Gegner fehlt (eigene Beobachtung für dessen Ergebnis). */
  awayAt?: number;
  /** Online: wann dieses Gerät aus eigener langer Abwesenheit zurückkam, ohne den Gegner seither angetroffen zu haben. */
  returnedAt?: number;
  format: GameFormat;
  tc: TimeControlId;
  /** Bot-Partie: Stärkegruppe und Bot mit Charakter (src/lib/bots.ts; fehlt bei älteren gespeicherten Partien). */
  bot?: { level: BotLevel; id?: BotId; delta?: number };
  /** Gewertet: Der Server hat entschieden, mit diesem Grund (leer: keiner genannt). */
  decided?: ServerReason | '';
  /** Der Server hat die Partie ohne Wertung beendet: `s.result` sperrt nur das Brett, sie zählt nirgends mit. */
  unrated?: boolean;
  /** Kapitel der Kampagne (Index in CHAPTERS). */
  campaign?: number;
  /** Nach einem Kampagnen-Sieg: Kapitelstand vor der Partie (gesetzt = Sieg schon verbucht). */
  campaignBefore?: number;
  /** Nach Partieende: in dieser Partie neu erreichte Erfolge (gesetzt = schon ausgewertet). */
  ach?: AchId[];
  /** Puls am Punkt „bereit“ in den ersten zwei gestarteten Partien des Geräts. */
  pulse?: boolean;
  /** Replay aus einer älteren Regelversion (Hinweis in der Wiedergabe). */
  outdatedRules?: boolean;
  /** Replay aus anderer Regelversion: ihr Fingerabdruck, damit Weiterteilen ihn behält. */
  rulesHash?: string;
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

export { MATCH_PREFIX, recKey } from './storage';
export const BOT_ELO_KEY = 's27:botElo';
export const LAST_BOT_KEY = 's27:lastBot';
/** Gesicherte Partie (match.ts, `SavedGame`): genau eine. */
export const SAVED_KEY = 's27:saved';
/** Zuletzt gewählter Bot; ein Wert, der nicht in BOTS steht, zählt als nicht gesetzt. */
export const readLastBot = (): BotId | null => BOTS.find((b) => b.id === readText(LAST_BOT_KEY, ''))?.id ?? null;
const readBotPick = () => readJson(BOT_PICK_KEY, sanitizeBotPick(null), sanitizeBotPick);
export const saveBotPick = (patch: Partial<ReturnType<typeof readBotPick>>) => { writeJson(BOT_PICK_KEY, { v: 1, ...readBotPick(), ...patch }); };
/** Vorwahl und „Nochmal“ nach der ersten Partie (Regel: `suggestBot`); `first` = eben beendete erste Partie. Ohne eigene Wahl im Speicher gilt der zuletzt gespielte Bot. */
export const preferredBot = (first?: FirstResult): BotId => {
  const pick = readBotPick();
  return suggestBot({ chosen: pick.chosen ?? readLastBot(), knows: knowsChess(readJson<unknown>(ONB_KEY, null)), first: first ?? pick.first }) ?? defaultBot(2).id;
};
export const DEFAULT_LOADOUT: Loadout = { evo: 'n', hero: 'b', champ: 'k' };

/** Gewertete Partie: `key` eigenes Signaturpaar (privat nur in sessionStorage), `gameId` die gewertete Partie im
 *  Raum (Revanchen zählen nicht), `recs` alle bekannten signierten Einträge, `sent` so viele davon hat der Server,
 *  `done` der Server hat entschieden, `keys` Schlüssel beider Seiten laut Server (Cache), `resuming` dieses Gerät setzt
 *  die Partie fort und wartet auf den Spielstand. */
export type RankedState = RankedMatch & {
  key?: { pub: string; priv: JsonWebKey }; keys?: Record<Color, SeatKeys>; resuming?: boolean; gameId?: string;
  /** Karten zur hinterlegten Prüfsumme; überstehen Neuladen. */
  setup?: { lo: Loadout; nonce: string };
  /** So hat der Server die Partie beendet. */
  outcome?: { status: 'done' | 'abandoned'; result?: 'w' | 'b' | 'd'; reason?: ServerReason };
  recs?: RankedRecord[]; sent?: number; done?: boolean; viaServer?: boolean;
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

export class App {
  screen = $state<Screen>('home');
  showAccount = $state(false);
  /** Reiter beim Öffnen des Konto-Fensters; null = nach Gerät (accountForm.ts, defaultAccMode). */
  accountMode = $state<AccMode | null>(null);
  /** Konto-Fenster öffnen, optional direkt auf „Registrieren“ bzw. „Anmelden“. */
  openAccount = (mode: AccMode | null = null) => { this.accountMode = mode; this.showAccount = true; };
  showRules = $state(false);
  ranked = $state<RankedState | null>(readRanked());
  /** Laufende gewertete Partie des angemeldeten Spielers (Server-ID) oder null, siehe `refreshOngoing`. */
  ongoing = $state<string | null>(null);
  /** Eigene Wertungsänderung der letzten gewerteten Partie (`match`), sobald der Server sie verbucht hat. */
  ratingChange = $state<{ match: string; delta: number; rating: number } | null>(null);
  queueSince = $state<number | null>(null);
  /** Fehler der Warteschlange als Textschlüssel (nie die Rohmeldung), Anzeige in Queue.svelte */
  queueErr = $state<AccountErrorKey | null>(null);
  queueNow = $state(Date.now());
  rankTc = $state<TimeControlId>('5+0');
  rankFormat = $state<GameFormat>('mirror');
  board = $state<Profile[] | null>(null);
  boardError = $state(false);
  campaignDone = $state(readCampaignDone());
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
  botId = $state<BotId>(preferredBot());
  /** Eigene Gegnerwahl: geht ab jetzt jedem Vorschlag vor. */
  chooseBot = (id: BotId) => { this.botId = id; saveBotPick({ chosen: id }); };
  botColorPref = $state<'w' | 'b' | 'random'>('w');
  hostColorPref = $state<'w' | 'b' | 'random'>('random');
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
  drawOffer = $state<'none' | 'outgoing' | 'incoming' | 'accepted'>('none');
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
  /** Die Kartenwahl (online) brach ab, weil eine Seite neu geladen oder die Verbindung verloren hat. */
  draftAborted = $state(false);
  netErrorKey = $state<NetErrorKey | null>(null);
  /** Dieses Gerät wurde per Übergabe-Link abgelöst: stumm, die Partie läuft auf einem anderen Gerät weiter. */
  handedOver = $state(false);
  /** Eine Adresse der pausierten Warteschlange oder Rangliste wurde aufgerufen: Die Startseite erklärt es. */
  pausedNotice = $state(false);
  /** Meldung zu einem abgewiesenen Übergabe-Link (Wörterbuch-Schlüssel). */
  handoverError = $state<'handoverInvalid' | 'handoverVersion' | 'handoverStale' | 'handoverEnded' | null>(null);
  /** Ein geöffneter Replay-Link ließ sich nicht nachspielen. */
  replayError = $state<ReplayProblem | null>(null);
  /** Frisch erzeugter Übergabe-Link (nur im Speicher, solange der Dialog offen ist). */
  handoverLink = $state<string | null>(null);
  copyState = $state<'copied' | 'selected' | null>(null);
  netKind = $state<'p2p' | 'local' | null>(null);
  linkEl = $state<HTMLInputElement>();
  canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  // Nicht reaktiv: Timer (Verbindung und ihre Timer besitzt der Raum, room.ts)
  copyTimer: ReturnType<typeof setTimeout> | undefined;
  botDraftTimer: ReturnType<typeof setTimeout> | undefined;
  reactionTimers: Partial<Record<Color, ReturnType<typeof setTimeout>>> = {};

  tr = $derived(t(prefs.lang));
  netError = $derived(this.netErrorKey ? netErrorText(this.netErrorKey, prefs.lang) : null);
  copyFeedback = $derived(this.copyState === 'copied' ? this.tr.copied : this.copyState === 'selected' ? this.tr.linkSelected : '');
  gameNames = $derived(this.game?.names ?? { w: this.tr.white, b: this.tr.black });
  rankedLive = $derived(!!this.ranked?.key && !this.ranked.done);
  link = $derived(location.origin + location.pathname + location.search + '#room=' + this.room);
  /** Die Verbindung kommt gar nicht zustande (Kopfzeile und Lobby). */
  noConnection = $derived(this.netErrorKey === 'directFailed' || this.netErrorKey === 'connProblem');
  /** Verbindungszustand für Lobby und Kopfzeile. */
  conn = $derived(!this.room ? null : !this.netKind ? 'connecting' : this.peerGone ? 'lost' : this.peerConnected ? 'ready' : 'waiting');
  connText = $derived(
    this.conn === 'connecting'
      ? this.tr.connConnecting
      : this.conn === 'lost'
        ? this.tr.connLost
        : this.conn === 'ready'
          ? connReadyText(this.peerName ?? this.tr.defaultOpponent, prefs.lang)
          : this.netErrorKey === 'roomBusy'
            ? this.tr.connFull
            : this.noConnection
              ? this.tr.connFailed
              : this.isHost ? this.tr.connWaiting : this.tr.connConnecting,
  );
}

export const app = new App();
