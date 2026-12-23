// Ablauf gewerteter Partien auf dem Server: speichern, zustellen und abrechnen, mit der Datenbank hinter `RankedDb`.
// Adapter: Supabase (supabase/functions/ranked/db.ts) und Speicher (tests/rankedMemory.ts).
// Jeder Fehler eines Adapters wirft, „keine Daten“ heißt also wirklich keine. Die Uhrzeit (ms) kommt vom Aufrufer.

import { other, sanitizeLoadout, type Color, type Loadout } from './chess.ts';
import { rateGame, type Glicko } from './glicko.ts';
import { ABSENT_MS, NO_CLOCK_MOVE_MS, SETUP_MS, acceptRecords, bodyKey, clashes, historyOf, judge, mergeRecords, parseRecord, parseSeatKeys, replayDraft, signerKey, storedAction, type RankedRecord, type ServerReason, type StoredRecord, type Verdict } from './ranked.ts';
import { commitLoadout, isToken } from '../lib/protocol.ts';
import { combineMirrorSeed, draftLoadouts, draftProgress, isDraftComplete, rollMirrorLoadout } from '../lib/modes.ts';

export interface MatchRow {
  id: string; white: string | null; black: string | null; status: string; tc: string; created_at: string;
  key_w: string | null; key_b: string | null; keys_w: unknown; keys_b: unknown; loadout_w: unknown; loadout_b: unknown;
  seen_w: string | null; seen_b: string | null; equivocated: Color | null;
  format: string;
  /** Vorab hinterlegte Prüfsummen und die Meldungen dazu ({evo, hero, champ, nonce}) samt Zeitpunkt. */
  commit_w?: string | null; commit_b?: string | null; setup_w?: unknown; setup_b?: unknown;
  setup_at_w?: string | null; setup_at_b?: string | null;
  result?: 'w' | 'b' | 'd' | null; reason?: ServerReason | null;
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
  /** Unter Sperre hinzufügen, solange die Partie noch genau `known` Einträge hat; false: es sind inzwischen andere da,
   *  neu lesen und prüfen. */
  addRecords(match: string, known: number, records: RankedRecord[]): Promise<boolean>;
  /** `got_at` der Züge von `by` bei diesen Halbzügen setzen. */
  markReceived(match: string, by: Color, plies: number[], at: string): Promise<void>;
  /** Grund zum verbuchten Ergebnis festhalten; ein vorhandener bleibt. */
  setReason(match: string, result: 'w' | 'b' | 'd', reason: ServerReason): Promise<void>;
  profiles(ids: string[]): Promise<ProfileRow[]>;
  setSeen(match: string, side: Color, at: string): Promise<void>;
  setEquivocated(match: string, by: Color): Promise<void>;
  /** Feststehende Karten beider Seiten festhalten. */
  setLoadouts(match: string, w: Loadout, b: Loadout): Promise<void>;
  /** Nur eine laufende Partie ohne Wertung beenden. */
  abandon(match: string, at: string, reason?: ServerReason): Promise<void>;
  /** false: die Partienzahl hat sich seit dem Lesen geändert, neu lesen und rechnen. */
  applyResult(r: ApplyResult): Promise<boolean>;
}

/** Stelle im Durchlauf der laufenden Partien; offset ginge nicht, beendete fallen unterwegs heraus. */
export type MatchCursor = Pick<MatchRow, 'created_at' | 'id'>;
export type Settled = { status: string; ply?: number; result?: 'w' | 'b' | 'd'; reason?: ServerReason };
/** Nonces beider Seiten, sobald beide Meldungen zur Prüfsumme passen; Karten, sobald sie feststehen. */
export interface Cards { nonce: Record<Color, string>; loadout: Record<Color, Loadout> | null }
/** Antwort an einen Spieler: Stand des Servers und die Einträge der Gegenseite ab dem Halbzug, den er mitschickt
 *  (`have` unter 0: alle Einträge beider Seiten, zum Beginnen oder Wiederherstellen); dazu eigene, wo er etwas anderes
 *  vorgelegt hat, als gilt. */
export type Reply = Settled & {
  ply: number; records: RankedRecord[];
  /** Beide Prüfsummen liegen vor: jetzt dürfen die Karten gemeldet werden. */
  committed?: boolean;
  cards?: Cards;
  /** Restzeiten laut Server (ms). */
  clock?: Record<Color, number>;
};

const ms = (t: string | null) => (t ? Date.parse(t) : null);
const loadouts = (m: MatchRow) => (m.loadout_w && m.loadout_b ? { w: sanitizeLoadout(m.loadout_w), b: sanitizeLoadout(m.loadout_b) } : null);
/** Stand einer nicht mehr laufenden Partie, ohne leere Felder. */
const finished = (m: MatchRow): Settled => ({ status: m.status, ...(m.result ? { result: m.result } : {}), ...(m.reason ? { reason: m.reason } : {}) });

const report = (raw: unknown): { loadout: Loadout; nonce: string } | null => {
  const nonce = (raw as { nonce?: unknown } | null)?.nonce;
  return isToken(nonce, 32) ? { loadout: sanitizeLoadout(raw), nonce } : null;
};

/** Meldungen beider Seiten gegen ihre Prüfsummen. */
async function checkReports(m: MatchRow) {
  const side = async (c: Color) => {
    const r = report(m[`setup_${c}`]);
    return r ? { ...r, ok: (await commitLoadout(r.loadout, r.nonce)) === m[`commit_${c}`] } : null;
  };
  return { w: await side('w'), b: await side('b') };
}

/** Karten festlegen, sobald das geht: bei Spiegelpartien aus beiden Nonces gewürfelt wie in matchStart, beim
 *  Abwechselnd-Wählen aus den nachgespielten Schritten, sonst die gemeldeten. Schreibt sie in `m` und die Datenbank. */
async function prepare(db: RankedDb, m: MatchRow, rows: StoredRecord[]): Promise<Cards | undefined> {
  const { w, b } = await checkReports(m);
  if (!w?.ok || !b?.ok) return;
  const nonce = { w: w.nonce, b: b.nonce };
  let lo = loadouts(m);
  if (!lo) {
    if (m.format === 'draft') {
      const d = replayDraft(rows);
      if (!isDraftComplete(d.state) || d.illegal) return { nonce, loadout: null };
      lo = draftLoadouts(d.state);
    } else if (m.format === 'mirror') {
      const rolled = rollMirrorLoadout(combineMirrorSeed(w.nonce, b.nonce));
      lo = { w: rolled, b: rolled };
    } else lo = { w: w.loadout, b: b.loadout };
    await db.setLoadouts(m.id, lo.w, lo.b);
    m.loadout_w = lo.w;
    m.loadout_b = lo.b;
  }
  return { nonce, loadout: lo };
}

/** Urteil, solange die Karten noch nicht feststehen. */
async function judgeSetup(m: MatchRow, rows: RecordRow[], now: number): Promise<Verdict> {
  const open: Verdict = { result: null, ply: 0 };
  if (m.equivocated) return { result: other(m.equivocated), reason: 'equivocation' };
  const r = await checkReports(m);
  const bad = (['w', 'b'] as const).filter((c) => r[c] && !r[c]!.ok);
  if (bad.length) return bad.length > 1 ? { result: 'abort', reason: 'bad-report' } : { result: other(bad[0]), reason: 'bad-report' };
  if (!r.w || !r.b) {
    const one: Color | null = r.w ? 'w' : r.b ? 'b' : null;
    if (one) return now - (ms(m[`setup_at_${one}`] ?? null) ?? now) > SETUP_MS ? { result: one, reason: 'no-report' } : open;
    if (now - Date.parse(m.created_at) <= SETUP_MS) return open;
    // Wer nicht einmal seine Prüfsumme hinterlegt, meidet den Gegner nicht kostenlos
    return !m.commit_w === !m.commit_b ? { result: 'abort', reason: 'no-setup' } : { result: m.commit_w ? 'w' : 'b', reason: 'no-commit' };
  }
  // Abwechselnd wählen: je Schritt gelten die Fristen eines Zugs ohne Uhr
  const d = replayDraft(rows);
  if (d.illegal) return { result: other(d.illegal), reason: 'illegal' };
  const actor = draftProgress(d.state).actor;
  if (!actor) return open;
  const since = Math.max(ms(m.setup_at_w ?? null) ?? 0, ms(m.setup_at_b ?? null) ?? 0, ...rows.filter((x) => x.kind === 'draft').map((x) => Date.parse(x.at)));
  const gone = (c: Color) => { const seen = ms(m[`seen_${c}`]); return seen === null || now - seen > ABSENT_MS; };
  const absent = now - since > ABSENT_MS && gone(actor);
  if (!absent && now - since <= NO_CLOCK_MOVE_MS) return open;
  // Vor dem ersten Schritt zählt wie beim ersten Zug: ohne Gegenüber keine Wertung
  if (d.state.step === 0 && gone(other(actor))) return { result: 'abort', reason: 'no-setup' };
  return { result: other(actor), reason: absent ? 'absent' : 'timeout' };
}

/** Seit wann gezogen werden konnte: die spätere Meldung bzw. der letzte Schritt beim Wählen. */
const readyAt = (m: MatchRow, rows: RecordRow[]) => {
  const times = [m.setup_at_w, m.setup_at_b, ...rows.filter((r) => r.kind === 'draft').map((r) => r.at)]
    .flatMap((t) => (t ? [Date.parse(t)] : []));
  return times.length ? Math.max(...times) : Date.parse(m.created_at);
};

function judgeGame(m: MatchRow, lo: Record<Color, Loadout>, rows: RecordRow[], now: number): Verdict {
  const acts = rows.flatMap((r) => {
    const action = storedAction(r);
    return action ? [{ ply: r.ply, by: r.by, action, at: Date.parse(r.at), gotAt: ms(r.got_at) }] : [];
  });
  const answers = (kind: 'draw' | 'nodraw') => rows.filter((r) => r.kind === kind).map((r) => ({ ply: r.ply, by: r.by, at: Date.parse(r.at) }));
  return judge({
    lo, acts, draws: answers('draw'), refused: answers('nodraw'), equivocated: m.equivocated, tc: m.tc,
    startedAt: readyAt(m, rows), now,
    seen: { w: ms(m.seen_w), b: ms(m.seen_b) },
  });
}

/** Partie nachspielen und, falls entschieden, werten. Gibt den neuen Status zurück. */
export async function settle(db: RankedDb, m: MatchRow, now: number): Promise<Settled & { clock?: Record<Color, number> }> {
  if (m.status !== 'active') return finished(m);
  const rows = await db.records(m.id);
  await prepare(db, m, rows);
  const lo = loadouts(m);
  const v = lo ? judgeGame(m, lo, rows, now) : await judgeSetup(m, rows, now);
  if (v.result === null) return { status: 'active', ply: v.ply, ...(v.left ? { clock: v.left } : {}) };
  if (v.result === 'abort') {
    await db.abandon(m.id, new Date(now).toISOString(), v.reason);
    return { status: 'abandoned', reason: v.reason };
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

/** Einträge von `side` prüfen: Signatur samt Vorgeschichte (signerKey), Doppel-Signaturen (mergeRecords), dann speichern,
 *  was zum Stand passt (acceptRecords). Was der Gegner signiert hat, gilt mit jedem seiner Schlüssel: `side` hat es von ihm.
 *  Hat inzwischen eine andere Anfrage gespeichert, beginnt die Prüfung neu. Gibt die gültig signierten Einträge zurück. */
export async function store(db: RankedDb, m: MatchRow, side: Color, raw: unknown[]): Promise<RankedRecord[]> {
  const keys = { w: parseSeatKeys(m.key_w, m.keys_w), b: parseSeatKeys(m.key_b, m.keys_b) };
  // Eine Ablehnung legt vor, wer sie bekommen hat: Seine eigene könnte `side` dem Gegner verschwiegen haben
  const parsed = raw.slice(0, 60).flatMap((x) => parseRecord(x) ?? []).filter((r) => r.kind !== 'nodraw' || r.by !== side).sort((a, b) => a.ply - b.ply);
  // ponytail: 4 Versuche, danach Fehler; der Client reicht ohnehin erneut ein
  for (let attempt = 0; attempt < 4; attempt++) {
    const known = await db.records(m.id);
    const before = { act: historyOf(known, 'act'), draft: historyOf(known, 'draft') };
    const line = (r: { kind: RankedRecord['kind'] }) => (r.kind === 'draft' ? before.draft : before.act);
    const valid: (RankedRecord & { key: string })[] = [];
    for (const r of parsed) {
      const key = await signerKey(keys, m.id, r, line(r), r.by !== side);
      if (!key) continue;
      valid.push({ ...r, key });
      // Der nächste Eintrag derselben Einreichung baut darauf auf
      if (r.ply === line(r).length && (r.step || (r.action && r.action.t !== 'resign'))) line(r).push(bodyKey(r));
    }
    const signers = await Promise.all(known.map(async (k) =>
      (valid.some((r) => clashes(k, r)) ? { ...k, key: await signerKey(keys, m.id, parseRecord(k)!, line(k), true) } : k)));
    const { fresh, equivocated } = mergeRecords(signers, valid, m.equivocated);
    await markEquivocated(db, m, equivocated);
    // Vor den Karten nur Schritte beim Wählen (und erst, wenn beide Meldungen passen), danach nur Züge und Remis
    const reports = loadouts(m) || m.format !== 'draft' ? null : await checkReports(m);
    const records = reports?.w?.ok && reports.b?.ok ? replayDraft(known, fresh).records : acceptRecords(known, fresh, loadouts(m)).records;
    if (!records.length || (await db.addRecords(m.id, known.length, records))) return valid.map(({ key: _, ...r }) => r);
  }
  throw new Error(`Einträge nicht gespeichert, die Partie ändert sich laufend: ${m.id}`);
}

async function markEquivocated(db: RankedDb, m: MatchRow, by: Color | null) {
  if (!by || m.equivocated) return;
  await db.setEquivocated(m.id, by);
  m.equivocated = by;
}

/** Aufruf eines Spielers: Lebenszeichen, Züge speichern, Fehlendes zustellen, abrechnen. `have`: so weit ist sein Brett,
 *  unter 0: er hat noch keins. null: keine Partie dieses Kontos. */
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
    await prepare(db, m, await db.records(m.id)); // ohne Karten nimmt store keine Züge an
    if (Array.isArray(records)) sent = await store(db, m, side, records);
  }
  const rows = await db.records(m.id);
  // Fehlendes, dazu alles, wo der Aufrufer etwas anderes vorlegt, als gilt: danach gleicht sein Gerät sich ab
  const missing = rows.filter((r) => have < 0 || (r.by !== side && r.ply >= have) || sent.some((s) => clashes(r, s))).sort((x, y) => x.ply - y.ply);
  if (active) {
    // Empfangen ist, was der Aufrufer selbst vorlegt oder mit dieser Antwort bekommt
    const theirs = (r: { by: Color; kind: string }) => r.by !== side && r.kind === 'act';
    const got = new Set([...sent.filter(theirs), ...missing.filter(theirs)].map((r) => r.ply));
    // Fehlt ihm der letzte, noch unbeantwortete Zug weiter, kam die vorige Antwort nicht an: der Empfang zählt ab jetzt.
    // Wer das nur behauptet, gewinnt höchstens den Rest seines Zustellpuffers.
    const last = historyOf(rows, 'act').length - 1;
    const lost = (r: RecordRow) => r.ply === last && have <= last && !sent.some((s) => s.kind === 'act' && s.ply === last);
    const plies = rows.filter((r) => theirs(r) && got.has(r.ply) && (!r.got_at || lost(r))).map((r) => r.ply);
    if (plies.length) await db.markReceived(m.id, other(side), plies, at);
  }
  const settled = await settle(db, m, now);
  const cards = await prepare(db, m, rows);
  return {
    ...settled,
    ply: acceptRecords(rows, [], loadouts(m)).ply,
    records: missing.flatMap((r) => {
      const rec = parseRecord(r);
      return rec ? [rec] : [];
    }),
    ...(m.commit_w && m.commit_b ? { committed: true } : {}),
    ...(cards ? { cards } : {}),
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
    for (const { id } of page) {
      try {
        // Neu lesen: Bis diese Partie an der Reihe ist, kann jemand gemeldet oder der Server etwas vermerkt haben
        const m = await db.match(id);
        if (m && (await settle(db, m, now)).status !== 'active') run.settled++;
      } catch (error) {
        run.failed.push({ id, error });
      }
    }
    const last = page[page.length - 1];
    after = { created_at: last.created_at, id: last.id };
    seen += page.length;
    if (seen >= SWEEP_LIMIT) return { ...run, next: after };
  }
}
