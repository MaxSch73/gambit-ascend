// Hash-Router ohne Bibliothek: reine Funktionen für Adresse <-> Seite. Verdrahtung (hashchange, pushState) in src/App.svelte.
// Bestehende Formate bleiben gültig: `#room=<code>` (Einladung), `#replay=<daten>` (Replay, siehe replay.ts) und `#handover=<daten>` (Übergabe-Link, siehe handover.ts).
import { REPLAY_HASH_PREFIX } from './replay.ts';
import { HANDOVER_HASH_PREFIX } from './handover.ts';

export type PuzzleMode = 'all' | 'tutorial' | 'daily' | 'rush' | 'basics';
export type MenuPage = 'localSetup' | 'botSetup' | 'campaign' | 'queue' | 'leaderboard' | 'puzzles' | 'learn' | 'settings' | 'online' | 'stats';
export type Route =
  | { kind: 'home' }
  | { kind: 'menu'; page: MenuPage; mode: PuzzleMode }
  | { kind: 'play' }
  | { kind: 'room'; code: string }
  | { kind: 'watch'; code: string }
  | { kind: 'replay'; hash: string }
  | { kind: 'handover'; hash: string };

const PAGES: Record<string, MenuPage> = {
  local: 'localSetup', bot: 'botSetup', campaign: 'campaign', ranked: 'queue', leaderboard: 'leaderboard', puzzles: 'puzzles',
  learn: 'learn', settings: 'settings', online: 'online', stats: 'stats',
};
const MODES: readonly PuzzleMode[] = ['all', 'tutorial', 'daily', 'rush', 'basics'];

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
  const page = Object.hasOwn(PAGES, name) ? PAGES[name] : undefined;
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
    case 'menu': {
      const name = Object.keys(PAGES).find((k) => PAGES[k] === r.page)!;
      return '#' + name + (r.page === 'puzzles' && r.mode !== 'all' ? '/' + r.mode : '');
    }
  }
}

/** Muss beim Start schon Supabase geladen werden? Nur bei gespeicherter Sitzung (`sb-…-auth-token`) oder einem Login-Rücksprung
 *  in der Adresse (PKCE-`?code=`, Fehlermeldung, alter Implicit-Hash). Sonst lädt die Bibliothek erst beim Anmelden. */
export function needsAccountCheck(storedKeys: readonly string[], search: string, hash: string): boolean {
  if (storedKeys.some((k) => k.startsWith('sb-') && k.includes('-auth-token'))) return true;
  return /[?&](code|error_description)=/.test(search) || /[#&]access_token=/.test(hash);
}
