// Edge Function „turn“: gibt kurzlebige Zugangsdaten für Cloudflare TURN aus, ohne Konto. Ablauf: docs/ONLINE.md.
//
// POST {}                    Browser, dessen Direktverbindung gescheitert ist: { iceServers } oder 503.
// POST { sweep: true }       pg_cron (Header x-sweep-secret): Verbrauch prüfen, ab der Grenze widerrufen.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createHandler } from './handler.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

Deno.serve(createHandler({
  env: (name) => Deno.env.get(name),
  fetch,
  async rpc(fn, args) {
    // Die vier Namen stehen ausgeschrieben, damit scripts/schema-check.ts sie live prüft
    const { data, error } = await (
      fn === 'turn_reserve' ? db.rpc('turn_reserve', { p_client: args.p_client })
      : fn === 'turn_store' ? db.rpc('turn_store', { p_username: args.p_username, p_expires: args.p_expires })
      : fn === 'turn_report' ? db.rpc('turn_report', { p_bytes: args.p_bytes })
      : db.rpc('turn_revoked', { p_username: args.p_username })
    );
    if (error) throw error;
    return data;
  },
}));
