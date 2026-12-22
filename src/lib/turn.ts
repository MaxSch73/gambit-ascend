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

/** Reagiert auf Fehler von trystero: holt TURN und ruft `rejoin`, wenn die Direktverbindung gescheitert ist und
 *  `idle` (Raum offen, niemand verbunden). */
export function turnFallback(o: {
  request: () => Promise<IceServer[] | null>;
  idle: () => boolean;
  rejoin: (servers: IceServer[]) => Promise<void>;
}): (err: unknown) => Promise<void> {
  let busy = false;
  let until = 0;
  return async (err) => {
    if ((err as { code?: unknown } | null)?.code !== 'peer-connect-failed' || busy || Date.now() < until || !o.idle()) return;
    busy = true;
    try {
      const servers = await o.request();
      if (!servers || !o.idle()) return;
      until = Date.now() + REUSE_MS;
      await o.rejoin(servers);
    } finally {
      busy = false;
    }
  };
}
