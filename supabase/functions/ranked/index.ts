// Edge Function „ranked“: nimmt signierte Züge gewerteter Partien an und wertet sie mit derselben Spiellogik
// wie der Browser (Kopie in ../_shared, erzeugt von `npm run fn:deploy`). Ablauf: docs/ONLINE.md.
//
// POST { match, records, have }  Spieler (Authorization: Bearer <JWT>): Züge einreichen, Lebenszeichen; Antwort: Urteil und
//                                die Züge der Gegenseite ab Halbzug `have`.
// POST { sweep: true }      pg_cron (Header x-sweep-secret): alle laufenden Partien auf Zeit/Abwesenheit prüfen;
//                           bei vielen ruft sich die Function mit `after` selbst für den Rest auf.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { submit, sweep, type MatchCursor } from '../_shared/core/rankedFlow.ts';
import { supabaseDb, userId } from './db.ts';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const db = supabaseDb(client);
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

/** Rest des Sweeps in einem weiteren Aufruf, mit frischer Laufzeit. */
async function continueSweep(secret: string, after: MatchCursor) {
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/ranked`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-sweep-secret': secret },
    body: JSON.stringify({ sweep: true, after }),
  });
  if (!res.ok) throw new Error(`sweep: ${res.status}`);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  let body: { match?: unknown; records?: unknown; have?: unknown; sweep?: unknown; after?: MatchCursor };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'json' }, 400);
  }

  try {
    if (body.sweep === true) {
      const secret = Deno.env.get('SWEEP_SECRET');
      if (!secret || req.headers.get('x-sweep-secret') !== secret) return json({ error: 'auth' }, 401);
      const run = await sweep(db, Date.now(), body.after ?? null); // after kommt nur mit dem Geheimnis herein
      for (const f of run.failed) console.error('sweep', f.id, f.error);
      if (run.next) EdgeRuntime.waitUntil(continueSweep(secret, run.next).catch(console.error));
      return json({ settled: run.settled, failed: run.failed.length });
    }

    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    const uid = await userId(client, jwt);
    if (!uid) return json({ error: 'auth' }, 401);
    if (typeof body.match !== 'string' || !/^[0-9a-f-]{36}$/.test(body.match)) return json({ error: 'match' }, 400);

    const have = Number.isInteger(body.have) && (body.have as number) > 0 ? (body.have as number) : 0;
    const reply = await submit(db, uid, body.match, body.records, Date.now(), have);
    return reply ? json(reply) : json({ error: 'match' }, 404);
  } catch (e) {
    console.error(e);
    return json({ error: 'server' }, 500);
  }
});
