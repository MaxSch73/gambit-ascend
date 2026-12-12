// Anonyme Zähler (Spec #17): ein Ereignis mit grobem Schlüssel, ohne Kennung, ohne Bibliothek, ohne Cookies.
// Rein und mit eingespeistem fetch/Datum/Speicher testbar (tests/counter.test.ts). Gegenstück: RPC count_event in supabase/schema.sql.

/**
 * Wiederkehr-Meldung: bleibt aus (#28, 12. Dezember 2026). Sie legt die Besuchswoche im Browser-Speicher ab; das ist für das Spiel
 * nicht nötig und bräuchte nach § 165 Abs. 3 TKG 2021 eine Einwilligung (Banner). Einschalten nur zusammen mit Einwilligung und
 * angepasstem Datenschutztext (datenschutz.html, privacy.html: Abschnitt „Anonyme Zähler“).
 */
export const REPORT_RETURN = false;

export const EVENTS = ['game_start', 'game_end', 'game_abort', 'error', 'return_visit'] as const;
export type CounterEvent = (typeof EVENTS)[number];
export type GameMode = 'local' | 'bot' | 'online' | 'ranked';
export type GameEvent = 'game_start' | 'game_end' | 'game_abort';

const GAME_KEY = /^(local|bot|online|ranked)\/(mirror|draft|free)$/;
const VISITS_KEY = 's27:visits'; // "<Woche>:<Besuche>", Besuche zählen bis 2
const SEEN_KEY = 's27:visitSeen'; // je Sitzung (Browser-Tab), damit Neuladen nicht zählt
const MAX_MSG = 48;

export interface CounterConfig {
  url: string;
  key: string;
  fetch?: typeof globalThis.fetch;
  /** Fehler pro Sitzung (Instanz). */
  maxErrors?: number;
  storage?: { get(k: string): string | null; set(k: string, v: string): void };
  /** Sitzungsspeicher (sessionStorage): ein Besuch zählt höchstens einmal je Sitzung. */
  session?: { get(k: string): string | null; set(k: string, v: string): void };
  now?: () => Date;
  reportReturn?: boolean;
}

/** Grober Fehlertyp: Name (nur Bezeichner) plus gekürzte Nachricht ohne URLs, Adressen, Anführungsstriche, langer Kennungen und Zahlen. */
export function cleanError(name: string, message: string): string {
  const n = /^[A-Za-z]{1,30}$/.test(name) ? name : 'Error';
  const m = message
    .replace(/\S+:\/\/\S+/g, '')
    .replace(/\S+@\S+/g, '')
    .replace(/\S*[\\/]\S*|\bwww\.\S+/gi, '') // Pfade und Adressen ohne Schema
    .replace(/(["'`])[^"'`]*\1|„[^“”"]*[“”"]|[«‹][^»›]*[»›]|[‚‘“”][^‘’“”]*[‘’“”]/g, '') // Inhalt in Anführungszeichen
    .replace(/["'`„“”‚‘’«»‹›].*$/, '') // übrig gebliebenes (unpaariges) Zeichen: Rest weg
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

/** Besuche in der laufenden Woche nach dem Merker „<Woche>:<n>“ (0 bei neuer Woche oder kaputtem Merker). */
export const visitsThisWeek = (stored: string | null, week: string): number => {
  const m = /^(\d{4}-W\d\d):([12])$/.exec(stored ?? '');
  return m && m[1] === week ? Number(m[2]) : 0;
};

const webStore = (which: 'localStorage' | 'sessionStorage') => ({
  get: (k: string) => { try { return globalThis[which].getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { globalThis[which].setItem(k, v); } catch { /* ohne Speicher keine Wiederkehr */ } },
});

/**
 * Zählen nur auf der echten Seite: nicht auf dem eigenen Rechner (Entwicklung, `vite preview`, Smoke-Test im Deploy) und nicht
 * mit `?net=local` (Online-Test in zwei Tabs). Sonst zählt jeder Deploy seine Testpartien mit.
 */
export function countingAllowed(hostname: string, search: string): boolean {
  if (/^(localhost|127(\.\d+){3}|\[::1\]|::1|0\.0\.0\.0)$/.test(hostname) || hostname.endsWith('.localhost')) return false;
  return new URLSearchParams(search).get('net') !== 'local';
}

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
    /** Beim Start aufrufen: meldet höchstens einmal pro Kalenderwoche den zweiten Besuch (Sitzung). Ohne Projekt oder abgeschaltet: nichts gemerkt. */
    visit(): void {
      if (!cfg.url || !cfg.key || !(cfg.reportReturn ?? REPORT_RETURN)) return;
      const session = cfg.session ?? webStore('sessionStorage');
      if (session.get(SEEN_KEY)) return;
      session.set(SEEN_KEY, '1');
      const store = cfg.storage ?? webStore('localStorage');
      const week = isoWeek((cfg.now ?? (() => new Date()))());
      const n = visitsThisWeek(store.get(VISITS_KEY), week);
      if (n >= 2) return;
      store.set(VISITS_KEY, `${week}:${n + 1}`);
      if (n === 1) send('return_visit');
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
