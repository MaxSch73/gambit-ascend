// Hash-Router und Seiten-Metadaten ohne Bibliothek: einzige Quelle für Adresse, Bildschirm, Titel und Busy-Status.
// Verdrahtung (hashchange, pushState) in src/App.svelte.
// Bestehende Formate bleiben gültig: `#room=<code>` (Einladung), `#replay=<daten>` (Replay, siehe replay.ts) und `#handover=<daten>` (Übergabe-Link, siehe handover.ts).
import { t, type DictKey, type Lang } from './i18n.ts';
import { REPLAY_HASH_PREFIX } from './replay.ts';
import { HANDOVER_HASH_PREFIX } from './handover.ts';
import { RANKED_OPEN } from './rankedOpen.ts';

export type PuzzleMode = 'all' | 'tutorial' | 'daily' | 'rush' | 'basics';
export type MenuPage = 'ascent' | 'localSetup' | 'botSetup' | 'campaign' | 'queue' | 'leaderboard' | 'puzzles' | 'learn' | 'settings' | 'online' | 'stats';
export type Screen =
  | 'home' | MenuPage | 'pickW' | 'handoff' | 'pickB' | 'draft' | 'lobby' | 'game' | 'replay' | 'watch';

export type Route =
  | { kind: 'home' }
  | { kind: 'menu'; page: MenuPage; mode: PuzzleMode }
  | { kind: 'play' }
  | { kind: 'room'; code: string }
  | { kind: 'watch'; code: string }
  | { kind: 'replay'; hash: string }
  | { kind: 'handover'; hash: string };

const MENU_META: Record<MenuPage, { hash: string; title: DictKey }> = {
  ascent: { hash: 'ascent', title: 'ascentTitle' },
  localSetup: { hash: 'local', title: 'modeLocalTitle' },
  botSetup: { hash: 'bot', title: 'modeBotTitle' },
  campaign: { hash: 'campaign', title: 'modeCampaignTitle' },
  queue: { hash: 'ranked', title: 'modeRankedTitle' },
  leaderboard: { hash: 'leaderboard', title: 'leaderboardTitle' },
  puzzles: { hash: 'puzzles', title: 'modePuzzlesTitle' },
  learn: { hash: 'learn', title: 'navLearn' },
  settings: { hash: 'settings', title: 'settingsTitle' },
  online: { hash: 'online', title: 'modeOnlineTitle' },
  stats: { hash: 'stats', title: 'statsTitle' },
};

const PUZZLE_TITLE: Record<PuzzleMode, DictKey> = {
  all: 'modePuzzlesTitle', tutorial: 'tutorialTitle', daily: 'dailyTitle', rush: 'rushTitle', basics: 'basicsTitle',
};

export const MENU_PAGES = Object.keys(MENU_META) as MenuPage[];
const HASH_TO_PAGE: Record<string, MenuPage> = Object.fromEntries(
  MENU_PAGES.map((page) => [MENU_META[page].hash, page]),
);
const MODES: readonly PuzzleMode[] = ['all', 'tutorial', 'daily', 'rush', 'basics'];

/** Partie, Lobby, Auswahl, Übergabe und Draft: Kopf-Menü und Tab-Leiste sind dort ausgeblendet. */
export const BUSY_SCREENS: readonly Screen[] = ['game', 'lobby', 'draft', 'pickW', 'pickB', 'handoff', 'watch'];
export const isBusyScreen = (s: Screen): boolean => BUSY_SCREENS.includes(s);

/** Warteschlange oder Rangliste, solange sie pausieren (rankedOpen.ts): Die Adresse führt dann zur Startseite. */
export const isPausedRoute = (r: Route, open = RANKED_OPEN): boolean =>
  !open && r.kind === 'menu' && (r.page === 'queue' || r.page === 'leaderboard');

/** `play` steht für alles Flüchtige (Partie, Auswahl, Übergabe, Draft): ohne laufende Partie führt es zum Start. */
export function parseHash(hash: string): Route {
  if (hash.includes(REPLAY_HASH_PREFIX)) return { kind: 'replay', hash };
  if (hash.includes(HANDOVER_HASH_PREFIX)) return { kind: 'handover', hash };
  const watch = /(?:^|[#&?])watch=([a-z0-9]{4,12})\/*(?:[&#]|$)/i.exec(hash);
  if (watch) return { kind: 'watch', code: watch[1].toLowerCase() };
  const room = /(?:^|[#&?])room=([a-z0-9]{4,12})\/*(?:[&#]|$)/i.exec(hash);
  if (room) return { kind: 'room', code: room[1].toLowerCase() };
  const [name, mode] = hash.replace(/^#\/?/, '').split('/');
  if (name === 'play') return { kind: 'play' };
  const page = Object.hasOwn(HASH_TO_PAGE, name) ? HASH_TO_PAGE[name] : undefined;
  if (!page) return { kind: 'home' };
  return { kind: 'menu', page, mode: page === 'puzzles' && MODES.includes(mode as PuzzleMode) ? (mode as PuzzleMode) : 'all' };
}

export function formatHash(r: Route): string {
  switch (r.kind) {
    case 'home': return '';
    case 'play': return '#play';
    case 'room': return '#room=' + r.code;
    case 'watch': return '#watch=' + r.code;
    case 'replay':
    case 'handover': return r.hash;
    case 'menu':
      return '#' + MENU_META[r.page].hash + (r.page === 'puzzles' && r.mode !== 'all' ? '/' + r.mode : '');
  }
}

/** Aktuellen Bildschirm samt Kontext (Raum, Zuschauer, Rätselmodus, Replay-Hash) auf seine Route abbilden. */
export function routeOfScreen(
  screen: Screen,
  ctx: { room?: string; watchRoom?: string; puzzleMode: PuzzleMode; hash?: string },
): Route {
  if (screen === 'home') return { kind: 'home' };
  if (screen === 'replay') return { kind: 'replay', hash: ctx.hash ?? '' };
  if (screen === 'watch') return { kind: 'watch', code: ctx.watchRoom ?? '' };
  if (ctx.room && (screen === 'lobby' || screen === 'game' || screen === 'draft')) return { kind: 'room', code: ctx.room };
  if (Object.hasOwn(MENU_META, screen)) {
    const page = screen as MenuPage;
    return { kind: 'menu', page, mode: page === 'puzzles' ? ctx.puzzleMode : 'all' };
  }
  return { kind: 'play' };
}

/** Dokumenttitel der Route, z. B. „Rätsel – Gambit Ascend“; die Startseite heißt nur „Gambit Ascend“. */
export function docTitle(r: Route, lang: Lang): string {
  const tr = t(lang);
  const page =
    r.kind === 'home' ? null
    : r.kind === 'menu' ? tr[r.page === 'puzzles' ? PUZZLE_TITLE[r.mode] : MENU_META[r.page].title]
    : r.kind === 'room' ? `${tr.room} ${r.code}`
    : r.kind === 'watch' ? tr.docWatch
    : r.kind === 'replay' ? tr.docReplay
    : tr.docGame;
  return page ? `${page} – ${tr.title}` : tr.title;
}

/** Muss beim Start schon Supabase geladen werden? Nur bei gespeicherter Sitzung (`sb-…-auth-token`) oder einem Login-Rücksprung
 *  in der Adresse (PKCE-`?code=`, Fehlermeldung, alter Implicit-Hash). Sonst lädt die Bibliothek erst beim Anmelden. */
export function needsAccountCheck(storedKeys: readonly string[], search: string, hash: string): boolean {
  if (storedKeys.some((k) => k.startsWith('sb-') && k.includes('-auth-token'))) return true;
  return /[?&](code|error_description)=/.test(search) || /[#&]access_token=/.test(hash);
}
