// Übergabe-Link (#handover=...): setzt eine Online-Partie ohne Konto auf einem anderen Gerät fort (Glossar: Übergabe-Link).
// Rein und ohne DOM. Der Link trägt Raum, Sitz, Sitz-Schlüssel und Spielstand; jeder Zug darin läuft beim Öffnen über `play()`.
import { base64UrlDecode, base64UrlEncode } from './replay.ts';
import { checkSeatProof, isToken, makeNonce, parseMatchRecord, PROTOCOL_VERSION, seatProof, sha256Sync, type MatchRecord, type Seat } from './protocol.ts';
import type { State } from '../core/chess.ts';

export const HANDOVER_HASH_PREFIX = '#handover=';
/** Ein Übergabe-Link gilt einen Tag: der Schlüssel darin ist ein Sitz auf Zeit. */
export const HANDOVER_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_TOKEN_LEN = 65_536;

export type HandoverError = 'invalid' | 'version' | 'stale' | 'ended';
export type HandoverResult =
  | { ok: true; room: string; host: boolean; rec: MatchRecord & { state: State } }
  | { ok: false; error: HandoverError };

const checksum = (parts: unknown[]) => sha256Sync('s27-handover|' + JSON.stringify(parts)).slice(0, 16);

/** Kodiert die gespeicherte Partie als Base64url-Token für `#handover=<token>`. */
export function encodeHandover(rec: MatchRecord, room: string, host: boolean, now: number): string {
  const { id, key, start, actions, end, format, tc, clock } = rec;
  const body = { id, key, start, actions, ...(end ? { end } : {}), ...(format ? { format } : {}), ...(tc ? { tc } : {}), ...(clock ? { clock } : {}), at: now };
  const parts = [PROTOCOL_VERSION, room, host ? 'h' : 'g', now, body];
  return base64UrlEncode(new TextEncoder().encode(JSON.stringify({ p: parts, c: checksum(parts) })));
}

/** Liest Token, Hash oder URL; prüft Version, Prüfsumme, Alter und spielt den Stand komplett über `play()` nach. */
export function decodeHandover(hashOrToken: string, now: number): HandoverResult {
  const bad = (error: HandoverError): HandoverResult => ({ ok: false, error });
  const s = typeof hashOrToken === 'string' ? hashOrToken.trim() : '';
  const i = s.indexOf(HANDOVER_HASH_PREFIX);
  const token = (i >= 0 ? s.slice(i + HANDOVER_HASH_PREFIX.length).split(/[&#\s]/)[0] : s);
  if (!/^[A-Za-z0-9_-]+$/.test(token) || token.length > MAX_TOKEN_LEN) return bad('invalid');
  const bytes = base64UrlDecode(token);
  let parsed: any;
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes ?? new Uint8Array()));
  } catch {
    return bad('invalid');
  }
  const p = parsed?.p;
  if (!Array.isArray(p) || p.length !== 5 || typeof parsed.c !== 'string') return bad('invalid');
  if (p[0] !== PROTOCOL_VERSION) return typeof p[0] === 'number' ? bad('version') : bad('invalid');
  if (parsed.c !== checksum(p)) return bad('invalid');
  const [, room, seat, at, body] = p;
  if (typeof room !== 'string' || !/^[a-z0-9]{4,12}$/.test(room) || (seat !== 'h' && seat !== 'g')) return bad('invalid');
  if (typeof at !== 'number' || !Number.isFinite(at)) return bad('invalid');
  const rec = parseMatchRecord(body);
  if (!rec) return bad('invalid');
  if (now - at > HANDOVER_TTL_MS || at - now > HANDOVER_TTL_MS) return bad('stale');
  if (rec.state.result) return bad('ended');
  return { ok: true, room, host: seat === 'h', rec };
}

const takeoverChal = (nonce: string) => 'takeover:' + nonce;

/** Nachricht `takeover`: das neue Gerät beweist den Sitz mit dem Schlüssel (ohne ihn zu verraten) und löst das alte ab. */
export function makeTakeover(key: string, match: string, seat: Seat) {
  const nonce = makeNonce();
  return { match, seat, nonce, proof: seatProof(key, takeoverChal(nonce), seat) };
}

/** Sitz des Absenders, wenn Partie und Beweis stimmen, sonst null. */
export function checkTakeover(key: string, match: string, d: unknown): Seat | null {
  const x = d as { match?: unknown; seat?: unknown; nonce?: unknown; proof?: unknown } | null;
  if (!x || typeof x !== 'object' || x.match !== match || (x.seat !== 'h' && x.seat !== 'g') || !isToken(x.nonce, 32)) return null;
  return checkSeatProof(key, takeoverChal(x.nonce), x.seat, x.proof) ? x.seat : null;
}
