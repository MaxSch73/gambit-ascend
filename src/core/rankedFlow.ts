// Ablauf gewerteter Partien auf dem Server: speichern, zustellen und abrechnen, mit der Datenbank hinter `RankedDb`.
// Adapter: Supabase (supabase/functions/ranked/db.ts) und Speicher (tests/rankedMemory.ts).
// Jeder Fehler eines Adapters wirft, „keine Daten“ heißt also wirklich keine. Die Uhrzeit (ms) kommt vom Aufrufer.

import { other, sanitizeLoadout, type Color } from './chess.ts';
import { rateGame, type Glicko } from './glicko.ts';
import { acceptRecords, judge, mergeRecords, parseRecord, parseSeatKeys, storedAction, verifyRecord, type RankedRecord, type StoredRecord } from './ranked.ts';

export interface MatchRow {
  id: string; white: string | null; black: string | null; status: string; tc: string; created_at: string;
  key_w: string | null; key_b: string | null; keys_w: unknown; keys_b: unknown; loadout_w: unknown; loadout_b: unknown;
  seen_w: string | null; seen_b: string | null; equivocated: Color | null;
  result?: 'w' | 'b' | 'd' | null; reason?: string | null;
}
/** Gespeicherter Eintrag mit erster Ankunftszeit beim Server; `got_at`: seit wann die Gegenseite ihn haben konnte. */
export interface RecordRow extends StoredRecord { kind: RankedRecord['kind']; ply: number; by: Color; sig: string; at: string; got_at: string | null }
export type ProfileRow = Glicko & { id: string };
/** Ergebnis mit den neuen Werten; `p_games_*` ist die Partienzahl, auf der gerechnet wurde. */
export interface ApplyResult {
  p_match: string; p_res: 'w' | 'b' | 'd';
  p_rating_w: number; p_rd_w: number; p_vol_w: number; p_games_w: number;
  p_rating_b: number; p_rd_b: number; p_vol_b: number; p_games_b: number;
}

export interface RankedDb {
  match(id: string): Promise<MatchRow | null>;
  /** Eine Seite laufender Partien nach (created_at, id), nach der Marke beginnend. Leer: keine mehr. */
  activeMatches(after: MatchCursor | null): Promise<MatchRow[]>;
  /** Alle Einträge der Partie. */
  records(match: string): Promise<RecordRow[]>;
  /** Schon Gespeichertes (Partie, Halbzug, Art, Seite) bleibt unverändert. */
  addRecords(match: string, records: RankedRecord[]): Promise<void>;
  /** `got_at` der Züge von `by` bei diesen Halbzügen setzen, wo noch keiner steht. */
  markReceived(match: string, by: Color, plies: number[], at: string): Promise<void>;
  /** Grund zum verbuchten Ergebnis festhalten; ein vorhandener bleibt. */
  setReason(match: string, result: 'w' | 'b' | 'd', reason: string): Promise<void>;
  profiles(ids: string[]): Promise<ProfileRow[]>;
  setSeen(match: string, side: Color, at: string): Promise<void>;
  setEquivocated(match: string, by: Color): Promise<void>;
  /** Nur eine laufende Partie ohne Wertung beenden. */
  abandon(match: string, at: string): Promise<void>;
  /** false: die Partienzahl hat sich seit dem Lesen geändert, neu lesen und rechnen. */
  applyResult(r: ApplyResult): Promise<boolean>;
}

/** Stelle im Durchlauf der laufenden Partien; offset ginge nicht, beendete fallen unterwegs heraus. */
export type MatchCursor = Pick<MatchRow, 'created_at' | 'id'>;
export type Settled = { status: string; ply?: number; result?: 'w' | 'b' | 'd'; reason?: string };
/** Antwort an einen Spieler: Stand des Servers und die Einträge der Gegenseite ab dem Halbzug, den er mitschickt. */
export type Reply = Settled & { ply: number; records: RankedRecord[] };

const ms = (t: string | null) => (t ? Date.parse(t) : null);
const loadouts = (m: MatchRow) => (m.loadout_w && m.loadout_b ? { w: sanitizeLoadout(m.loadout_w), b: sanitizeLoadout(m.loadout_b) } : null);
/** Stand einer nicht mehr laufenden Partie, ohne leere Felder. */
const finished = (m: MatchRow): Settled => ({ status: m.status, ...(m.result ? { result: m.result } : {}), ...(m.reason ? { reason: m.reason } : {}) });

/** Partie nachspielen und, falls entschieden, werten. Gibt den neuen Status zurück. */
export async function settle(db: RankedDb, m: MatchRow, now: number): Promise<Settled> {
  if (m.status !== 'active') return finished(m);
  const lo = loadouts(m);
  if (!lo) {
    // Ohne übereinstimmende Karten beider Seiten keine Wertung; hängende Partien räumt finalize_stale() ab.
    return { status: m.status };
  }
  const rows = await db.records(m.id);
  const acts = rows.flatMap((r) => {
    const action = storedAction(r);
    return action ? [{ ply: r.ply, by: r.by, action, at: Date.parse(r.at), gotAt: ms(r.got_at) }] : [];
  });
  const draws = rows.filter((r) => r.kind === 'draw').map((r) => ({ ply: r.ply, by: r.by }));
  const v = judge({
    lo, acts, draws, equivocated: m.equivocated, tc: m.tc,
    startedAt: Date.parse(m.created_at), now,
    seen: { w: ms(m.seen_w), b: ms(m.seen_b) },
  });
  if (v.result === null) return { status: 'active', ply: v.ply };
  if (v.result === 'abort') {
    await db.abandon(m.id, new Date(now).toISOString());
    return { status: 'abandoned' };
  }
  // Neue Werte hier rechnen (gleiches Modul wie im Browser); die Datenbank verbucht nur und wendet Anti-Farming an.
  // Optimistisch: apply_result prüft unter Sperre, dass sich die Partienzahl seit dem Lesen nicht geändert hat (40001),
  // dann neu lesen und rechnen. ponytail: 4 Versuche, danach Fehler; der nächste Sweep versucht die Partie erneut.
  for (let attempt = 0; ; attempt++) {
    const ps = await db.profiles([m.white, m.black].filter((x): x is string => !!x));
    const prof = (id: string | null): Glicko | null => {
      const p = ps.find((x) => x.id === id);
      return p ? { rating: p.rating, rd: p.rd, vol: p.vol, games: p.games } : null;
    };
    const pw = prof(m.white), pb = prof(m.black);
    if (!pw || !pb) {
      // Ein Konto wurde gelöscht: wie bisher keine Wertung, die Datenbank schließt die Partie ab.
      await db.abandon(m.id, new Date(now).toISOString());
      return { status: 'abandoned' };
    }
    const n = rateGame(pw, pb, v.result);
    const applied = await db.applyResult({
      p_match: m.id, p_res: v.result,
      p_rating_w: Math.round(n.w.rating), p_rd_w: n.w.rd, p_vol_w: n.w.vol, p_games_w: pw.games,
      p_rating_b: Math.round(n.b.rating), p_rd_b: n.b.rd, p_vol_b: n.b.vol, p_games_b: pb.games,
    });
    if (applied) break;
    if (attempt >= 3) throw new Error(`Wertung nicht verbucht, Profile ändern sich laufend: ${m.id}`);
  }
  await db.setReason(m.id, v.result, v.reason);
  // Neu lesen: Hat eine gleichzeitige Anfrage anders entschieden, gilt das Verbuchte.
  const done = await db.match(m.id);
  return done ? finished(done) : { status: 'done' };
}

/** Signaturen prüfen, speichern, was zum Stand passt (acceptRecords), Doppel-Signaturen erkennen (mergeRecords, beide in
 *  core/ranked.ts). Gibt die Einträge mit gültiger Signatur zurück. */
export async function store(db: RankedDb, m: MatchRow, raw: unknown[]): Promise<RankedRecord[]> {
  const keys = { w: parseSeatKeys(m.key_w, m.keys_w), b: parseSeatKeys(m.key_b, m.keys_b) };
  const valid: RankedRecord[] = [];
  for (const x of raw.slice(0, 60)) {
    const r = parseRecord(x);
    if (r && (await verifyRecord(keys, m.id, r))) valid.push(r); // Schlüssel je Halbzug, siehe keyForPly
  }
  const known = await db.records(m.id);
  const { fresh, equivocated } = mergeRecords(known, valid, m.equivocated);
  await markEquivocated(db, m, equivocated);
  const { records } = acceptRecords(known, fresh, loadouts(m));
  if (!records.length) return valid;
  await db.addRecords(m.id, records);
  // Gleichzeitige Einreichung desselben Halbzugs: Hat eine andere Anfrage vorher einen anderen Zug gespeichert,
  // ist das ebenfalls eine Doppel-Signatur.
  const after = (await db.records(m.id)).filter((r) => r.kind === 'act');
  await markEquivocated(db, m, mergeRecords(after, records, m.equivocated).equivocated);
  return valid;
}

async function markEquivocated(db: RankedDb, m: MatchRow, by: Color | null) {
  if (!by || m.equivocated) return;
  await db.setEquivocated(m.id, by);
  m.equivocated = by;
}

/** Aufruf eines Spielers: Lebenszeichen, Züge speichern, Fehlendes zustellen, abrechnen. `have`: so weit ist sein Brett.
 *  null: keine Partie dieses Kontos. */
export async function submit(db: RankedDb, uid: string, match: string, records: unknown, now: number, have = 0): Promise<Reply | null> {
  const m = await db.match(match);
  if (!m || (m.white !== uid && m.black !== uid)) return null;
  const side: Color = m.white === uid ? 'w' : 'b';
  const at = new Date(now).toISOString();
  const active = m.status === 'active';
  let sent: RankedRecord[] = [];
  if (active) {
    await db.setSeen(m.id, side, at);
    m[`seen_${side}`] = at;
    if (Array.isArray(records)) sent = await store(db, m, records);
  }
  const rows = await db.records(m.id);
  const missing = rows.filter((r) => r.by !== side && r.ply >= have).sort((x, y) => x.ply - y.ply);
  if (active) {
    // Empfangen ist, was der Aufrufer selbst vorlegt oder mit dieser Antwort bekommt
    const got = new Set([...sent.filter((r) => r.by !== side && r.kind === 'act'), ...missing.filter((r) => r.kind === 'act')].map((r) => r.ply));
    const plies = rows.filter((r) => r.by !== side && r.kind === 'act' && !r.got_at && got.has(r.ply)).map((r) => r.ply);
    if (plies.length) await db.markReceived(m.id, other(side), plies, at);
  }
  return {
    ...(await settle(db, m, now)),
    ply: acceptRecords(rows, [], loadouts(m)).ply,
    records: missing.flatMap((r) => {
      const rec = parseRecord(r);
      return rec ? [rec] : [];
    }),
  };
}

/** Partien je Aufruf des Sweeps: Laufzeit und Rechenzeit einer Edge Function sind begrenzt. */
export const SWEEP_LIMIT = 500;
export interface SweepResult {
  settled: number;
  failed: { id: string; error: unknown }[];
  /** Nicht fertig geworden: hier macht der nächste Aufruf weiter. */
  next: MatchCursor | null;
}

/** Laufende Partien auf Zeit und Abwesenheit prüfen, älteste zuerst. */
export async function sweep(db: RankedDb, now: number, after: MatchCursor | null = null): Promise<SweepResult> {
  const run: SweepResult = { settled: 0, failed: [], next: null };
  for (let seen = 0; ; ) {
    const page = await db.activeMatches(after);
    if (!page.length) return run;
    for (const m of page) {
      try {
        if ((await settle(db, m, now)).status !== 'active') run.settled++;
      } catch (error) {
        run.failed.push({ id: m.id, error });
      }
    }
    const last = page[page.length - 1];
    after = { created_at: last.created_at, id: last.id };
    seen += page.length;
    if (seen >= SWEEP_LIMIT) return { ...run, next: after };
  }
}
