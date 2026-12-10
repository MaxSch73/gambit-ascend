// Anonyme Zähler (Spec #17): ein Ereignis mit grobem Schlüssel, ohne Kennung, ohne Bibliothek, ohne Cookies.
// Rein und mit eingespeistem fetch/Datum/Speicher testbar (tests/counter.test.ts). Gegenstück: RPC count_event in supabase/schema.sql.

/** Wiederkehr-Meldung: hier abschalten, falls die rechtliche Prüfung (#28) dagegen spricht. */
export const REPORT_RETURN = true;

export const EVENTS = ['game_start', 'game_end', 'game_abort', 'error', 'return_visit'] as const;
export type CounterEvent = (typeof EVENTS)[number];
export type GameMode = 'local' | 'bot' | 'online' | 'ranked';
export type GameEvent = 'game_start' | 'game_end' | 'game_abort';

const GAME_KEY = /^(local|bot|online|ranked)\/(mirror|draft|free)$/;
const LAST_WEEK_KEY = 's27:lastWeek';
const MAX_MSG = 48;

export interface CounterConfig {
  url: string;
  key: string;
  fetch?: typeof globalThis.fetch;
  /** Fehler pro Sitzung (Instanz). */
  maxErrors?: number;
  storage?: { get(k: string): string | null; set(k: string, v: string): void };
  now?: () => Date;
  reportReturn?: boolean;
}

/** Grober Fehlertyp: Name (nur Bezeichner) plus gekürzte Nachricht ohne URLs, Adressen, Anführungsstriche, langer Kennungen und Zahlen. */
export function cleanError(name: string, message: string): string {
  const n = /^[A-Za-z]{1,30}$/.test(name) ? name : 'Error';
  const m = message
    .replace(/\S+:\/\/\S+/g, '')
    .replace(/\S+@\S+/g, '')
    .replace(/(["'`])[^"'`]*\1/g, '')
    .replace(/[A-Za-z0-9_-]{20,}/g, '?')
    .replace(/\d+/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_MSG)
    .trim();
  return m ? `${n}: ${m}` : n;
}

/** ISO-Kalenderwoche (UTC), z. B. „2026-W50“. */
export function isoWeek(d: Date): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7)); // Donnerstag der Woche
  const week = Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Erster Besuch in einer neuen Woche, nachdem man schon einmal da war. */
export const isReturnVisit = (last: string | null, now: string): boolean => !!last && /^\d{4}-W\d\d$/.test(last) && last !== now;

const localStore = {
  get: (k: string) => { try { return globalThis.localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { globalThis.localStorage.setItem(k, v); } catch { /* ohne Speicher keine Wiederkehr */ } },
};

export function createCounter(cfg: CounterConfig) {
  const f = cfg.fetch ?? globalThis.fetch?.bind(globalThis);
  const seen = new Set<string>();
  const send = (event: CounterEvent, key = ''): void => {
    if (!cfg.url || !cfg.key || !f || !EVENTS.includes(event)) return;
    if ((event === 'game_start' || event === 'game_end' || event === 'game_abort') && !GAME_KEY.test(key)) return;
    try {
      void Promise.resolve(f(`${cfg.url}/rest/v1/rpc/count_event`, {
        method: 'POST', keepalive: true, credentials: 'omit',
        body: JSON.stringify({ p_event: event, p_key: key }),
        headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}`, 'Content-Type': 'application/json' },
      })).catch(() => {});
    } catch { /* Zählen stört nie das Spiel */ }
  };
  return {
    send,
    /** Unbehandelten Fehler zählen: gedrosselt, gleiche Typen nur einmal je Sitzung. */
    error(name: string, message: string): void {
      const key = cleanError(name, message);
      if (seen.has(key) || seen.size >= (cfg.maxErrors ?? 5)) return;
      seen.add(key);
      send('error', key);
    },
    /** Beim Start aufrufen: merkt die Woche und meldet höchstens einmal pro Woche die Wiederkehr. */
    visit(): void {
      if (!(cfg.reportReturn ?? REPORT_RETURN)) return;
      const store = cfg.storage ?? localStore;
      const week = isoWeek((cfg.now ?? (() => new Date()))());
      const last = store.get(LAST_WEEK_KEY);
      if (last === week) return;
      store.set(LAST_WEEK_KEY, week);
      if (isReturnVisit(last, week)) send('return_visit');
    },
  };
}

// ---------- Partieverlauf -> Ereignisse ----------
/** Was von der aktuellen Partie sichtbar ist (null: keine Partie). */
export interface Snap { mode: GameMode; format: 'mirror' | 'draft' | 'free'; ply: number; over: boolean }
export interface Live { mode: GameMode; format: Snap['format']; moved: boolean; ended: boolean }
export type Tracked = [GameEvent, string];

/** Pure Zustandsmaschine: aus dem Vorzustand und dem neuen Schnappschuss die zu meldenden Ereignisse.
 *  Eine Partie ohne Zug gilt beim Neustart als dieselbe; Wiederaufnahme (Halbzug > 0) zählt keinen Start. */
export function trackGame(prev: Live | null, s: Snap | null): { live: Live | null; events: Tracked[] } {
  const events: Tracked[] = [];
  let live = prev;
  if (prev && (!s || (s.ply === 0 && !s.over && (prev.moved || prev.ended)))) {
    if (!prev.ended) events.push(['game_abort', `${prev.mode}/${prev.format}`]);
    live = null;
  }
  if (!s) return { live: null, events };
  if (!live) {
    live = { mode: s.mode, format: s.format, moved: s.ply > 0, ended: s.over };
    if (s.ply === 0 && !s.over) events.push(['game_start', `${s.mode}/${s.format}`]);
  } else if (!live.ended) {
    live = { ...live, moved: live.moved || s.ply > 0 };
    if (s.over) {
      live.ended = true;
      events.push(['game_end', `${live.mode}/${live.format}`]);
    }
  }
  return { live, events };
}
