// Kompakte, backend-freie Replay-Links (#replay=...) und PGN-Export für Gambit Ascend.
// Rein, deterministisch, ohne externe Abhängigkeiten; jede geladene Partie wird streng über `play()` geprüft.
import {
  backRank960,
  newGame,
  pos960,
  replayStates,
  sanitizeLoadout,
  type Action,
  type Color,
  type Kind,
  type Loadout,
  type State,
} from '../core/chess.ts';
import { cardName } from './cards.ts';
import { cleanName } from './protocol.ts';
import { RULES_VERSION } from './rulesVersion.ts';
import { pgnMovetext } from './san.ts';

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
  /** Chess960-Startstellung (fehlt = normale Aufstellung). */
  p960?: number;
  /** Fingerabdruck der Regelversion (rulesVersion.ts); ältere Links haben keinen. */
  h?: string;
}

export interface ReplayData {
  w: Loadout;
  b: Loadout;
  names: Record<Color, string>;
  actions: Action[];
  states: State[];
  /** Der Link stammt aus einer anderen (älteren) Regelversion, lässt sich aber nachspielen. */
  outdated?: boolean;
  /** Fingerabdruck aus dem Link. */
  h?: string;
}

/** Warum sich ein Link nicht nachspielen lässt: kaputt; aus älterer Version; ohne Fingerabdruck, also nicht zu unterscheiden. */
export type ReplayProblem = 'invalid' | 'outdated' | 'unplayable';

/** Grund, wenn ein an sich lesbarer Link nicht zu den heutigen Regeln passt (`h` = sein Fingerabdruck). */
export const rulesProblem = (h: string | undefined): ReplayProblem =>
  h === undefined ? 'unplayable' : h === RULES_VERSION ? 'invalid' : 'outdated';

// ---------- Reines Base64url (UTF-8-sicher, Browser + Node) ----------

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const B64_LOOKUP = new Int16Array(128).fill(-1);
for (let i = 0; i < B64_ALPHABET.length; i++) B64_LOOKUP[B64_ALPHABET.charCodeAt(i)] = i;

export function base64UrlEncode(bytes: Uint8Array): string {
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

export function base64UrlDecode(token: string): Uint8Array | null {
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
  p960?: number;
  /** Fingerabdruck eines weitergeteilten Replays aus anderer Regelversion; sonst gilt die eigene. */
  h?: string;
}): string {
  const payload: ReplayPayload = {
    v: 1,
    w: sanitizeLoadout(data.w),
    b: sanitizeLoadout(data.b),
    actions: data.actions.map(packAction),
    h: data.h ?? RULES_VERSION,
  };
  const p960 = pos960(data.p960);
  if (p960 !== undefined) payload.p960 = p960;
  if (data.names) {
    payload.names = [cleanName(data.names.w, 'Weiß'), cleanName(data.names.b, 'Schwarz')];
  }
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  return base64UrlEncode(bytes);
}

/** Wie `readReplay`, aber `null` statt des Grundes. */
export function decodeReplay(hashOrToken: string): ReplayData | null {
  const rep = readReplay(hashOrToken);
  return typeof rep === 'string' ? null : rep;
}

/**
 * Dekodiert einen Replay-Link oder -Token und spielt jede Aktion streng über `play()` nach.
 * Manipulierte, korrupte oder regelwidrige Links ergeben den Grund statt der Partie.
 */
export function readReplay(hashOrToken: string): ReplayData | ReplayProblem {
  const token = extractReplayToken(hashOrToken);
  if (!token || token.length > MAX_REPLAY_TOKEN_LEN) return 'invalid';

  const bytes = base64UrlDecode(token);
  if (!bytes) return 'invalid';

  let parsed: unknown;
  try {
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    parsed = JSON.parse(json);
  } catch {
    return 'invalid';
  }

  if (!isRecord(parsed) || parsed.v !== 1) return 'invalid';
  const h = parsed.h;
  if (h !== undefined && typeof h !== 'string') return 'invalid';
  const w = parseStrictLoadout(parsed.w);
  const b = parseStrictLoadout(parsed.b);
  if (!w || !b) return 'invalid';

  let names: Record<Color, string> = { w: 'Weiß', b: 'Schwarz' };
  if (parsed.names !== undefined) {
    if (
      !Array.isArray(parsed.names) ||
      parsed.names.length !== 2 ||
      typeof parsed.names[0] !== 'string' ||
      typeof parsed.names[1] !== 'string'
    ) {
      return 'invalid';
    }
    names = {
      w: cleanName(parsed.names[0], 'Weiß'),
      b: cleanName(parsed.names[1], 'Schwarz'),
    };
  }

  if (!Array.isArray(parsed.actions) || parsed.actions.length > MAX_REPLAY_ACTIONS) return 'invalid';

  if (parsed.p960 !== undefined && pos960(parsed.p960) === undefined) return 'invalid';
  const actions: Action[] = [];
  for (const rawAct of parsed.actions) {
    const action = unpackAction(rawAct);
    if (!action) return 'invalid';
    actions.push(action);
  }
  const states = replayStates(w, b, actions, pos960(parsed.p960));
  if (!states) return rulesProblem(h);

  return { w, b, names, actions, states, h, outdated: h !== undefined && h !== RULES_VERSION };
}

// ---------- PGN-Export ----------

function escapePgnTag(s: string): string {
  return s.replace(/[\r\n]+/g, ' ').replace(/\\/g, '\\\\').replace(/"/g, '\\"').trim();
}

function formatLoadoutTag(lo: Loadout, lang: 'de' | 'en'): string {
  const s = sanitizeLoadout(lo);
  if (!s.evo && !s.hero && !s.champ) return lang === 'en' ? 'Classical' : 'Klassisch';
  const parts: string[] = [];
  if (s.evo) parts.push(`Evo: ${cardName('evo', s.evo, lang)}`);
  if (s.hero) parts.push(`${lang === 'en' ? 'Hero' : 'Held'}: ${cardName('hero', s.hero, lang)}`);
  if (s.champ) parts.push(`Champion: ${cardName('champ', s.champ, lang)}`);
  return parts.join(' | ');
}

function pgnResultToken(state: State): string {
  if (!state.result) return '*';
  if (state.result.winner === 'w') return '1-0';
  if (state.result.winner === 'b') return '0-1';
  return '1/2-1/2';
}

/** Start-FEN einer Chess960-Stellung, Rochaderechte als Linien der Türme (Shredder-FEN). */
export function fen960(n: number): string {
  const r = backRank960(n).join('');
  const files = [r.lastIndexOf('r'), r.indexOf('r')].map((f) => 'abcdefgh'[f]).join('');
  return `${r}/pppppppp/8/8/8/8/PPPPPPPP/${r.toUpperCase()} w ${files.toUpperCase()}${files} - 0 1`;
}

/** Erzeugt einen lesbaren PGN-Export mit Kopfzeilen, Loadouts, Ergebnis und nummerierten Zügen. */
export function formatS27Pgn(data: {
  w: Loadout;
  b: Loadout;
  names: Record<Color, string>;
  finalState: State;
  /** Alle Aktionen der Partie; daraus entsteht der Zugteil in Standard-SAN mit Erweiterung (docs/PGN.md). */
  actions: Action[];
  lang?: 'de' | 'en';
}): string {
  const lang = data.lang ?? 'de';
  const n960 = data.finalState.c960?.n;
  const result = pgnResultToken(data.finalState);
  const wName = escapePgnTag(cleanName(data.names.w, lang === 'en' ? 'White' : 'Weiß'));
  const bName = escapePgnTag(cleanName(data.names.b, lang === 'en' ? 'Black' : 'Schwarz'));
  const wLo = escapePgnTag(formatLoadoutTag(data.w, lang));
  const bLo = escapePgnTag(formatLoadoutTag(data.b, lang));

  const headers = [
    '[Event "Gambit Ascend"]',
    ...(n960 === undefined ? ['[Variant "Gambit Ascend"]'] : ['[Variant "Chess960"]', '[SetUp "1"]', `[FEN "${fen960(n960)}"]`]),
    `[White "${wName}"]`,
    `[Black "${bName}"]`,
    `[WhiteLoadout "${wLo}"]`,
    `[BlackLoadout "${bLo}"]`,
    `[Result "${result}"]`,
  ];

  const states = replayStates(data.w, data.b, data.actions, n960) ?? [newGame(data.w, data.b, n960)];
  const moves = pgnMovetext(states, data.actions.slice(0, states.length - 1));
  const movetext = moves ? `${moves} ${result}` : result;

  return `${headers.join('\n')}\n\n${movetext}`;
}
