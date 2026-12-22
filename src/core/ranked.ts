// Gewertete Partien: signierte Züge und das Urteil des Servers.
// Läuft im Browser und unverändert in der Edge Function (supabase/functions/ranked), darum nur WebCrypto,
// kein DOM. Die Partie selbst läuft P2P; der Server spielt die signierten Züge mit `play()` nach.
//
// Sicherheitsidee: Jeder Zug wird vom Zieher signiert, sein öffentlicher Schlüssel ist beim Server an sein
// Konto gebunden. Beide Clients reichen alle Züge ein, die sie kennen; was einer Seite fehlt, liefert der Server ihr nach,
// und ihre Uhr zählt erst, wenn sie den Zug haben konnte. Wer schweigt, verliert auf Zeit;
// wer dem Server einen anderen Zug meldet als dem Gegner, hat zwei Signaturen für denselben Halbzug
// erzeugt und verliert ebenfalls. So kann ein Verlierer die Wertung nicht mehr verhindern.

import { newGame, play, other, parseAction, type Action, type Color, type Loadout } from './chess.ts';
import { getTimeControl, isTimeControlId, timeoutResult } from '../lib/clock.ts';
import { applyDraftMove, createDraft, draftProgress, isDraftComplete, type DraftMove, type DraftState } from '../lib/modes.ts';

export type RecordKind = 'act' | 'draw' | 'draft';
/** Ein signierter Eintrag: ein Zug (inkl. Aufgabe), die Zustimmung zu Remis bei Halbzug `ply` oder ein Schritt beim
 *  Abwechselnd-Wählen (`step`; `ply` zählt dort die Schritte). */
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

/** Was signiert wird. Partie-ID und Halbzug verhindern, dass eine Signatur anderswo wiederverwendet wird. */
export function recordText(match: string, r: Pick<RankedRecord, 'ply' | 'kind' | 'by' | 'action' | 'step'>): string {
  return `ga1|${match}|${r.ply}|${r.kind}|${r.by}|${bodyKey(r)}`;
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
  if (r.kind === 'draw') return { ply, kind: 'draw', by: r.by, sig: r.sig };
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
export interface StoredRecord { ply: number; kind: string; by: string; action: unknown }

/** Zug einer gespeicherten Zeile, wieder über `parseRecord` geprüft; null bei Remis oder Kaputtem. */
export function storedAction(row: StoredRecord): Action | null {
  return (row.kind === 'act' && parseRecord({ ...row, sig: '' })?.action) || null;
}

const storedKey = (row: StoredRecord) => {
  const r = parseRecord({ ...row, sig: '' });
  return r ? bodyKey(r) : '';
};

/** Geprüfte neue Einträge gegen bekannte abgleichen: `fresh` sind die zu speichernden (je Halbzug, Art und Seite einer),
 *  `equivocated` die Seite, die zwei verschiedene Züge für denselben Halbzug signiert hat (die erste gefundene; schon
 *  gesetzt bleibt). Der Server ruft es zweimal: vor dem Speichern und danach gegen den gespeicherten Stand, weil eine
 *  gleichzeitige Anfrage dazwischen einen anderen Zug gespeichert haben kann. */
export function mergeRecords(known: StoredRecord[], incoming: RankedRecord[], equivocated: Color | null): { fresh: RankedRecord[]; equivocated: Color | null } {
  const id = (r: { ply: number; kind: string; by: string }) => `${r.ply}|${r.kind}|${r.by}`;
  const seen = new Map(known.map((r) => [id(r), storedKey(r)]));
  const fresh: RankedRecord[] = [];
  for (const r of incoming) {
    const k = id(r);
    if (seen.has(k)) {
      const prev = seen.get(k);
      if (!equivocated && prev && bodyKey(r) && prev !== bodyKey(r)) equivocated = r.by;
      continue;
    }
    seen.set(k, bodyKey(r));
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
  for (const r of fresh) if ((r.kind === 'draw' || (r.action?.t === 'resign' && r.action.c === r.by)) && r.ply <= ply) records.push(r);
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

/** Stimmt die Signatur mit dem Schlüssel, der für diese Seite bei diesem Halbzug gilt? */
export async function verifyRecord(keys: Record<Color, SeatKeys>, match: string, r: RankedRecord): Promise<boolean> {
  const key = keyForPly(keys[r.by], r.ply);
  return !!key && verifyText(key, recordText(match, r), r.sig);
}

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
  draws: { ply: number; by: Color }[];
  /** Hat eine Seite zwei verschiedene Züge für denselben Halbzug signiert? */
  equivocated: Color | null;
  tc: string;
  /** Seit wann gezogen werden konnte (Karten stehen fest). */
  startedAt: number;
  now: number;
  /** Letztes Lebenszeichen je Seite (ms) oder null. */
  seen: Record<Color, number | null>;
}

export type Verdict =
  | { result: 'w' | 'b' | 'd'; reason: string }
  | { result: 'abort'; reason: string }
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
  for (const a of acts) {
    if (a.ply !== s.ply) break; // Lücke: alles danach zählt (noch) nicht
    const mover = a.action.t === 'resign' ? a.action.c : s.turn;
    if (a.by !== mover) continue;
    const n = play(s, a.action);
    if (!n) return { result: other(a.by), reason: 'illegal' };
    if (a.action.t !== 'resign') {
      // Uhr ruht vor dem ersten Zug (wie in src/lib/clock.ts), danach zählt die Zeit seit dem vorigen Zug
      if (last) {
        const from = startOf(a.by, a.at);
        buffer[a.by] -= from - last.at;
        spent[a.by] += Math.max(0, a.at - from);
      }
      moves[a.by]++;
      last = { at: a.at, gotAt: a.gotAt ?? null };
    }
    s = n;
    if (s.result) return { result: res(s.result.winner), reason: s.result.reason };
  }
  const agreed = (c: Color) => x.draws.some((d) => d.by === c && d.ply === s.ply);
  if (agreed('w') && agreed('b')) return { result: 'd', reason: 'agreement' };

  const gone = (c: Color) => x.seen[c] === null || x.now - x.seen[c]! > ABSENT_MS;
  const timed = isTimeControlId(x.tc) && x.tc !== 'none' ? getTimeControl(x.tc) : null;
  const clock = (c: Color) => (timed ? timed.initialMs + timed.incrementMs * moves[c] - spent[c] : 0);
  if (!last) {
    // Weiß muss eröffnen: Wer weg ist oder zu lange wartet, verliert, solange Schwarz noch da ist
    const waited = x.now - x.startedAt;
    if (waited <= ABORT_MS && !(waited > ABSENT_MS && gone('w'))) return { result: null, ply: s.ply, ...(timed ? { left: { w: clock('w'), b: clock('b') } } : {}) };
    return gone('b') ? { result: 'abort', reason: 'no-first-move' } : { result: 'b', reason: 'no-first-move' };
  }
  const turn = s.turn;
  const waited = Math.max(0, x.now - startOf(turn));
  const left = (timed ? clock(turn) : NO_CLOCK_MOVE_MS) - waited;
  const absent = waited > ABSENT_MS && gone(turn);
  if (left < -GRACE_MS || absent) {
    const r = timeoutResult(s, turn);
    return { result: res(r.winner), reason: absent ? 'absent' : r.reason };
  }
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
