// TURN-Ausweg für Online-Partien: erst nach gescheiterter Direktverbindung kurzlebige Zugangsdaten von der Edge Function
// „turn“ holen (supabase/functions/turn; dort stehen die Grenzen). Gibt sie nichts aus, bleibt alles wie ohne TURN.
// Ohne Svelte (ADR 0002); das Umschalten der Verbindung macht net.ts.

export type IceServer = { urls: string | string[]; username?: string; credential?: string };

const SUPABASE_URL = (import.meta.env?.VITE_SUPABASE_URL as string | undefined) ?? '';
const SUPABASE_KEY = (import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';
/** So lange gilt ein Abruf; die Zugangsdaten selbst gelten 2 h. */
const REUSE_MS = 90 * 60_000;

export async function fetchTurn(url = SUPABASE_URL, key = SUPABASE_KEY, f: typeof fetch = fetch): Promise<IceServer[] | null> {
  if (!url || !key) return null;
  try {
    const res = await f(url + '/functions/v1/turn', {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const list = (await res.json())?.iceServers;
    const turn = Array.isArray(list) ? (list as IceServer[]).filter((s) => s?.username && s.credential) : [];
    return turn.length ? turn : null;
  } catch {
    return null;
  }
}

/** So lange steht höchstens die Wartemeldung (Text errRelayTrying), dann gilt der Fehler. */
export const RELAY_WAIT_MS = 2 * 60_000;

const codeOf = (err: unknown) => (err as { code?: unknown } | null)?.code;

/** Fehler von trystero filtern: Scheitert die Direktverbindung und ist der Raum offen und leer (`idle`), holt es TURN
 *  und ruft `rejoin`. Mit Zugangsdaten meldet es bis dahin nur `relay-trying`; gibt es kein TURN oder steht nach `waitMs` keine
 *  Verbindung, folgt der ursprüngliche Fehler. */
export function turnFallback(o: {
  request: () => Promise<IceServer[] | null>;
  idle: () => boolean;
  rejoin: (servers: IceServer[]) => Promise<void>;
  report: (err: unknown) => void;
  waitMs?: number;
}) {
  let trying = false;
  let until = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    trying = false;
    clearTimeout(timer);
  };
  async function attempt(err: unknown) {
    trying = true;
    try {
      const servers = await o.request();
      if (!o.idle()) return stop();
      if (!servers) throw err;
      if (trying) o.report({ code: 'relay-trying' });
      until = Date.now() + REUSE_MS;
      await o.rejoin(servers);
      if (!trying) return;
      timer = setTimeout(() => {
        stop();
        if (o.idle()) o.report(err);
      }, o.waitMs ?? RELAY_WAIT_MS);
    } catch {
      stop();
      if (o.idle()) o.report(err);
    }
  }
  return {
    error(err: unknown) {
      const code = codeOf(err);
      // Während des Versuchs sind weitere Fehlschläge erwartbar (die Gegenseite wechselt vielleicht erst noch)
      if (trying && (code === 'peer-connect-failed' || code === 'handshake-failed')) return;
      if (code === 'peer-connect-failed' && Date.now() >= until && o.idle()) void attempt(err);
      else o.report(err);
    },
    /** Ein Peer ist da, oder der Raum wird verlassen. */
    stop,
  };
}
