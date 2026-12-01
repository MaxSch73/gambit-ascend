// Reine Protokoll-Helfer für Online-Partien: Commit-Reveal, Aktionsprüfung, Sync-Replay.
// Kein DOM, kein Netz-Transport, deterministisch testbar.
import {
  newGame,
  other,
  play,
  sanitizeLoadout,
  type Action,
  type Color,
  type Kind,
  type Loadout,
  type State,
} from '../core/chess.ts';

export interface PlayerSide {
  name: string;
  loadout: Loadout;
}

export interface MatchStart {
  w: PlayerSide;
  b: PlayerSide;
  hostColor: Color;
}

export interface SyncResult extends MatchStart {
  state: State;
  actions: Action[];
}

export type RemoteActResult =
  | { ok: true; next: State; action: Action }
  | { ok: false; reason: string };

const MAX_SYNC_ACTIONS = 2000;
const PROMO_KINDS = new Set<Kind>(['q', 'r', 'b', 'n']);

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

/** Reine JS-SHA-256-Implementierung (FIPS 180-4) als Fallback ohne Secure Context. */
export function sha256Sync(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const len = bytes.length;
  const total = ((len + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(total);
  buf.set(bytes);
  buf[len] = 0x80;
  const view = new DataView(buf.buffer);
  const bitLen = len * 8;
  view.setUint32(total - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(total - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, '0')).join('');
}

async function sha256Hex(text: string): Promise<string> {
  const subtle = typeof crypto !== 'undefined' ? crypto.subtle : undefined;
  if (subtle && typeof subtle.digest === 'function') {
    try {
      const digest = await subtle.digest('SHA-256', new TextEncoder().encode(text));
      const bytes = new Uint8Array(digest);
      let hex = '';
      for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
      return hex;
    } catch {
      // Fallback für nicht-HTTPS-Kontexte oder eingeschränkte Umgebungen
    }
  }
  return sha256Sync(text);
}

/** Bereinigt Spielernamen vom Netz. */
export function cleanName(x: unknown, fallback = 'Gegner'): string {
  const s = typeof x === 'string' ? x.trim().slice(0, 20) : '';
  return s || fallback;
}

/** 16 zufällige Bytes als 32-stelliger Hex-String für Commit-Reveal. */
export function makeNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let hex = '';
  for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
  return hex;
}

/** Kanonisches SHA-256-Commitment über Loadout + Nonce. */
export async function commitLoadout(loadout: Loadout, nonce: string): Promise<string> {
  const { evo, hero, champ } = sanitizeLoadout(loadout);
  return sha256Hex(JSON.stringify({ evo, hero, champ, nonce }));
}

/** Prüft, ob ein aufgedecktes Loadout + Nonce zum zuvor empfangenen Commitment passt. */
export async function verifyCommit(loadout: Loadout, nonce: string, expectedHash: string): Promise<boolean> {
  if (typeof nonce !== 'string' || nonce.length === 0 || typeof expectedHash !== 'string') return false;
  const actual = await commitLoadout(loadout, nonce);
  if (actual.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  return diff === 0;
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

function parseSq(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 64 ? v : undefined;
}

function normalizeAction(raw: unknown): Action | null {
  if (!isRecord(raw)) return null;
  if (raw.t === 'resign') {
    return raw.c === 'w' || raw.c === 'b' ? { t: 'resign', c: raw.c } : null;
  }
  if (raw.t === 'move') {
    const from = parseSq(raw.from);
    const to = parseSq(raw.to);
    if (from === undefined || to === undefined) return null;
    if (raw.promo !== undefined) {
      if (typeof raw.promo !== 'string' || !PROMO_KINDS.has(raw.promo as Kind)) return null;
      return { t: 'move', from, to, promo: raw.promo as Kind };
    }
    return { t: 'move', from, to };
  }
  if (raw.t === 'hero') {
    const from = parseSq(raw.from);
    if (from === undefined) return null;
    if (raw.target !== undefined) {
      const target = parseSq(raw.target);
      if (target === undefined) return null;
      return { t: 'hero', from, target };
    }
    return { t: 'hero', from };
  }
  if (raw.t === 'champ') {
    const from = parseSq(raw.from);
    const to = parseSq(raw.to);
    if (from === undefined || to === undefined) return null;
    return { t: 'champ', from, to };
  }
  return null;
}

/**
 * Prüft eine vom Gegner empfangene Aktion streng gegen Farbe, Zugrecht, Ply und Spielregeln.
 * Verhindert fremdes Aufgeben sowie Züge außerhalb des gegnerischen Zugrechts.
 */
export function validateRemoteAct(
  state: State,
  myColor: Color,
  rawAct: unknown,
  remotePly: unknown,
): RemoteActResult {
  const action = normalizeAction(rawAct);
  if (!action) return { ok: false, reason: 'invalid-action' };
  if (state.result) return { ok: false, reason: 'game-over' };

  const opponent = other(myColor);
  if (action.t === 'resign') {
    if (action.c !== opponent) return { ok: false, reason: 'unauthorized-resign' };
    const next = play(state, action);
    return next ? { ok: true, next, action } : { ok: false, reason: 'illegal-action' };
  }

  if (state.turn !== opponent) return { ok: false, reason: 'not-opponent-turn' };
  if (typeof remotePly !== 'number' || !Number.isInteger(remotePly) || remotePly !== state.ply) {
    return { ok: false, reason: 'ply-mismatch' };
  }

  const next = play(state, action);
  if (!next) return { ok: false, reason: 'illegal-action' };
  return { ok: true, next, action };
}

/** Validiert eine Sync-Nachricht vollständig und spielt alle Aktionen streng über `play()` nach. */
export function replaySync(rawStart: unknown, rawActions: unknown): SyncResult | null {
  if (!isRecord(rawStart) || !Array.isArray(rawActions) || rawActions.length > MAX_SYNC_ACTIONS) return null;
  if (rawStart.hostColor !== 'w' && rawStart.hostColor !== 'b') return null;
  if (!isRecord(rawStart.w) || !isRecord(rawStart.b)) return null;
  if (!isRecord(rawStart.w.loadout) || !isRecord(rawStart.b.loadout)) return null;

  const w: PlayerSide = { name: cleanName(rawStart.w.name), loadout: sanitizeLoadout(rawStart.w.loadout) };
  const b: PlayerSide = { name: cleanName(rawStart.b.name), loadout: sanitizeLoadout(rawStart.b.loadout) };
  let state = newGame(w.loadout, b.loadout);
  const actions: Action[] = [];

  for (const raw of rawActions) {
    const action = normalizeAction(raw);
    if (!action) return null;
    const next = play(state, action);
    if (!next) return null;
    state = next;
    actions.push(action);
  }

  return { w, b, hostColor: rawStart.hostColor, state, actions };
}
