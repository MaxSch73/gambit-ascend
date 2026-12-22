// Zugprotokoll der gewerteten Partie: signierte Züge und Remis-Zustimmungen beider Seiten, die beim Server eingereicht
// werden (src/core/ranked.ts, Edge Function „ranked“). Jeder eigene Zug wird signiert und mit Signatur an den Gegner
// geschickt; Züge des Gegners gelten nur mit gültiger Signatur. Beide reichen alles ein, der Server spielt nach und wertet;
// was diesem Gerät fehlt, kommt mit seiner Antwort zurück.
// Ohne Svelte und ohne Supabase: der Server kommt als Adapter herein (echter in ranked.svelte.ts, Fake in
// tests/rankedLog.test.ts). Ungewertete Partien bekommen NO_LOG, das nichts signiert und alles annimmt.
import { newGame, other, play, type Action, type Color, type Loadout, type State } from '../core/chess.ts';
import { actionKey, recordText, signText, verifyRecord, type RankedRecord, type SeatKeys } from '../core/ranked.ts';
import type { Reply } from '../core/rankedFlow.ts';
import type { MatchRecord } from './protocol.ts';

export interface RankedServer {
  /** Einträge einreichen und Fehlendes abholen; `have`: so weit ist das eigene Brett. */
  submit(match: string, recs: RankedRecord[], have: number): Promise<Reply>;
  /** Öffentliche Schlüssel beider Seiten samt Gerätewechseln. */
  keys(match: string): Promise<Record<Color, SeatKeys>>;
  /** Vom Server schon gespeicherte Züge in Reihenfolge. */
  acts(match: string): Promise<{ ply: number; action: Action }[]>;
  reportSetup(match: string, lo: Record<Color, Loadout>): Promise<void>;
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
  /** Nachgeholte Züge: wie viele vom Anfang gültig signiert sind (nur die werden gemerkt). */
  catchup(s: State, actions: Action[], sigs: unknown): Promise<number>;
  /** Signaturen zu den Aktionen ab Halbzug-Index `from` (für `catchup` und `rrec`). */
  sigs(from: number, actions: Action[]): string[];
  /** Spielstand für ein neues Gerät: passt er zu den Zügen beim Server, und sind die übrigen gültig signiert? */
  trusted(rec: MatchRecord, sigs: unknown): Promise<boolean>;
  /** Karten beider Seiten melden; eingereicht wird erst danach (report_setup nimmt sie nur bis Halbzug 2). */
  setup(lo: Record<Color, Loadout>): void;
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
  saved?: Partial<LogState>; onChange?: (st: LogState) => void;
  /** Halbzug des eigenen Bretts. */
  have?: () => number;
  urgent?: () => boolean;
  /** Antwort mit nachgelieferten Einträgen oder einem Ende; noch bevor die Partie als entschieden gilt. */
  deliver?: (reply: Reply) => Promise<void> | void;
}): RankedLog {
  const { match, color, server } = o;
  const st: LogState = { recs: o.saved?.recs ?? [], sent: o.saved?.sent ?? 0, done: o.saved?.done ?? false, keys: o.saved?.keys, viaServer: o.saved?.viaServer };
  let setupSent: Promise<void> = Promise.resolve();
  let flushing = false;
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

  async function check(rec: RankedRecord) {
    const keys = await seatKeys();
    if (!keys) return false;
    if (await verifyRecord(keys, match, rec)) return true;
    const fresh = await seatKeys(true); // Gegner kann das Gerät gewechselt haben
    return !!fresh && verifyRecord(fresh, match, rec);
  }

  async function sign(rec: Omit<RankedRecord, 'sig'>) {
    const r = { ...rec, sig: await signText(o.priv, recordText(match, rec)) };
    add([r]);
    return r.sig;
  }

  async function flush(): Promise<void> {
    if (st.done || flushing) return;
    // Noch nie Eingereichtes und alles ab dem Stand des Servers, in Zugreihenfolge
    const batch = st.recs.map((_, i) => i).filter((i) => i >= st.sent || st.recs[i].ply >= serverPly)
      .sort((a, b) => st.recs[a].ply - st.recs[b].ply).slice(0, 60);
    flushing = true;
    submitAt = server.now();
    let done = false;
    try {
      await setupSent;
      const reply = await server.submit(match, batch.map((i) => st.recs[i]), o.have?.() ?? 0);
      const included = new Set(batch);
      while (st.sent < st.recs.length && included.has(st.sent)) st.sent++;
      serverPly = reply.ply;
      done = reply.status !== 'active';
      const news = reply.records.filter((r) => r.kind === 'act' && !st.recs.some((x) => x.kind === 'act' && x.ply === r.ply && x.by === r.by));
      if (news.length) st.viaServer = true;
      if (news.length || done) await o.deliver?.(reply);
      st.done = done;
      changed();
    } catch {
      return; // nächster Versuch beim nächsten Eintrag oder Lebenszeichen, nicht sofort (sonst Dauerschleife ohne Netz)
    } finally {
      flushing = false;
    }
    if (!st.done && st.recs.length > st.sent) return flush();
  }

  return {
    own: (s, a) => sign({ ply: s.ply, kind: 'act', by: byOf(s, a), action: a }),
    ownDraw: (s) => sign({ ply: s.ply, kind: 'draw', by: color }),
    async foreign(s, a, sig) {
      const rec: RankedRecord = { ply: s.ply, kind: 'act', by: byOf(s, a), action: a, sig: sigOf(sig) };
      if (!(await check(rec))) return false;
      add([rec]);
      return true;
    },
    async foreignDraw(s, sig) {
      const rec: RankedRecord = { ply: s.ply, kind: 'draw', by: other(color), sig: sigOf(sig) };
      if (!(await check(rec))) return false;
      add([rec]);
      return true;
    },
    async catchup(s, actions, sigs) {
      const recs: RankedRecord[] = [];
      for (const [i, a] of actions.entries()) {
        const rec: RankedRecord = { ply: s.ply, kind: 'act', by: byOf(s, a), action: a, sig: sigOf(Array.isArray(sigs) ? sigs[i] : '') };
        if (!(await check(rec))) break;
        recs.push(rec);
        s = play(s, a) ?? s;
      }
      add(recs);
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
          : await verifyRecord(keys, match, { ply: s.ply, kind: 'act', by: byOf(s, a), action: a, sig: sigOf(Array.isArray(sigs) ? sigs[i] : '') });
        const n = ok ? play(s, a) : null;
        if (!n) return false;
        s = n;
      }
      return true;
    },
    setup(lo) { setupSent = server.reportSetup(match, lo).catch(() => {}); },
    flush,
    beat() { if (server.now() - submitAt >= (st.viaServer || o.urgent?.() ? URGENT_BEAT_MS : BEAT_MS)) void flush(); },
    seatKeys,
  };
}

/** Ungewertete Partie: nichts signieren, alles annehmen, nichts einreichen. */
export const NO_LOG: RankedLog = {
  own: async () => '', ownDraw: async () => '',
  foreign: async () => true, foreignDraw: async () => true,
  catchup: async (_s, actions) => actions.length,
  sigs: (_f, actions) => actions.map(() => ''),
  trusted: async () => false,
  setup() {}, flush: async () => {}, beat() {}, seatKeys: async () => null,
};
