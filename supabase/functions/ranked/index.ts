// Edge Function „ranked“: nimmt signierte Züge gewerteter Partien an und wertet sie mit derselben Spiellogik
// wie der Browser (Kopie in ../_shared, erzeugt von `npm run fn:deploy`). Ablauf: docs/ONLINE.md.
//
// POST { match, records, have }  Spieler (Authorization: Bearer <JWT>): Züge einreichen, Lebenszeichen; Antwort: Urteil und
//                                die Züge der Gegenseite ab Halbzug `have` (-1: alle beider Seiten).
// POST { sweep: true }      pg_cron (Header x-sweep-secret): alle laufenden Partien auf Zeit/Abwesenheit prüfen;
//                           bei vielen ruft sich die Function mit `after` selbst für den Rest auf.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { submit, sweep, type MatchCursor } from '../_shared/core/rankedFlow.ts';
import { supabaseDb, userId } from './db.ts';
import { createHandler } from './handler.ts';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const db = supabaseDb(client);

/** Rest des Sweeps in einem weiteren Aufruf, mit frischer Laufzeit. */
async function continueSweep(secret: string, after: MatchCursor) {
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/ranked`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-sweep-secret': secret },
    body: JSON.stringify({ sweep: true, after }),
  });
  if (!res.ok) throw new Error(`sweep: ${res.status}`);
}

Deno.serve(createHandler<MatchCursor>({
  env: (name) => Deno.env.get(name),
  userId: (jwt) => userId(client, jwt),
  submit: (uid, match, records, have) => submit(db, uid, match, records, Date.now(), have),
  sweep: (after) => sweep(db, Date.now(), after),
  continueSweep: (secret, after) => EdgeRuntime.waitUntil(continueSweep(secret, after).catch(console.error)),
}));
