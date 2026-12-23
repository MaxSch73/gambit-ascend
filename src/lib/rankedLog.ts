// Zugprotokoll der gewerteten Partie: signierte Züge, Remis-Zustimmungen und -Ablehnungen beider Seiten, die beim Server eingereicht
// werden (src/core/ranked.ts, Edge Function „ranked“). Jeder eigene Zug wird signiert und mit Signatur an den Gegner
// geschickt; Züge des Gegners gelten nur mit gültiger Signatur. Beide reichen alles ein, der Server spielt nach und wertet;
// was diesem Gerät fehlt, kommt mit seiner Antwort zurück.
// Ohne Svelte und ohne Supabase: der Server kommt als Adapter herein (echter in ranked.svelte.ts, Fake in
// tests/rankedLog.test.ts). Ungewertete Partien bekommen NO_LOG, das nichts signiert und alles annimmt.
import { newGame, other, play, type Action, type Color, type Loadout, type State } from '../core/chess.ts';
import { actionKey, bodyKey, clashes, historyOf, recordText, replayDraft, signText, verifyRecord, type RankedRecord, type SeatKeys } from '../core/ranked.ts';
import type { Reply } from '../core/rankedFlow.ts';
import type { DraftMove, DraftState } from './modes.ts';
import { commitLoadout, type MatchRecord } from './protocol.ts';

export interface RankedServer {
  /** Einträge einreichen und Fehlendes abholen; `have`: so weit ist das eigene Brett. */
  submit(match: string, recs: RankedRecord[], have: number): Promise<Reply>;
  /** Öffentliche Schlüssel beider Seiten samt Gerätewechseln. */
  keys(match: string): Promise<Record<Color, SeatKeys>>;
  /** Vom Server schon gespeicherte Züge in Reihenfolge. */
  acts(match: string): Promise<{ ply: number; action: Action }[]>;
  /** Eigenen Signaturschlüssel binden; wiederholbar. */
  register(match: string, pub: string): Promise<void>;
  /** Prüfsumme der eigenen Karten hinterlegen; ersetzt die eines früheren Geräts, solange niemand gemeldet hat. */
  commit(match: string, commit: string): Promise<void>;
  /** Eigene Karten samt Nonce und ihrer Prüfsumme melden, erst wenn beide Prüfsummen liegen. */
  report(match: string, lo: Loadout, nonce: string, commit: string): Promise<void>;
  sleep(ms: number): Promise<void>;
  now(): number;
}

/** Was zum Neuladen gespeichert wird (in app.ranked gespiegelt). */
export interface LogState {
  recs: RankedRecord[]; sent: number; done: boolean; keys?: Record<Color, SeatKeys>;
  /** Ein Zug des Gegners kam nur über den Server: bis zum Ende schnell abrufen. */
  viaServer?: boolean;
}

export interface RankedLog {
  /** Eigenen Zug signieren, merken, einreichen; die Signatur geht mit `act` an den Gegner. */
  own(s: State, a: Action): Promise<string>;
  /** Eigene Remis-Zustimmung bei Halbzug s.ply. */
  ownDraw(s: State): Promise<string>;
  /** Zug des Gegners nur mit gültiger Signatur annehmen (und merken). */
  foreign(s: State, a: Action, sig: unknown): Promise<boolean>;
  /** Remis-Zustimmung des Gegners für Halbzug s.ply. */
  foreignDraw(s: State, sig: unknown): Promise<boolean>;
  /** Remis bei Halbzug s.ply ablehnen: hier kommt keines mehr zustande. Gibt die Signatur für den Gegner zurück. */
  refuseDraw(s: State): Promise<string>;
  /** Ablehnung des Gegners für Halbzug s.ply; ohne gültige Signatur bleibt das Angebot offen. */
  foreignRefusal(s: State, sig: unknown): Promise<boolean>;
  /** Wurde bei diesem Halbzug schon abgelehnt? */
  drawClosed(ply: number): boolean;
  /** Nachgeholte Züge: wie viele vom Anfang gültig signiert sind (nur die werden gemerkt). */
  catchup(s: State, actions: Action[], sigs: unknown): Promise<number>;
  /** Signaturen zu den Aktionen ab Halbzug-Index `from` (für `catchup` und `rrec`). */
  sigs(from: number, actions: Action[]): string[];
  /** Spielstand für ein neues Gerät: passt er zu den Zügen beim Server, und sind die übrigen gültig signiert? */
  trusted(rec: MatchRecord, sigs: unknown): Promise<boolean>;
  /** Eigenen Schritt beim Abwechselnd-Wählen signieren, merken, einreichen. */
  draft(step: number, move: DraftMove): Promise<string>;
  /** Schritt des Gegners nur mit gültiger Signatur annehmen (und merken). */
  draftForeign(step: number, move: DraftMove, sig: unknown): Promise<boolean>;
  /** Stand beim Abwechselnd-Wählen aus allen bekannten Schritten. */
  draftState(): DraftState;
  flush(): Promise<void>;
  /** Takt (etwa sekündlich): einreichen und abholen, wenn es wieder Zeit ist. */
  beat(): void;
  /** Schlüssel beider Seiten (Cache; `fresh`: neu laden, der Gegner kann das Gerät gewechselt haben). */
  seatKeys(fresh?: boolean): Promise<Record<Color, SeatKeys> | null>;
}

const byOf = (s: State, a: Action): Color => (a.t === 'resign' ? a.c : s.turn);
const sigOf = (x: unknown) => (typeof x === 'string' ? x : '');

/** Abstand der Abrufe: normal, und wenn auf den Server gewartet wird (Gegner weg, Züge kommen nur darüber, Uhr abgelaufen). */
const BEAT_MS = 10_000;
const URGENT_BEAT_MS = 3000;

export function createRankedLog(o: {
  match: string; color: Color; priv: JsonWebKey; server: RankedServer;
  /** Zum Beginn der Partie: eigener öffentlicher Schlüssel und die Karten zur Prüfsumme (bei Spiegelpartie und
   *  Abwechselnd wählen leer, dann zählt nur die Nonce). */
  pub?: string; setup?: { lo: Loadout; nonce: string };
  saved?: Partial<LogState>; onChange?: (st: LogState) => void;
  /** Züge auf dem eigenen Brett: Jede Signatur bindet die Züge davor. */
  actions: () => Action[];
  /** Halbzug des eigenen Bretts; unter 0: noch keins, der Server schickt dann alles. */
  have?: () => number;
  urgent?: () => boolean;
  /** Antwort mit nachgelieferten Einträgen oder einem Ende; noch bevor die Partie als entschieden gilt. */
  deliver?: (reply: Reply) => Promise<void> | void;
}): RankedLog {
  const { match, color, server } = o;
  const st: LogState = { recs: o.saved?.recs ?? [], sent: o.saved?.sent ?? 0, done: o.saved?.done ?? false, keys: o.saved?.keys, viaServer: o.saved?.viaServer };
  // Schritte bis zum Beginn; alle beliebig wiederholbar, darum nicht gespeichert
  let committed = false, reported = false, bothCommitted = false, cardsSet = false;
  const tried = (step: () => Promise<void>) => step().then(() => true, () => false);
  let flushing = false;
  let refusal: { ply: number; sig: Promise<string> } | null = null;
  let freshAt = -Infinity;
  let serverPly = Infinity; // Stand beim Server: was ab hier liegt, hat er noch nicht angenommen
  let submitAt = -Infinity;
  const changed = () => o.onChange?.({ ...st, recs: [...st.recs] });

  function add(recs: RankedRecord[]) {
    if (!recs.length) return;
    st.recs.push(...recs);
    changed();
    void flush();
  }

  async function seatKeys(fresh = false) {
    for (let i = 0; i < 10; i++) {
      const cached = st.keys?.[other(color)].first ? st.keys : null;
      if (cached && (!fresh || server.now() - freshAt < 500)) return cached;
      const k = await server.keys(match).catch(() => null);
      if (k?.[other(color)].first) {
        freshAt = server.now();
        st.keys = k;
        changed();
        return k;
      }
      await server.sleep(1000); // Gegner hat seinen ersten Schlüssel noch nicht registriert
    }
    return null;
  }

  /** Vorgeschichte zum Signieren und Prüfen: die Züge auf dem Brett. */
  const played = () => o.actions().map(actionKey);
  /** Beim Wählen: die bekannten Schritte. */
  const drafted = () => historyOf(st.recs, 'draft');

  /** `ever`: jeder je registrierte Schlüssel der Seite gilt. Für Nachgeholtes, das vor einem Gerätewechsel signiert wurde. */
  async function check(rec: RankedRecord, before: string[], ever = false) {
    const keys = await seatKeys();
    if (!keys) return false;
    if (await verifyRecord(keys, match, rec, before, ever)) return true;
    const fresh = await seatKeys(true); // Gegner kann das Gerät gewechselt haben
    return !!fresh && verifyRecord(fresh, match, rec, before, ever);
  }

  async function sign(rec: Omit<RankedRecord, 'sig'>, before: string[]) {
    const r = { ...rec, sig: await signText(o.priv, recordText(match, rec, before)) };
    add([r]);
    return r.sig;
  }

  /** Beim Server gilt an dieser Stelle etwas anderes (Gerätewechsel zwischen Senden und Speichern): alles ab dort vergessen. */
  function forget(stale: RankedRecord[]) {
    const keep = (x: RankedRecord) => !stale.some((r) => (r.kind === 'draft') === (x.kind === 'draft') && x.ply >= r.ply);
    st.sent = st.recs.slice(0, st.sent).filter(keep).length;
    st.recs = st.recs.filter(keep);
    refusal = null; // was noch gilt, steht in st.recs
  }

  async function flush(): Promise<void> {
    if (st.done || flushing) return;
    // Noch nie Eingereichtes und alles ab dem Stand des Servers, in Zugreihenfolge
    const batch = st.recs.map((_, i) => i).filter((i) => i >= st.sent || st.recs[i].ply >= serverPly)
      .sort((a, b) => st.recs[a].ply - st.recs[b].ply).slice(0, 60);
    flushing = true;
    submitAt = server.now();
    let done = false;
    let again = false;
    try {
      // Ein Fehlschlag hält das Lebenszeichen nicht auf: der nächste Durchlauf versucht es erneut
      const s = o.setup;
      if (s && !cardsSet && !committed) {
        committed = await tried(async () => {
          await server.register(match, o.pub ?? '');
          await server.commit(match, await commitLoadout(s.lo, s.nonce));
        });
      }
      if (s && !cardsSet && committed && bothCommitted && !reported) {
        reported = await tried(async () => server.report(match, s.lo, s.nonce, await commitLoadout(s.lo, s.nonce)));
      }
      const have = o.have?.() ?? 0;
      const reply = await server.submit(match, batch.map((i) => st.recs[i]), have);
      if (reply.cards) cardsSet = true;
      if (reply.committed && !bothCommitted) { bothCommitted = true; again = !!s && !reported; }
      const included = new Set(batch);
      while (st.sent < st.recs.length && included.has(st.sent)) st.sent++;
      serverPly = reply.ply;
      done = reply.status !== 'active';
      const stale = reply.records.filter((r) => st.recs.some((x) => clashes(r, x)));
      if (stale.length) { forget(stale); again = true; }
      const news = reply.records.filter((r) => (r.kind === 'act' || r.kind === 'draft') && !has(r));
      // Ohne Brett (Beginn oder Wiederherstellen) ist alles neu, das sagt nichts über die Direktverbindung
      if (news.length && have >= 0) st.viaServer = true;
      // Schon Abgelehntes kennt ein neues Gerät nur von hier
      st.recs.push(...reply.records.filter((r) => r.kind === 'nodraw' && !has(r)));
      for (const r of news) if (r.kind === 'draft' && (await checkDraft(r))) st.recs.push(r);
      if (news.length || done || (have < 0 && reply.cards)) await o.deliver?.(reply);
      st.done = done;
      changed();
    } catch {
      return; // nächster Versuch beim nächsten Eintrag oder Lebenszeichen, nicht sofort (sonst Dauerschleife ohne Netz)
    } finally {
      flushing = false;
    }
    if (!st.done && (again || st.recs.length > st.sent)) return flush();
  }

  const has = (r: Pick<RankedRecord, 'kind' | 'ply' | 'by'>) => st.recs.some((x) => x.kind === r.kind && x.ply === r.ply && x.by === r.by);

  const drawClosed = (ply: number) => ply === refusal?.ply || st.recs.some((r) => r.kind === 'nodraw' && r.ply === ply);

  /** Schritte zählen keine Halbzüge: ein Gerätewechsel kann für sie jeden Schlüssel der Seite meinen. */
  const checkDraft = (rec: RankedRecord) => check(rec, drafted(), true);

  return {
    own: (s, a) => sign({ ply: s.ply, kind: 'act', by: byOf(s, a), action: a }, played()),
    ownDraw: (s) => sign({ ply: s.ply, kind: 'draw', by: color }, played()),
    async foreign(s, a, sig) {
      const rec: RankedRecord = { ply: s.ply, kind: 'act', by: byOf(s, a), action: a, sig: sigOf(sig) };
      if (!(await check(rec, played()))) return false;
      add([rec]);
      return true;
    },
    async foreignDraw(s, sig) {
      const rec: RankedRecord = { ply: s.ply, kind: 'draw', by: other(color), sig: sigOf(sig) };
      if (drawClosed(s.ply) || !(await check(rec, played()))) return false;
      add([rec]);
      return true;
    },
    async refuseDraw(s) {
      if (refusal?.ply !== s.ply) {
        const known = st.recs.find((r) => r.kind === 'nodraw' && r.ply === s.ply && r.by === color);
        refusal = { ply: s.ply, sig: known ? Promise.resolve(known.sig) : sign({ ply: s.ply, kind: 'nodraw', by: color }, played()) };
      }
      return refusal.sig;
    },
    async foreignRefusal(s, sig) {
      const rec: RankedRecord = { ply: s.ply, kind: 'nodraw', by: other(color), sig: sigOf(sig) };
      if (!(await check(rec, played()))) return false;
      if (!has(rec)) add([rec]);
      return true;
    },
    drawClosed,
    async catchup(s, actions, sigs) {
      const recs: RankedRecord[] = [];
      const before = played().slice(0, s.ply);
      for (const [i, a] of actions.entries()) {
        const rec: RankedRecord = { ply: s.ply, kind: 'act', by: byOf(s, a), action: a, sig: sigOf(Array.isArray(sigs) ? sigs[i] : '') };
        if (!(await check(rec, before, true))) break;
        recs.push(rec);
        before.push(bodyKey(rec));
        s = play(s, a) ?? s;
      }
      add(recs.filter((r) => !has(r)));
      return recs.length;
    },
    sigs: (from, actions) => actions.map((a, i) =>
      st.recs.find((r) => r.kind === 'act' && r.ply === from + i && r.action && actionKey(r.action) === actionKey(a))?.sig ?? ''),
    async trusted(rec, sigs) {
      const [known, keys] = [await server.acts(match).catch(() => null), await seatKeys(true)];
      if (!known || !keys || rec.actions.length < known.length) return false;
      let s = newGame(rec.start.w.loadout, rec.start.b.loadout, rec.start.p960);
      for (const [i, a] of rec.actions.entries()) {
        const k = known[i];
        const ok = k
          ? k.ply === s.ply && actionKey(k.action) === actionKey(a)
          : await verifyRecord(keys, match, { ply: s.ply, kind: 'act', by: byOf(s, a), action: a, sig: sigOf(Array.isArray(sigs) ? sigs[i] : '') }, rec.actions.slice(0, i).map(actionKey), true);
        const n = ok ? play(s, a) : null;
        if (!n) return false;
        s = n;
      }
      return true;
    },
    draft: (step, move) => sign({ ply: step, kind: 'draft', by: color, step: move }, drafted()),
    async draftForeign(step, move, sig) {
      const rec: RankedRecord = { ply: step, kind: 'draft', by: other(color), step: move, sig: sigOf(sig) };
      if (!(await checkDraft(rec))) return false;
      if (!has(rec)) add([rec]);
      return true;
    },
    draftState: () => replayDraft([], st.recs).state,
    flush,
    beat() { if (server.now() - submitAt >= (st.viaServer || o.urgent?.() ? URGENT_BEAT_MS : BEAT_MS)) void flush(); },
    seatKeys,
  };
}

/** Ungewertete Partie: nichts signieren, alles annehmen, nichts einreichen. */
export const NO_LOG: RankedLog = {
  own: async () => '', ownDraw: async () => '',
  foreign: async () => true, foreignDraw: async () => true,
  refuseDraw: async () => '', foreignRefusal: async () => true, drawClosed: () => false,
  catchup: async (_s, actions) => actions.length,
  sigs: (_f, actions) => actions.map(() => ''),
  trusted: async () => false,
  draft: async () => '', draftForeign: async () => true, draftState: () => replayDraft([]).state,
  flush: async () => {}, beat() {}, seatKeys: async () => null,
};

/** Gewertete Partie, die noch nicht begonnen hat: sie beginnt nur über die Daten des Servers. */
export const startsViaServer = (r: { key?: unknown; done?: boolean; outcome?: unknown; gameId?: string } | null): boolean =>
  !!r?.key && !r.done && !r.outcome && !r.gameId;
