// Gewertete Partien: signierte Züge und das Urteil des Servers.
// Läuft im Browser und unverändert in der Edge Function (supabase/functions/ranked), darum nur WebCrypto,
// kein DOM. Die Partie selbst läuft P2P; der Server spielt die signierten Züge mit `play()` nach.
//
// Sicherheitsidee: Jeder Zug wird vom Zieher signiert, sein öffentlicher Schlüssel ist beim Server an sein
// Konto gebunden. Beide Clients reichen alle Züge ein, die sie kennen; was einer Seite fehlt, liefert der Server ihr nach,
// und ihre Uhr zählt erst, wenn sie den Zug haben konnte. Wer schweigt, verliert auf Zeit;
// wer dem Server einen anderen Zug meldet als dem Gegner, hat zwei Signaturen für denselben Halbzug
// erzeugt und verliert ebenfalls. So kann ein Verlierer die Wertung nicht mehr verhindern.

import { newGame, play, other, parseAction, type Action, type Color, type Loadout, type ResultReason } from './chess.ts';
import { getTimeControl, isTimeControlId, timeoutResult } from '../lib/clock.ts';
import { applyDraftMove, createDraft, draftProgress, isDraftComplete, type DraftMove, type DraftState } from '../lib/modes.ts';

export type RecordKind = 'act' | 'draw' | 'nodraw' | 'draft';
/** Ein signierter Eintrag: ein Zug (inkl. Aufgabe), die Zustimmung zu Remis bei Halbzug `ply`, die Ablehnung
 *  (`nodraw`, von dem signiert, der ablehnt) oder ein Schritt beim Abwechselnd-Wählen (`step`; `ply` zählt dort die Schritte). */
export interface RankedRecord { ply: number; kind: RecordKind; by: Color; action?: Action; step?: DraftMove; sig: string }

/** Feste Textform einer Aktion, unabhängig von der Reihenfolge der Felder im JSON. */
export function actionKey(a: Action): string {
  switch (a.t) {
    case 'move': return `m:${a.from}:${a.to}:${a.promo ?? ''}`;
    case 'hero': return `h:${a.from}:${a.target ?? ''}`;
    case 'champ': return `c:${a.from}:${a.to}`;
    case 'resign': return `r:${a.c}`;
  }
}

/** Was signiert wird. Partie-ID und Halbzug verhindern, dass eine Signatur anderswo wiederverwendet wird; `before` (die
 *  Inhalte aller Züge bzw. Wahlschritte davor) bindet sie an ihre Vorgeschichte: Eine Antwort auf einen Zug, der nicht
 *  gilt, ist damit weder ein illegaler Zug noch eine Doppel-Signatur. */
export function recordText(match: string, r: Pick<RankedRecord, 'ply' | 'kind' | 'by' | 'action' | 'step'>, before: string[]): string {
  return `ga2|${match}|${r.ply}|${r.kind}|${r.by}|${bodyKey(r)}|${before.slice(0, r.ply).join(',')}`;
}

/** Inhalt eines Eintrags: zwei verschiedene für denselben Platz sind eine Doppel-Signatur. */
export function bodyKey(r: Pick<RankedRecord, 'kind' | 'action' | 'step'>): string {
  if (r.kind === 'act') return r.action ? actionKey(r.action) : '';
  return r.kind === 'draft' && r.step ? `d:${r.step.phase}:${r.step.slot}:${r.step.kind ?? ''}` : '';
}

function parseStep(raw: unknown): DraftMove | null {
  if (!raw || typeof raw !== 'object') return null;
  const { phase, slot, kind } = raw as Record<string, unknown>;
  if ((phase !== 'ban' && phase !== 'pick') || (slot !== 'evo' && slot !== 'hero' && slot !== 'champ')) return null;
  if (kind !== null && !(typeof kind === 'string' && /^[pnbrqk]$/.test(kind))) return null;
  return { phase, slot, kind: kind as DraftMove['kind'] };
}

const colorOk = (c: unknown): c is Color => c === 'w' || c === 'b';

/** Eintrag aus dem Netz in eine gültige Form bringen oder verwerfen. Ob der Zug legal ist, entscheidet `play()`. */
export function parseRecord(raw: unknown): RankedRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Number.isInteger(r.ply) || (r.ply as number) < 0 || (r.ply as number) > 2000) return null;
  if (!colorOk(r.by) || typeof r.sig !== 'string' || r.sig.length > 200) return null;
  const ply = r.ply as number;
  if (r.kind === 'draw' || r.kind === 'nodraw') return { ply, kind: r.kind, by: r.by, sig: r.sig };
  if (r.kind === 'draft') {
    // In der Datenbank steht der Schritt in der Spalte `action`
    const step = parseStep(r.step ?? r.action);
    return step ? { ply, kind: 'draft', by: r.by, step, sig: r.sig } : null;
  }
  if (r.kind !== 'act') return null;
  const action = parseAction(r.action);
  return action ? { ply, kind: 'act', by: r.by, action, sig: r.sig } : null;
}

/** Eintrag, wie ihn der Server speichert (ohne Signatur). */
export interface StoredRecord { ply: number; kind: string; by: string; action?: unknown }

/** Zug einer gespeicherten Zeile, wieder über `parseRecord` geprüft; null bei Remis oder Kaputtem. */
export function storedAction(row: StoredRecord): Action | null {
  return (row.kind === 'act' && parseRecord({ ...row, sig: '' })?.action) || null;
}

/** Inhalt einer gespeicherten Zeile, wie `bodyKey`. */
export const storedKey = (row: StoredRecord): string => {
  const r = parseRecord({ ...row, sig: '' });
  return r ? bodyKey(r) : '';
};

/** Lückenlose Vorgeschichte ab 0 zum Signieren und Prüfen (`before` in `recordText`): Wahlschritte oder Züge. */
export function historyOf(rows: StoredRecord[], kind: RecordKind): string[] {
  const at = new Map(rows.flatMap((r) => (kind === 'draft' ? r.kind === 'draft' : storedAction(r) && storedAction(r)!.t !== 'resign') ? [[r.ply, storedKey(r)] as const] : []));
  const keys: string[] = [];
  while (at.has(keys.length)) keys.push(at.get(keys.length)!);
  return keys;
}

/** Zwei Einträge für denselben Platz (Halbzug, Art, Seite) mit verschiedenem Inhalt? */
export const clashes = (a: StoredRecord, b: RankedRecord): boolean =>
  a.ply === b.ply && a.kind === b.kind && a.by === b.by && storedKey(a) !== bodyKey(b);

/** Geprüfte neue Einträge gegen bekannte abgleichen: `fresh` sind die zu speichernden (je Halbzug, Art und Seite einer),
 *  `equivocated` die Seite, die zwei verschiedene Züge für denselben Halbzug signiert hat (die erste gefundene; schon
 *  gesetzt bleibt). Doppelt signiert ist nur, was derselbe Schlüssel (`key`) unterschrieben hat: Bei einem Gerätewechsel
 *  zwischen Senden und Speichern kennt das neue Gerät den letzten Zug des alten nicht, dann gilt das Gespeicherte. */
export function mergeRecords(known: (StoredRecord & { key?: string | null })[], incoming: (RankedRecord & { key?: string | null })[], equivocated: Color | null): { fresh: RankedRecord[]; equivocated: Color | null } {
  const id = (r: { ply: number; kind: string; by: string }) => `${r.ply}|${r.kind}|${r.by}`;
  const seen = new Map(known.map((r) => [id(r), { body: storedKey(r), key: r.key }]));
  const fresh: RankedRecord[] = [];
  for (const { key, ...r } of incoming) {
    const k = id(r), body = bodyKey(r);
    const prev = seen.get(k);
    if (prev) {
      if (!equivocated && prev.body && body && prev.body !== body && prev.key === key) equivocated = r.by;
      continue;
    }
    seen.set(k, { body, key });
    fresh.push(r);
  }
  return { fresh, equivocated };
}

/** Abwechselnd wählen aus den Schritten (gespeicherte und neue): `records` sind die neuen, die fortlaufend vom Wähler am
 *  Zug kommen. `illegal`: wer einen unzulässigen Schritt signiert hat (er gehört noch dazu, danach keiner mehr). */
export function replayDraft(known: StoredRecord[], fresh: RankedRecord[] = []): { state: DraftState; records: RankedRecord[]; illegal: Color | null } {
  let state = createDraft();
  let illegal: Color | null = null;
  const records: RankedRecord[] = [];
  const stored = known.flatMap((r) => (r.kind === 'draft' ? parseRecord({ ...r, sig: '' }) ?? [] : []));
  for (const [list, isNew] of [[stored, false], [fresh, true]] as const) {
    for (const r of [...list].sort((a, b) => a.ply - b.ply)) {
      if (illegal || r.kind !== 'draft' || !r.step || isDraftComplete(state) || r.ply !== state.step || r.by !== draftProgress(state).actor) continue;
      const next = applyDraftMove(state, r.by, r.step);
      if (next) state = next;
      else illegal = r.by;
      if (isNew) records.push(r);
    }
  }
  return { state, records, illegal };
}

/** Was vom Geprüften zum gespeicherten Stand passt, und der Halbzug, bis zu dem dieser danach reicht: Züge nur fortlaufend
 *  von der Seite am Zug (ein illegaler gehört noch dazu, danach keiner mehr), Aufgaben nur für die eigene Seite und wie
 *  Remis-Zustimmungen nicht über den Stand hinaus. Bevor die Karten feststehen (`lo` null), zählt nichts davon. */
export function acceptRecords(known: StoredRecord[], fresh: RankedRecord[], lo: Record<Color, Loadout> | null): { records: RankedRecord[]; ply: number } {
  if (!lo) return { records: [], ply: 0 };
  let s = newGame(lo.w, lo.b);
  let ply = 0;
  let over = false;
  const take = (at: number, by: string, a: Action) => {
    if (over || at !== ply || by !== (ply % 2 ? 'b' : 'w')) return false;
    const n = play(s, a);
    if (!n) over = true;
    else {
      ply++;
      s = n;
      over = !!n.result;
    }
    return true;
  };
  const byPly = <T extends { ply: number }>(list: T[]) => [...list].sort((a, b) => a.ply - b.ply);
  for (const r of byPly(known)) {
    const a = storedAction(r);
    if (a && a.t !== 'resign') take(r.ply, r.by, a);
  }
  const records = byPly(fresh).filter((r) => r.action && r.action.t !== 'resign' && take(r.ply, r.by, r.action));
  for (const r of fresh) if ((r.kind === 'draw' || r.kind === 'nodraw' || (r.action?.t === 'resign' && r.action.c === r.by)) && r.ply <= ply) records.push(r);
  return { records, ply };
}

// ---------- Signaturen (ECDSA P-256, überall in WebCrypto vorhanden) ----------

const ALG = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const SIG = { name: 'ECDSA', hash: 'SHA-256' } as const;
const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const utf8 = (s: string) => new TextEncoder().encode(s);

/** Neues Schlüsselpaar; privat als JWK, damit es ein Neuladen des Tabs übersteht (sessionStorage). */
export async function newKeyPair(): Promise<{ pub: string; priv: JsonWebKey }> {
  const kp = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify']);
  return { pub: b64(await crypto.subtle.exportKey('spki', kp.publicKey)), priv: await crypto.subtle.exportKey('jwk', kp.privateKey) };
}

export async function signText(priv: JsonWebKey, text: string): Promise<string> {
  const key = await crypto.subtle.importKey('jwk', priv, ALG, false, ['sign']);
  return b64(await crypto.subtle.sign(SIG, key, utf8(text)));
}

export async function verifyText(pub: string, text: string, sig: string): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey('spki', unb64(pub), ALG, false, ['verify']);
    return await crypto.subtle.verify(SIG, key, unb64(sig), utf8(text));
  } catch {
    return false;
  }
}

// ---------- Schlüssel je Halbzug ----------
// Wer auf einem anderen Gerät weiterspielt, registriert einen neuen Schlüssel: Er gilt für Einträge ab Halbzug `from`,
// davor bleibt der alte gültig. Edge Function und Clients wählen den Schlüssel nur hier.

export interface SeatKeys { first: string | null; changes: { from: number; key: string }[] }

/** Schlüssel, mit dem ein Eintrag bei Halbzug `ply` signiert sein muss (null: keiner registriert). */
export function keyForPly(k: SeatKeys, ply: number): string | null {
  let key = k.first;
  for (const c of k.changes) if (c.from <= ply) key = c.key;
  return key;
}

/** Schlüsselliste aus der Datenbank (jsonb) bereinigen: nur gültige Einträge, nach Halbzug sortiert. */
export function parseSeatKeys(first: unknown, changes: unknown): SeatKeys {
  const list = Array.isArray(changes) ? changes : [];
  const ok = list.flatMap((c) =>
    c && typeof c === 'object' && Number.isInteger(c.from) && c.from >= 0 && typeof c.key === 'string' ? [{ from: c.from as number, key: c.key as string }] : []);
  return { first: typeof first === 'string' ? first : null, changes: ok.sort((a, b) => a.from - b.from) };
}

/** Schlüssel, der den Eintrag nach der Vorgeschichte `before` gültig signiert hat, sonst null. Es zählt der Schlüssel, der
 *  bei diesem Halbzug gilt; mit `ever` jeder, den die Seite je registriert hat. Das ist für Einträge, die jemand der
 *  Gegenseite gezeigt hat: Ein Schlüsselwechsel danach zieht sie nicht zurück. */
export async function signerKey(keys: Record<Color, SeatKeys>, match: string, r: RankedRecord, before: string[], ever = false): Promise<string | null> {
  if (before.length < r.ply) return null;
  const seat = keys[r.by];
  const text = recordText(match, r, before);
  for (const key of new Set(ever ? [seat.first, ...seat.changes.map((c) => c.key)] : [keyForPly(seat, r.ply)])) {
    if (key && (await verifyText(key, text, r.sig))) return key;
  }
  return null;
}

export const verifyRecord = async (...args: Parameters<typeof signerKey>): Promise<boolean> => (await signerKey(...args)) !== null;

// ---------- Urteil ----------

/** Puffer für Netzlatenz zwischen P2P-Uhr und Server-Zeitstempeln. */
export const GRACE_MS = 15_000;
/** So viel Zustellverzug deckt der Server je Seite über die ganze Partie: Bedenkzeit läuft erst, wenn die Seite den Zug
 *  des Gegners haben konnte, spätestens aber, wenn dieser Puffer aufgebraucht ist. Eine Summe, weil man sonst durch
 *  verspätetes Einreichen fremder Züge je Zug Zeit gewänne. */
export const DELIVERY_BUFFER_MS = 30_000;
/** Ohne Bedenkzeit: so lange darf ein einzelner Zug dauern. */
export const NO_CLOCK_MOVE_MS = 10 * 60_000;
/** Wer am Zug ist und so lange kein Lebenszeichen schickt, hat die Partie verlassen. */
export const ABSENT_MS = 90_000;
/** So lange hat Weiß für den ersten Zug, ab dem Moment, in dem die Karten feststehen. */
export const ABORT_MS = 10 * 60_000;
/** Frist, die Karten zu melden: ab der Meldung des Gegners, ohne jede Meldung ab Beginn der Partie. */
export const SETUP_MS = 2 * 60_000;

export interface JudgeInput {
  lo: Record<Color, Loadout>;
  /** Signaturgeprüfte Züge mit erster Ankunftszeit beim Server (ms) und `gotAt`: seit wann die Gegenseite ihn haben konnte. */
  acts: { ply: number; by: Color; action: Action; at: number; gotAt?: number | null }[];
  draws: { ply: number; by: Color; at: number }[];
  /** Ablehnungen: Danach kommt bei diesem Halbzug kein Remis mehr zustande. */
  refused?: { ply: number; at: number }[];
  /** Hat eine Seite zwei verschiedene Züge für denselben Halbzug signiert? */
  equivocated: Color | null;
  tc: string;
  /** Seit wann gezogen werden konnte (Karten stehen fest). */
  startedAt: number;
  now: number;
  /** Letztes Lebenszeichen je Seite (ms) oder null. */
  seen: Record<Color, number | null>;
}

/** Gründe des Servers, die kein Ergebniscode aus chess.ts beschreibt (Texte: SERVER_REASON in src/lib/i18n.ts). */
export type ServerOnlyReason = 'no-commit' | 'no-report' | 'bad-report' | 'no-setup' | 'no-first-move' | 'illegal' | 'equivocation';
export type ServerReason = ResultReason | ServerOnlyReason | 'absent';

export type Verdict =
  | { result: 'w' | 'b' | 'd'; reason: ServerReason }
  | { result: 'abort'; reason: ServerReason }
  | { result: null; ply: number; left?: Record<Color, number> };

const res = (w: Color | null): 'w' | 'b' | 'd' => w ?? 'd';

export function judge(x: JudgeInput): Verdict {
  if (x.equivocated) return { result: other(x.equivocated), reason: 'equivocation' };
  // Aufgaben vor dem Zug desselben Halbzugs: Wer aufgibt, gibt die Stellung vor diesem Zug auf.
  const acts = [...x.acts].sort((a, b) => a.ply - b.ply || (a.action.t === 'resign' ? -1 : 1));
  let s = newGame(x.lo.w, x.lo.b);
  let last: { at: number; gotAt: number | null } | null = null;
  const buffer: Record<Color, number> = { w: DELIVERY_BUFFER_MS, b: DELIVERY_BUFFER_MS };
  /** Ab wann die Bedenkzeit von `c` nach dem letzten Zug läuft; `moved`: ein eigener Zug beweist den Empfang. */
  const startOf = (c: Color, moved = Infinity) => Math.max(last!.at, Math.min(last!.gotAt ?? Infinity, last!.at + buffer[c], moved));
  const spent: Record<Color, number> = { w: 0, b: 0 };
  const moves: Record<Color, number> = { w: 0, b: 0 };
  const timed = isTimeControlId(x.tc) && x.tc !== 'none' ? getTimeControl(x.tc) : null;
  const clock = (c: Color) => (timed ? timed.initialMs + timed.incrementMs * moves[c] - spent[c] : 0);
  /** Rest der Seite `c` am Zug nach `waited` ms Bedenkzeit. */
  const leftAfter = (c: Color, waited: number) => (timed ? clock(c) : NO_CLOCK_MOVE_MS) - Math.max(0, waited);
  const flagged = (c: Color): Verdict => {
    const r = timeoutResult(s, c);
    return { result: res(r.winner), reason: r.reason };
  };
  /** Der Gegner hat den Zug signiert beantwortet und damit gelten lassen. Wie lange er wirklich gedauert hat, weiß der Server
   *  nicht (er war nicht erreichbar) und rechnet im Zweifel für den Zieher nichts an. */
  const answered = (a: (typeof acts)[number]) => acts.some((b) => b.ply === a.ply + 1 && b.by !== a.by);
  for (const a of acts) {
    if (a.ply !== s.ply) break; // Lücke: alles danach zählt (noch) nicht
    const mover = a.action.t === 'resign' ? a.action.c : s.turn;
    if (a.by !== mover) continue;
    // Uhr ruht vor dem ersten Zug (wie in src/lib/clock.ts), danach zählt die Zeit seit dem vorigen Zug
    const from = last && a.action.t !== 'resign' ? startOf(a.by, a.at) : null;
    const late = from !== null && leftAfter(a.by, a.at - from) < -GRACE_MS;
    if (late && !answered(a)) return flagged(a.by);
    const n = play(s, a.action);
    if (!n) return { result: other(a.by), reason: 'illegal' };
    if (a.action.t !== 'resign') {
      if (from !== null) {
        buffer[a.by] -= from - last!.at;
        if (!late) spent[a.by] += Math.max(0, a.at - from);
      }
      moves[a.by]++;
      last = { at: a.at, gotAt: a.gotAt ?? null };
    }
    s = n;
    if (s.result) return { result: res(s.result.winner), reason: s.result.reason };
  }
  // Remis gilt ab der zweiten Zustimmung: nicht nach einer Ablehnung und nicht, wenn die Zeit da schon um war
  const consent = (c: Color) => x.draws.find((d) => d.by === c && d.ply === s.ply)?.at ?? Infinity;
  const agreedAt = Math.max(consent('w'), consent('b'));
  if (agreedAt < Infinity && !x.refused?.some((d) => d.ply === s.ply && d.at <= agreedAt)
    && (!last || leftAfter(s.turn, agreedAt - startOf(s.turn)) >= -GRACE_MS)) return { result: 'd', reason: 'agreement' };

  const gone = (c: Color) => x.seen[c] === null || x.now - x.seen[c]! > ABSENT_MS;
  if (!last) {
    // Weiß muss eröffnen: Wer weg ist oder zu lange wartet, verliert, solange Schwarz noch da ist
    const waited = x.now - x.startedAt;
    if (waited <= ABORT_MS && !(waited > ABSENT_MS && gone('w'))) return { result: null, ply: s.ply, ...(timed ? { left: { w: clock('w'), b: clock('b') } } : {}) };
    return gone('b') ? { result: 'abort', reason: 'no-first-move' } : { result: 'b', reason: 'no-first-move' };
  }
  const turn = s.turn;
  const waited = Math.max(0, x.now - startOf(turn));
  const left = leftAfter(turn, waited);
  const absent = waited > ABSENT_MS && gone(turn);
  if (absent) return { result: res(timeoutResult(s, turn).winner), reason: 'absent' };
  if (left < -GRACE_MS) return flagged(turn);
  const rest = (c: Color) => Math.max(0, c === turn ? left : clock(c));
  return { result: null, ply: s.ply, ...(timed ? { left: { w: rest('w'), b: rest('b') } } : {}) };
}

/** Eigene Wertungsänderung aus der Zeile in `matches`; null, solange die Partie nicht verbucht ist (oder abgebrochen wurde). */
export function ratingChange(
  m: { white: string | null; black: string | null; status: string; delta_w: number | null; delta_b: number | null; rating_w: number | null; rating_b: number | null } | null,
  userId: string,
): { delta: number; rating: number } | null {
  if (!m || m.status !== 'done') return null;
  const w = m.white === userId;
  if (!w && m.black !== userId) return null;
  const [delta, before] = w ? [m.delta_w, m.rating_w] : [m.delta_b, m.rating_b];
  return delta === null || before === null ? null : { delta, rating: before + delta };
}
