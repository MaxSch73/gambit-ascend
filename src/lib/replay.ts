// Kompakte, backend-freie Replay-Links (#replay=...) und S27-PGN-Export für Schach 2027.
// Rein, deterministisch, ohne externe Abhängigkeiten; jede geladene Partie wird streng über `play()` geprüft.
import {
  CHAMPS,
  EVOS,
  HEROES,
  newGame,
  play,
  sanitizeLoadout,
  type Action,
  type Color,
  type Kind,
  type Loadout,
  type State,
} from '../core/chess.ts';
import { cleanName } from './protocol.ts';

export const REPLAY_HASH_PREFIX = '#replay=';

const MAX_REPLAY_TOKEN_LEN = 32_768;
const MAX_REPLAY_ACTIONS = 2_000;
const PROMO_LIST: readonly ('q' | 'r' | 'b' | 'n')[] = ['q', 'r', 'b', 'n'];

export type CompactAction =
  | readonly [0, number, number]
  | readonly [0, number, number, number]
  | readonly [1, number]
  | readonly [1, number, number]
  | readonly [2, number, number]
  | readonly [3, 0 | 1];

export interface ReplayPayload {
  v: 1;
  w: Loadout;
  b: Loadout;
  names?: [string, string];
  actions: CompactAction[];
}

export interface ReplayData {
  w: Loadout;
  b: Loadout;
  names: Record<Color, string>;
  actions: Action[];
  states: State[];
}

// ---------- Reines Base64url (UTF-8-sicher, Browser + Node) ----------

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const B64_LOOKUP = new Int16Array(128).fill(-1);
for (let i = 0; i < B64_ALPHABET.length; i++) B64_LOOKUP[B64_ALPHABET.charCodeAt(i)] = i;

function base64UrlEncode(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const has1 = i + 1 < bytes.length;
    const has2 = i + 2 < bytes.length;
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;
    const n = (b0 << 16) | (b1 << 8) | b2;
    out += B64_ALPHABET[(n >>> 18) & 63];
    out += B64_ALPHABET[(n >>> 12) & 63];
    if (has1) out += B64_ALPHABET[(n >>> 6) & 63];
    if (has2) out += B64_ALPHABET[n & 63];
  }
  return out;
}

function base64UrlDecode(token: string): Uint8Array | null {
  const len = token.length;
  if (len === 0 || len % 4 === 1) return null;
  const outLen = Math.floor((len * 3) / 4);
  const out = new Uint8Array(outLen);
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const c0 = token.charCodeAt(i);
    const c1 = token.charCodeAt(i + 1);
    const c2 = i + 2 < len ? token.charCodeAt(i + 2) : -1;
    const c3 = i + 3 < len ? token.charCodeAt(i + 3) : -1;
    const v0 = c0 < 128 ? B64_LOOKUP[c0] : -1;
    const v1 = c1 < 128 ? B64_LOOKUP[c1] : -1;
    const v2 = c2 === -1 ? 0 : c2 < 128 ? B64_LOOKUP[c2] : -1;
    const v3 = c3 === -1 ? 0 : c3 < 128 ? B64_LOOKUP[c3] : -1;
    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return null;
    const n = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
    out[p++] = (n >>> 16) & 255;
    if (c2 !== -1) out[p++] = (n >>> 8) & 255;
    if (c3 !== -1) out[p++] = n & 255;
  }
  return out;
}

// ---------- Kompakte Aktions-Kodierung ----------

function packAction(a: Action): CompactAction {
  if (a.t === 'move') {
    if (a.promo !== undefined) {
      const idx = PROMO_LIST.indexOf(a.promo as 'q' | 'r' | 'b' | 'n');
      if (idx >= 0) return [0, a.from, a.to, idx];
    }
    return [0, a.from, a.to];
  }
  if (a.t === 'hero') {
    return a.target !== undefined ? [1, a.from, a.target] : [1, a.from];
  }
  if (a.t === 'champ') {
    return [2, a.from, a.to];
  }
  return [3, a.c === 'w' ? 0 : 1];
}

function isSq(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 64;
}

function unpackAction(raw: unknown): Action | null {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > 4) return null;
  const tag = raw[0];
  if (tag === 0) {
    if ((raw.length !== 3 && raw.length !== 4) || !isSq(raw[1]) || !isSq(raw[2])) return null;
    if (raw.length === 4) {
      const pIdx = raw[3];
      if (typeof pIdx !== 'number' || !Number.isInteger(pIdx) || pIdx < 0 || pIdx >= PROMO_LIST.length) return null;
      return { t: 'move', from: raw[1], to: raw[2], promo: PROMO_LIST[pIdx] };
    }
    return { t: 'move', from: raw[1], to: raw[2] };
  }
  if (tag === 1) {
    if ((raw.length !== 2 && raw.length !== 3) || !isSq(raw[1])) return null;
    if (raw.length === 3) {
      if (!isSq(raw[2])) return null;
      return { t: 'hero', from: raw[1], target: raw[2] };
    }
    return { t: 'hero', from: raw[1] };
  }
  if (tag === 2) {
    if (raw.length !== 3 || !isSq(raw[1]) || !isSq(raw[2])) return null;
    return { t: 'champ', from: raw[1], to: raw[2] };
  }
  if (tag === 3) {
    if (raw.length !== 2 || (raw[1] !== 0 && raw[1] !== 1)) return null;
    return { t: 'resign', c: raw[1] === 0 ? 'w' : 'b' };
  }
  return null;
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

function parseStrictLoadout(raw: unknown): Loadout | null {
  if (!isRecord(raw)) return null;
  const okPiece = (v: unknown) => v === null || v === 'p' || v === 'n' || v === 'b' || v === 'r';
  const okChamp = (v: unknown) => v === null || v === 'k' || v === 'q';
  if (!okPiece(raw.evo) || !okPiece(raw.hero) || !okChamp(raw.champ)) return null;
  return {
    evo: raw.evo as Kind | null,
    hero: raw.hero as Kind | null,
    champ: raw.champ as 'k' | 'q' | null,
  };
}

/** Extrahiert den reinen Base64url-Token aus einem Token, Hash (`#replay=...`), Query oder einer URL. */
export function extractReplayToken(hashOrToken: string): string | null {
  if (typeof hashOrToken !== 'string') return null;
  const s = hashOrToken.trim();
  if (!s) return null;

  const hashIdx = s.indexOf('#replay=');
  if (hashIdx >= 0) {
    const rest = s.slice(hashIdx + '#replay='.length).split(/[&#\s]/)[0];
    return rest || null;
  }
  const queryMatch = /(?:^|[?&])replay=([A-Za-z0-9_-]+)/.exec(s);
  if (queryMatch) return queryMatch[1];

  if (/^[A-Za-z0-9_-]+$/.test(s)) return s;
  return null;
}

/** Kodiert eine Partie als kompakten, URL-sicheren Base64url-Token (für `#replay=<token>`). */
export function encodeReplay(data: {
  w: Loadout;
  b: Loadout;
  names?: Record<Color, string>;
  actions: Action[];
}): string {
  const payload: ReplayPayload = {
    v: 1,
    w: sanitizeLoadout(data.w),
    b: sanitizeLoadout(data.b),
    actions: data.actions.map(packAction),
  };
  if (data.names) {
    payload.names = [cleanName(data.names.w, 'Weiß'), cleanName(data.names.b, 'Schwarz')];
  }
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  return base64UrlEncode(bytes);
}

/**
 * Dekodiert einen Replay-Link oder -Token und spielt jede Aktion streng über `play()` nach.
 * Gibt `null` zurück bei manipulierten, korrupten oder regelwidrigen Links.
 */
export function decodeReplay(hashOrToken: string): ReplayData | null {
  const token = extractReplayToken(hashOrToken);
  if (!token || token.length > MAX_REPLAY_TOKEN_LEN) return null;

  const bytes = base64UrlDecode(token);
  if (!bytes) return null;

  let parsed: unknown;
  try {
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    parsed = JSON.parse(json);
  } catch {
    return null;
  }

  if (!isRecord(parsed) || parsed.v !== 1) return null;
  const w = parseStrictLoadout(parsed.w);
  const b = parseStrictLoadout(parsed.b);
  if (!w || !b) return null;

  let names: Record<Color, string> = { w: 'Weiß', b: 'Schwarz' };
  if (parsed.names !== undefined) {
    if (
      !Array.isArray(parsed.names) ||
      parsed.names.length !== 2 ||
      typeof parsed.names[0] !== 'string' ||
      typeof parsed.names[1] !== 'string'
    ) {
      return null;
    }
    names = {
      w: cleanName(parsed.names[0], 'Weiß'),
      b: cleanName(parsed.names[1], 'Schwarz'),
    };
  }

  if (!Array.isArray(parsed.actions) || parsed.actions.length > MAX_REPLAY_ACTIONS) return null;

  const initial = newGame(w, b);
  const states: State[] = [initial];
  const actions: Action[] = [];
  let cur = initial;

  for (const rawAct of parsed.actions) {
    const action = unpackAction(rawAct);
    if (!action) return null;
    const next = play(cur, action);
    if (!next) return null;
    actions.push(action);
    states.push(next);
    cur = next;
  }

  return { w, b, names, actions, states };
}

// ---------- S27-PGN-Export ----------

const EVO_NAMES_EN: Partial<Record<Kind, string>> = {
  p: 'Veteran',
  n: 'Wild Leap',
  b: 'Colorchanger',
  r: 'Battering Ram',
};

const HERO_NAMES_EN: Partial<Record<Kind, string>> = {
  p: 'Shieldbearer',
  n: 'Scout',
  b: 'Seer',
  r: 'Bulwark',
};

const CHAMP_NAMES_EN: Record<'k' | 'q', string> = {
  k: 'Monarch',
  q: 'Empress',
};

const DE_TO_EN_LETTER: Record<string, string> = { S: 'N', L: 'B', T: 'R', D: 'Q', K: 'K' };
const DE_TO_EN_HERO: Record<string, string> = {
  Schildträger: 'Shieldbearer',
  Kundschafter: 'Scout',
  Seher: 'Seer',
  Bollwerk: 'Bulwark',
};
const DE_TO_EN_CHAMP: Record<string, string> = {
  Monarch: 'Monarch',
  Kaiserin: 'Empress',
};

function escapePgnTag(s: string): string {
  return s.replace(/[\r\n]+/g, ' ').replace(/\\/g, '\\\\').replace(/"/g, '\\"').trim();
}

function formatLoadoutTag(lo: Loadout, lang: 'de' | 'en'): string {
  const s = sanitizeLoadout(lo);
  if (!s.evo && !s.hero && !s.champ) return lang === 'en' ? 'Classical' : 'Klassisch';
  const parts: string[] = [];
  if (s.evo) {
    const name = lang === 'en' ? (EVO_NAMES_EN[s.evo] ?? s.evo) : (EVOS[s.evo]?.name ?? s.evo);
    parts.push(`Evo: ${name}`);
  }
  if (s.hero) {
    const label = lang === 'en' ? 'Hero' : 'Held';
    const name = lang === 'en' ? (HERO_NAMES_EN[s.hero] ?? s.hero) : (HEROES[s.hero]?.name ?? s.hero);
    parts.push(`${label}: ${name}`);
  }
  if (s.champ) {
    const name = lang === 'en' ? CHAMP_NAMES_EN[s.champ] : CHAMPS[s.champ].name;
    parts.push(`Champion: ${name}`);
  }
  return parts.join(' | ');
}

function formatMoveForPgn(raw: string, lang: 'de' | 'en'): string {
  if (lang === 'de') return raw;
  if (raw === 'Aufgabe') return 'Resign';
  if (raw.startsWith('★ ')) {
    const rest = raw.slice(2);
    const sp = rest.indexOf(' ');
    if (sp > 0) {
      const name = rest.slice(0, sp);
      return '★ ' + (DE_TO_EN_HERO[name] ?? name) + rest.slice(sp);
    }
    return raw;
  }
  if (raw.startsWith('♚ ') || raw.startsWith('♛ ')) {
    const prefix = raw.slice(0, 2);
    const rest = raw.slice(2);
    const sp = rest.indexOf(' ');
    if (sp > 0) {
      const name = rest.slice(0, sp);
      return prefix + (DE_TO_EN_CHAMP[name] ?? name) + rest.slice(sp);
    }
    return raw;
  }
  if (raw.startsWith('O-O')) return raw;
  let out = raw;
  const m = /^([SLTDK])([a-h][1-8][x-][a-h][1-8].*)$/.exec(out);
  if (m) out = DE_TO_EN_LETTER[m[1]] + m[2];
  return out.replace(/=([SLTD])/, (_, l: string) => '=' + DE_TO_EN_LETTER[l]);
}

function pgnResultToken(state: State): string {
  if (!state.result) return '*';
  if (state.result.winner === 'w') return '1-0';
  if (state.result.winner === 'b') return '0-1';
  return '1/2-1/2';
}

/** Erzeugt einen lesbaren S27-PGN-Export mit Kopfzeilen, Loadouts, Ergebnis und nummerierten Zügen. */
export function formatS27Pgn(data: {
  w: Loadout;
  b: Loadout;
  names: Record<Color, string>;
  finalState: State;
  lang?: 'de' | 'en';
}): string {
  const lang = data.lang ?? 'de';
  const result = pgnResultToken(data.finalState);
  const wName = escapePgnTag(cleanName(data.names.w, lang === 'en' ? 'White' : 'Weiß'));
  const bName = escapePgnTag(cleanName(data.names.b, lang === 'en' ? 'Black' : 'Schwarz'));
  const wLo = escapePgnTag(formatLoadoutTag(data.w, lang));
  const bLo = escapePgnTag(formatLoadoutTag(data.b, lang));

  const headers = [
    '[Event "Schach 2027"]',
    `[White "${wName}"]`,
    `[Black "${bName}"]`,
    `[WhiteLoadout "${wLo}"]`,
    `[BlackLoadout "${bLo}"]`,
    `[Result "${result}"]`,
  ];

  const moves = data.finalState.history.map((m) => formatMoveForPgn(m, lang));
  const pairs: string[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    const moveNo = i / 2 + 1;
    const whiteMove = moves[i];
    const blackMove = moves[i + 1];
    pairs.push(blackMove !== undefined ? `${moveNo}. ${whiteMove} ${blackMove}` : `${moveNo}. ${whiteMove}`);
  }
  const movetext = pairs.length > 0 ? `${pairs.join(' ')} ${result}` : result;

  return `${headers.join('\n')}\n\n${movetext}`;
}
