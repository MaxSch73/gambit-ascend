// Reine Protokoll-Helfer für Online-Partien: Commit-Reveal, Aktionsprüfung, Sitz-Nachweis, Nachholen, gespeicherte Partien.
// Kein DOM, kein Netz-Transport, deterministisch testbar.
import {
  other,
  parseAction,
  play,
  replayStates,
  sanitizeLoadout,
  RESULT_REASONS,
  pos960,
  type Action,
  type Color,
  type GameResult,
  type Loadout,
  type ResultReason,
  type State,
} from '../core/chess.ts';
import { isTimeControlId, type TimeControlId } from './clock.ts';
import { combineMirrorSeed, isGameFormat, rollMirrorLoadout, seed960, type GameFormat } from './modes.ts';

export interface PlayerSide {
  name: string;
  loadout: Loadout;
}

export interface MatchStart {
  w: PlayerSide;
  b: PlayerSide;
  hostColor: Color;
  /** Chess960-Startstellung (fehlt = normale Aufstellung). */
  p960?: number;
}

export interface SyncResult extends MatchStart {
  state: State;
  actions: Action[];
}

export type RemoteActResult =
  | { ok: true; next: State; action: Action }
  | { ok: false; reason: string };

const MAX_SYNC_ACTIONS = 2000;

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

/** Vergleicht zwei Hex-Strings ohne frühen Abbruch. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Prüft, ob ein aufgedecktes Loadout + Nonce zum zuvor empfangenen Commitment passt. */
export async function verifyCommit(loadout: Loadout, nonce: string, expectedHash: string): Promise<boolean> {
  if (typeof nonce !== 'string' || nonce.length === 0 || typeof expectedHash !== 'string') return false;
  return safeEqual(await commitLoadout(loadout, nonce), expectedHash);
}

/** Kleingeschriebener Hex-String genau dieser Länge (Nonces: 32, Hashes: 64). */
export function isToken(x: unknown, len: number): x is string {
  return typeof x === 'string' && x.length === len && /^[0-9a-f]+$/.test(x);
}

/**
 * Version des Nachrichtenformats. Zusammen mit dem Hash der Spiellogik ergibt sie das
 * Kompatibilitätskennzeichen in `hello`: nur gleiche Kennzeichen spielen miteinander.
 */
export const PROTOCOL_VERSION = 8;
export const compatTag = (rulesHash: string): string => `p${PROTOCOL_VERSION}:${rulesHash}`;

/** Sitz in einer Partie: Gastgeber oder Gast. */
export type Seat = 'h' | 'g';

/**
 * Geheimer Partieschlüssel. Beide Nonces kennen nur die zwei Spieler (sie gehen beim Start
 * direkt an den Gegner), also kann ein Dritter mit dem Raum-Link den Schlüssel nicht bilden.
 */
export function deriveMatchKey(matchId: string, hostNonce: string, guestNonce: string): string {
  return sha256Sync(`s27-match|${matchId}|${hostNonce}|${guestNonce}`);
}

/** Eine Seite beim Aufdecken: Name, gewählte Karten, aufgedeckte Nonce. */
export interface RevealedSide { name: string; loadout: Loadout; nonce: string }

/**
 * Partiebeginn und Partieschlüssel aus beiden aufgedeckten Seiten. Gastgeber und Gast rufen das mit denselben Werten auf;
 * die Nonce-Reihenfolge (Gastgeber zuerst) steht nur hier, sonst rechnen beide Seiten verschiedene Partien.
 * Spiegelpartie: Karten aus beiden Nonces gewürfelt, die gewählten zählen nicht.
 */
export function matchStart(o: { matchId: string; hostColor: Color; host: RevealedSide; guest: RevealedSide; mirror: boolean; c960: boolean }): { start: MatchStart; key: string } {
  const { host, guest } = o;
  const rolled = o.mirror ? rollMirrorLoadout(combineMirrorSeed(host.nonce, guest.nonce)) : null;
  const h: PlayerSide = { name: host.name, loadout: rolled ?? host.loadout };
  const g: PlayerSide = { name: guest.name, loadout: rolled ?? guest.loadout };
  const start: MatchStart = o.hostColor === 'w' ? { w: h, b: g, hostColor: 'w' } : { w: g, b: h, hostColor: 'b' };
  if (o.c960) start.p960 = seed960(host.nonce, guest.nonce);
  return { start, key: deriveMatchKey(o.matchId, host.nonce, guest.nonce) };
}

/** Antwort auf die Herausforderung des Gegners: beweist den Sitz, ohne den Schlüssel zu verraten. */
export function seatProof(key: string, challenge: string, seat: Seat): string {
  return sha256Sync(`s27-seat|${key}|${challenge}|${seat}`);
}

export function checkSeatProof(key: string, challenge: string, seat: Seat, proof: unknown): boolean {
  return typeof proof === 'string' && challenge.length > 0 && safeEqual(seatProof(key, challenge, seat), proof);
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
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
  const action = parseAction(rawAct);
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
  const p960 = pos960(rawStart.p960);
  const actions: Action[] = [];
  for (const raw of rawActions) {
    const action = parseAction(raw);
    if (!action) return null;
    actions.push(action);
  }
  const states = replayStates(w.loadout, b.loadout, actions, p960);
  if (!states) return null;

  return { w, b, hostColor: rawStart.hostColor, ...(p960 !== undefined ? { p960 } : {}), state: states[states.length - 1], actions };
}

/**
 * Nachholen nach Wiederverbindung: wendet nur Aktionen des Gegners an, jede einzeln über
 * `validateRemoteAct`. Bei der ersten unzulässigen Aktion ist Schluss; der Rest wird verworfen.
 */
export function applyCatchup(state: State, myColor: Color, rawActions: unknown): { state: State; actions: Action[] } {
  let cur = state;
  const actions: Action[] = [];
  if (!Array.isArray(rawActions) || rawActions.length > MAX_SYNC_ACTIONS) return { state, actions };
  for (const raw of rawActions) {
    const res = validateRemoteAct(cur, myColor, raw, cur.ply);
    if (!res.ok) break;
    cur = res.next;
    actions.push(res.action);
  }
  return { state: cur, actions };
}

/** Lokal gespeicherte Online-Partie, damit ein Neuladen sie nicht beendet. */
export interface MatchRecord {
  id: string;
  key: string;
  start: MatchStart;
  actions: Action[];
  /** Zuletzt gespeichert, bei getrennter Verbindung: seit wann getrennt. */
  at: number;
  /** Wann der Tab mit dieser Partie zuletzt lief. */
  seenAt?: number;
  /** Aus eigener langer Abwesenheit zurück, Gegner seither nicht angetroffen (match.ts). */
  returnedAt?: number;
  /** Ende ohne Zug (Zeit, Remis-Einigung, Abbruch): steht nicht in `actions`, darum extra. */
  end?: State['result'];
  /** Vom Server ohne Wertung beendet; `end` ist dann nur die Sperre. */
  unrated?: boolean;
  format?: GameFormat;
  tc?: TimeControlId;
  /** Eigenes offenes Remis-Angebot: Zugzahl, bei der es gemacht wurde; nach einem Zug verfällt es. */
  offer?: number;
  /** Zugesagtes, noch nicht bestätigtes Remis: Zugzahl der Zusage. */
  accepted?: number;
  /** Uhrenstand beim letzten Speichern; `lastTick` ist absolut, die Zeit während des Neuladens zählt also mit. */
  clock?: SavedClock;
}

export interface SavedClock {
  ms: Record<Color, number>;
  active: Color;
  lastTick: number;
  running: boolean;
  /** Abweichung der Restzeit von der eigenen Zählung (`ClockState.lead`). */
  lead?: Record<Color, number>;
}

function parseSavedClock(x: unknown): SavedClock | undefined {
  if (!isRecord(x) || !isRecord(x.ms)) return undefined;
  const okMs = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  if (!okMs(x.ms.w) || !okMs(x.ms.b) || (x.active !== 'w' && x.active !== 'b')) return undefined;
  if (typeof x.lastTick !== 'number' || !Number.isFinite(x.lastTick) || typeof x.running !== 'boolean') return undefined;
  const l = x.lead;
  const lead = isRecord(l) && Number.isFinite(l.w) && Number.isFinite(l.b) ? { w: l.w as number, b: l.b as number } : undefined;
  return { ms: { w: x.ms.w as number, b: x.ms.b as number }, active: x.active, lastTick: x.lastTick, running: x.running, ...(lead ? { lead } : {}) };
}

// Gespeicherte Partien vor Protokoll 4 tragen deutsche Texte statt Codes.
const LEGACY_REASON: Record<string, ResultReason> = {
  Schachmatt: 'mate', Patt: 'stalemate', 'Ungenügendes Material': 'material',
  'Dreifache Stellungswiederholung': 'repetition', '50-Züge-Regel': 'fifty',
  'Weiß gibt auf': 'resign', 'Schwarz gibt auf': 'resign',
  'Zeit abgelaufen': 'timeout', 'Zeit abgelaufen (ungenügendes Material)': 'timeout-material',
  'Remis nach Vereinbarung': 'agreement', 'Gegner getrennt': 'disconnect', 'Verbindung getrennt': 'disconnect',
};

/** Ergebniscode aus fremden Daten, auch aus alten deutschen Texten; sonst null. */
export function parseResultReason(x: unknown): ResultReason | null {
  if (typeof x !== 'string') return null;
  if ((RESULT_REASONS as readonly string[]).includes(x)) return x as ResultReason;
  return Object.hasOwn(LEGACY_REASON, x) ? LEGACY_REASON[x] : null;
}

/** Ergebnis aus fremden Daten (Netz, Speicher); sonst null. */
export function parseResult(x: unknown): GameResult | null {
  if (!isRecord(x) || (x.winner !== 'w' && x.winner !== 'b' && x.winner !== null)) return null;
  const reason = parseResultReason(x.reason);
  return reason ? { winner: x.winner, reason } : null;
}

/** Verbuchtes Ergebnis des Servers als Spielergebnis; für Gründe ohne eigenen Code siehe `serverOnlyReason`. */
export function serverResult(result: 'w' | 'b' | 'd', reason?: string): GameResult {
  const code = reason === 'absent' ? 'disconnect' : parseResultReason(reason) ?? (result === 'd' ? 'agreement' : 'disconnect');
  return { winner: result === 'd' ? null : result, reason: code };
}
/** Grund, den kein Ergebniscode beschreibt: Die Anzeige nennt dann nur, dass der Server entschieden hat. */
export const serverOnlyReason = (reason: string | undefined): boolean =>
  reason !== undefined && reason !== 'absent' && parseResultReason(reason) === null;

// Ergebnisse ohne Zug stehen nicht in der Zugliste. Alle anderen entstehen durch eine Aktion und gehen diesen vor.
const RANK_WITHOUT_MOVE: Partial<Record<ResultReason, number>> = { disconnect: 0, timeout: 1, 'timeout-material': 1, agreement: 2 };

export const endedByMove = (r: GameResult): boolean => RANK_WITHOUT_MOVE[r.reason] === undefined;

/** Stellung ohne ein Ende, das nicht durch einen Zug kam: So lassen sich die Züge des Gegners noch prüfen. */
export const withoutUnmoved = (s: State): State => (s.result && !endedByMove(s.result) ? { ...s, result: null } : s);

/**
 * Eigenes Ergebnis und das des Gegners zusammenführen, auf beiden Seiten mit demselben Ausgang: Ergebnis durch einen Zug
 * vor Remis-Einigung vor Zeitablauf vor Abbruch, bei gleichrangigem Widerspruch Remis. Ein Ergebnis durch einen Zug kommt
 * nur über die Zugliste, nie aus der Behauptung des Gegners; ein anderes höherrangiges nur, wenn es zur eigenen
 * Beobachtung passt (`fits`). `goneAs`: Wir (diese Farbe) waren selbst lange weg; gibt er dann den Abbruch gegen sich
 * zu, während wir noch kein Ergebnis haben, waren beide weg, also Remis.
 */
export function mergeResults(mine: GameResult | null, theirs: GameResult, fits: boolean, goneAs?: Color): GameResult | null {
  const rank = RANK_WITHOUT_MOVE[theirs.reason];
  if (rank === undefined) return mine;
  if (!mine && theirs.reason === 'disconnect' && theirs.winner === goneAs) return { winner: null, reason: 'disconnect' };
  if (!mine) return fits ? theirs : null;
  const own = RANK_WITHOUT_MOVE[mine.reason];
  if (own === undefined || rank < own) return mine;
  if (rank > own) return fits ? theirs : mine;
  if (mine.winner === theirs.winner && mine.reason === theirs.reason) return mine;
  return { winner: null, reason: mine.reason === theirs.reason ? mine.reason : 'timeout' };
}

/** Liest eine gespeicherte Partie und spielt sie zur Prüfung komplett über `play()` nach. */
export function parseMatchRecord(raw: unknown): (MatchRecord & { state: State }) | null {
  if (!isRecord(raw) || !isToken(raw.id, 32) || !isToken(raw.key, 64)) return null;
  const at = typeof raw.at === 'number' && Number.isFinite(raw.at) ? raw.at : 0;
  const synced = replaySync(raw.start, raw.actions);
  if (!synced) return null;
  const start: MatchStart = { w: synced.w, b: synced.b, hostColor: synced.hostColor, ...(synced.p960 !== undefined ? { p960: synced.p960 } : {}) };
  let state = synced.state;
  const end = raw.end;
  const result = parseResult(end);
  if (!state.result && result) state = { ...state, result };
  const format: GameFormat | undefined = isGameFormat(raw.format) ? raw.format : undefined;
  const tc = isTimeControlId(raw.tc) ? raw.tc : undefined;
  const clock = tc && tc !== 'none' ? parseSavedClock(raw.clock) : undefined;
  const time = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
  const seenAt = time(raw.seenAt), returnedAt = time(raw.returnedAt);
  return {
    id: raw.id, key: raw.key, start, actions: synced.actions, at, state,
    ...(seenAt !== undefined ? { seenAt } : {}),
    ...(!state.result && returnedAt !== undefined ? { returnedAt } : {}),
    ...(state.result ? { end: state.result } : {}),
    ...(state.result && raw.unrated === true ? { unrated: true } : {}),
    ...(format ? { format } : {}),
    ...(tc ? { tc } : {}),
    ...(clock ? { clock } : {}),
    ...(!state.result && raw.offer === synced.actions.length ? { offer: synced.actions.length } : {}),
    // Nach Zeitablauf oder Abbruch zählt die Zusage weiter: das bestätigte Remis geht vor (match.ts, finish)
    ...((!state.result || state.result.reason === 'disconnect' || state.result.reason.startsWith('timeout')) && raw.accepted === synced.actions.length ? { accepted: synced.actions.length } : {}),
  };
}
