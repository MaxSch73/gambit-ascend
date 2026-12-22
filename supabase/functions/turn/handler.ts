// Logik der Edge Function „turn“ (index.ts verdrahtet sie mit Deno und Supabase). Ohne Deno-Globals: tests/turn.test.ts.
// Grundsatz: im Zweifel keine Zugangsdaten. Zähler, Tagesobergrenze und Monatsgrenze stehen in supabase/schema.sql.

export type Deps = {
  env(name: string): string | undefined;
  rpc(fn: string, args: Record<string, unknown>): Promise<unknown>;
  fetch: typeof fetch;
};

const TTL_S = 2 * 3600;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

type IceServer = { urls: string[]; username: string; credential: string };

export function createHandler({ env, rpc, fetch }: Deps) {
  const timeout = () => AbortSignal.timeout(8000);
  const turnApi = (path: string, body?: string) =>
    fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env('TURN_KEY_ID')}/credentials/${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env('TURN_KEY_API_TOKEN')}`, 'Content-Type': 'application/json' },
      body,
      signal: timeout(),
    });

  /** Widerruf; scheitert er, bleibt der Eintrag offen und der nächste Minutenlauf versucht es wieder. */
  async function revoke(username: string) {
    try {
      const res = await turnApi(encodeURIComponent(username) + '/revoke');
      if (res.ok) await rpc('turn_revoked', { p_username: username });
      else console.error('turn: Widerruf gescheitert', res.status);
    } catch (e) {
      console.error('turn: Widerruf gescheitert', e);
    }
  }

  /** Ausgelieferte TURN-Bytes des ganzen Kontos in den letzten 31 Tagen (deckt jeden Abrechnungsmonat); null = unbekannt. */
  async function usage(): Promise<number | null> {
    const account = env('CF_ACCOUNT_ID'), token = env('CF_ANALYTICS_TOKEN');
    if (!account || !token) return null;
    const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
    const query = `query { viewer { accounts(filter: { accountTag: ${JSON.stringify(account)} }) {
      callsTurnUsageAdaptiveGroups(limit: 1, filter: { date_geq: "${day(30)}", date_leq: "${day(0)}" }) { sum { egressBytes } } } } }`;
    try {
      const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
        signal: timeout(),
      });
      const body = res.ok ? await res.json() : null;
      const groups = body?.data?.viewer?.accounts?.[0]?.callsTurnUsageAdaptiveGroups;
      if (body?.errors?.length || !Array.isArray(groups)) throw new Error(`Antwort ${res.status}: ${JSON.stringify(body?.errors)}`);
      let total = 0;
      for (const g of groups) {
        const bytes = g?.sum?.egressBytes;
        if (!Number.isSafeInteger(bytes) || bytes < 0) throw new Error('egressBytes fehlt');
        total += bytes;
      }
      return total;
    } catch (e) {
      console.error('turn: Verbrauch nicht abrufbar', e);
      return null;
    }
  }

  async function sweep() {
    const due = (await rpc('turn_report', { p_bytes: await usage() })) as string[] | null;
    await Promise.all((due ?? []).map(revoke));
  }

  /** Kennung für die Obergrenze je Anschluss: HMAC aus Tag und IP, die IP selbst wird nirgends gespeichert. */
  async function clientId(req: Request): Promise<string> {
    const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '';
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(env('SUPABASE_SERVICE_ROLE_KEY') ?? ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const mac = await crypto.subtle.sign('HMAC', key, enc.encode(new Date().toISOString().slice(0, 10) + '|' + ip));
    return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function issue(req: Request): Promise<Response> {
    if (['TURN_KEY_ID', 'TURN_KEY_API_TOKEN', 'CF_ACCOUNT_ID', 'CF_ANALYTICS_TOKEN'].some((k) => !env(k))) return json({ error: 'off' }, 503);
    // Zählt vor dem Abruf, damit gleichzeitige Anfragen die Obergrenze nicht überholen
    const why = await rpc('turn_reserve', { p_client: await clientId(req) });
    if (why !== 'ok') return json({ error: why ?? 'off' }, 503);
    const res = await turnApi('generate-ice-servers', JSON.stringify({ ttl: TTL_S }));
    const list: any[] = res.ok ? ((await res.json())?.iceServers ?? []) : [];
    const iceServers: IceServer[] = list
      .filter((s) => typeof s?.username === 'string' && typeof s.credential === 'string')
      // Port 53 sperren Browser, der Versuch kostet nur Zeit
      .map((s) => ({ urls: [s.urls].flat().filter((u: string) => !/:53(\?|$)/.test(u)), username: s.username, credential: s.credential }));
    if (!iceServers.length) {
      console.error('turn: keine Zugangsdaten von Cloudflare', res.status);
      return json({ error: 'upstream' }, 503);
    }
    const expires = new Date(Date.now() + (TTL_S + 60) * 1000).toISOString();
    const stillOpen: boolean[] = [];
    for (const s of iceServers) stillOpen.push((await rpc('turn_store', { p_username: s.username, p_expires: expires })) === true);
    if (stillOpen.every(Boolean)) return json({ iceServers });
    // Inzwischen gesperrt
    await Promise.all(iceServers.map((s) => revoke(s.username)));
    return json({ error: 'off' }, 503);
  }

  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    if (req.method !== 'POST') return json({ error: 'method' }, 405);
    try {
      const body = await req.json().catch(() => null);
      if (body?.sweep !== true) return await issue(req);
      const secret = env('SWEEP_SECRET');
      if (!secret || req.headers.get('x-sweep-secret') !== secret) return json({ error: 'auth' }, 401);
      await sweep();
      return json({ ok: true });
    } catch (e) {
      console.error('turn', e);
      return json({ error: 'server' }, 500);
    }
  };
}
