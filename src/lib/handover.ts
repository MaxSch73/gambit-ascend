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
  const { id, key, start, actions, end, format, tc, clock, offer, accepted } = rec;
  const body = { id, key, start, actions, ...(end ? { end } : {}), ...(format ? { format } : {}), ...(tc ? { tc } : {}), ...(clock ? { clock } : {}), ...(offer !== undefined ? { offer } : {}), ...(accepted !== undefined ? { accepted } : {}), at: now };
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
  // `at` und `lastTick` stammen von der Uhr des alten Geräts: nur ihr Abstand gilt auch hier (die Uhren können verschieden gehen)
  if (rec.clock) rec.clock.lastTick = now - Math.max(0, at - rec.clock.lastTick);
  return { ok: true, room, host: seat === 'h', rec };
}

/** Beim Öffnen eines Links: Geht der Stand dieses Geräts vor? Wenn er länger ist, oder gleich lang und der Link weder
 *  ein Remis-Angebot noch eine Zusage mitbringt (die können nach diesem Stand entstanden sein). */
export function ownStandsFirst(own: MatchRecord | null, link: MatchRecord): boolean {
  if (own?.id !== link.id || own.actions.length < link.actions.length) return false;
  return own.actions.length > link.actions.length || (link.offer === undefined && link.accepted === undefined);
}

const takeoverChal = (nonce: string, at: number) => `takeover:${nonce}:${at}`;

/** Erlaubte Abweichung zwischen Zeitstempel einer Übernahme-Nachricht und der Uhr des Empfängers. */
export const TAKEOVER_SKEW_MS = 5 * 60_000;

/**
 * Replay-Schutz für `takeover`/`rtake`: eine Nachricht gilt nur einmal und nur nahe an der Uhr des Empfängers.
 * Ein Zuschauer, der sie mithört, kann sie so nicht später wiederholen, um den Sitz abzulösen.
 * ponytail: Merker sind auf `max` begrenzt, danach schützt allein das Zeitfenster; dass der Gegner in Partien ohne Konto
 * ein `takeover` für unseren Sitz fälschen kann (er kennt den Partieschlüssel), ist hinnehmbar, er kann die Verbindung ohnehin beenden.
 */
export function makeReplayGuard(max = 200) {
  const seen = new Set<string>();
  return (nonce: string, at: unknown, now: number): boolean => {
    if (typeof at !== 'number' || !Number.isFinite(at) || Math.abs(now - at) > TAKEOVER_SKEW_MS || seen.has(nonce)) return false;
    seen.add(nonce);
    if (seen.size > max) seen.delete(seen.values().next().value as string);
    return true;
  };
}

/** Nachricht `takeover`: das neue Gerät beweist den Sitz mit dem Schlüssel (ohne ihn zu verraten) und löst das alte ab. */
export function makeTakeover(key: string, match: string, seat: Seat, now = Date.now()) {
  const nonce = makeNonce();
  return { match, seat, nonce, at: now, proof: seatProof(key, takeoverChal(nonce, now), seat) };
}

/** Sitz des Absenders, wenn Partie und Beweis stimmen, sonst null (Frische prüft der Aufrufer mit `makeReplayGuard`). */
export function checkTakeover(key: string, match: string, d: unknown): Seat | null {
  const x = d as { match?: unknown; seat?: unknown; nonce?: unknown; at?: unknown; proof?: unknown } | null;
  if (!x || typeof x !== 'object' || x.match !== match || (x.seat !== 'h' && x.seat !== 'g') || !isToken(x.nonce, 32) || typeof x.at !== 'number') return null;
  return checkSeatProof(key, takeoverChal(x.nonce, x.at), x.seat, x.proof) ? x.seat : null;
}
