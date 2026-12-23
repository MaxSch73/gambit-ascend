// Logik der Edge Function „ranked“ (index.ts verdrahtet sie mit Deno und Supabase). Ohne Deno-Globals: tests/rankedHandler.test.ts.
// Ohne Import aus _shared: den Ordner gibt es erst nach scripts/sync-functions.ts. `Cursor` ist MatchCursor aus rankedFlow.ts.

export type Deps<Cursor> = {
  env(name: string): string | undefined;
  /** Konto zum JWT, sonst null. */
  userId(jwt: string): Promise<string | null>;
  submit(uid: string, match: string, records: unknown, have: number): Promise<object | null>;
  sweep(after: Cursor | null): Promise<{ settled: number; failed: { id: string; error: unknown }[]; next: Cursor | null }>;
  /** Rest des Sweeps in einem weiteren Aufruf, ohne auf ihn zu warten. */
  continueSweep(secret: string, after: Cursor): void;
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export function createHandler<Cursor>({ env, userId, submit, sweep, continueSweep }: Deps<Cursor>) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    if (req.method !== 'POST') return json({ error: 'method' }, 405);
    const body: { match?: unknown; records?: unknown; have?: unknown; sweep?: unknown; after?: Cursor } | null =
      await req.json().catch(() => null);
    if (!body || typeof body !== 'object') return json({ error: 'json' }, 400);

    try {
      if (body.sweep === true) {
        const secret = env('SWEEP_SECRET');
        if (!secret || req.headers.get('x-sweep-secret') !== secret) return json({ error: 'auth' }, 401);
        const run = await sweep(body.after ?? null); // after kommt nur mit dem Geheimnis herein
        for (const f of run.failed) console.error('sweep', f.id, f.error);
        if (run.next) continueSweep(secret, run.next);
        return json({ settled: run.settled, failed: run.failed.length });
      }

      const uid = await userId((req.headers.get('Authorization') ?? '').replace(/^Bearer /, ''));
      if (!uid) return json({ error: 'auth' }, 401);
      if (typeof body.match !== 'string' || !UUID.test(body.match)) return json({ error: 'match' }, 400);

      // Unter 0: Der Aufrufer hat noch kein Brett und bekommt alles
      const have = Number.isInteger(body.have) ? Math.max(-1, body.have as number) : 0;
      const reply = await submit(uid, body.match, body.records, have);
      return reply ? json(reply) : json({ error: 'match' }, 404);
    } catch (e) {
      console.error(e);
      return json({ error: 'server' }, 500);
    }
  };
}
