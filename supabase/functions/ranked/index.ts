// Edge Function „ranked“: nimmt signierte Züge gewerteter Partien an und wertet sie mit derselben Spiellogik
// wie der Browser (Kopie in ../_shared, erzeugt von `npm run fn:deploy`). Ablauf: docs/ONLINE.md.
//
// POST { match, records }  Spieler (Authorization: Bearer <JWT>): Züge einreichen, Lebenszeichen, Urteil.
// POST { sweep: true }      pg_cron (Header x-sweep-secret): alle laufenden Partien auf Zeit/Abwesenheit prüfen.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { sanitizeLoadout, type Color } from '../_shared/core/chess.ts';
import { rateGame, type Glicko } from '../_shared/core/glicko.ts';
import { actionKey, judge, parseRecord, parseSeatKeys, verifyRecord, type RankedRecord } from '../_shared/core/ranked.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const MATCH_COLS = 'id, white, black, status, tc, created_at, key_w, key_b, keys_w, keys_b, loadout_w, loadout_b, seen_w, seen_b, equivocated';
type MatchRow = {
  id: string; white: string | null; black: string | null; status: string; tc: string; created_at: string;
  key_w: string | null; key_b: string | null; keys_w: unknown; keys_b: unknown; loadout_w: unknown; loadout_b: unknown;
  seen_w: string | null; seen_b: string | null; equivocated: Color | null;
};
type StoredRecord = { ply: number; kind: string; by: Color; action: unknown; at: string };
const ms = (t: string | null) => (t ? Date.parse(t) : null);

/** Partie nachspielen und, falls entschieden, werten. Gibt den neuen Status zurück. */
async function settle(m: MatchRow): Promise<{ status: string; ply?: number }> {
  if (m.status !== 'active') return { status: m.status };
  if (!m.loadout_w || !m.loadout_b) {
    // Ohne übereinstimmende Karten beider Seiten keine Wertung; hängende Partien räumt finalize_stale() ab.
    return { status: m.status };
  }
  const { data } = await db.from('match_records').select('ply, kind, by, action, at').eq('match_id', m.id);
  const rows = (data ?? []) as StoredRecord[];
  const acts = rows.flatMap((r) => {
    const p = r.kind === 'act' ? parseRecord({ ...r, sig: '' }) : null;
    return p?.action ? [{ ply: p.ply, by: p.by, action: p.action, at: Date.parse(r.at) }] : [];
  });
  const draws = rows.filter((r) => r.kind === 'draw').map((r) => ({ ply: r.ply, by: r.by }));
  const v = judge({
    lo: { w: sanitizeLoadout(m.loadout_w), b: sanitizeLoadout(m.loadout_b) },
    acts, draws, equivocated: m.equivocated, tc: m.tc,
    startedAt: Date.parse(m.created_at), now: Date.now(),
    seen: { w: ms(m.seen_w), b: ms(m.seen_b) },
  });
  if (v.result === null) return { status: 'active', ply: v.ply };
  if (v.result === 'abort') {
    await db.from('matches').update({ status: 'abandoned', finished_at: new Date().toISOString() }).eq('id', m.id).eq('status', 'active');
    return { status: 'abandoned' };
  }
  // Neue Werte hier rechnen (gleiches Modul wie im Browser); die Datenbank verbucht nur und wendet Anti-Farming an.
  // Optimistisch: apply_result prüft unter Sperre, dass sich die Partienzahl seit dem Lesen nicht geändert hat (40001),
  // dann neu lesen und rechnen. ponytail: 4 Versuche, danach Fehler; der nächste Sweep versucht die Partie erneut.
  for (let attempt = 0; ; attempt++) {
    const { data: ps } = await db.from('profiles').select('id, rating, rd, vol, games').in('id', [m.white, m.black].filter((x): x is string => !!x));
    const prof = (id: string | null): Glicko | null => {
      const p = ps?.find((x) => x.id === id);
      return p ? { rating: p.rating, rd: p.rd, vol: p.vol, games: p.games } : null;
    };
    const pw = prof(m.white), pb = prof(m.black);
    if (!pw || !pb) {
      // Ein Konto wurde gelöscht: wie bisher keine Wertung, die Datenbank schließt die Partie ab.
      await db.from('matches').update({ status: 'abandoned', finished_at: new Date().toISOString() }).eq('id', m.id).eq('status', 'active');
      return { status: 'abandoned' };
    }
    const n = rateGame(pw, pb, v.result);
    const { error } = await db.rpc('apply_result', {
      p_match: m.id, p_res: v.result,
      p_rating_w: Math.round(n.w.rating), p_rd_w: n.w.rd, p_vol_w: n.w.vol, p_games_w: pw.games,
      p_rating_b: Math.round(n.b.rating), p_rd_b: n.b.rd, p_vol_b: n.b.vol, p_games_b: pb.games,
    });
    if (!error) break;
    if (error.code !== '40001' || attempt >= 3) throw error;
  }
  return { status: 'done' };
}

/** Signaturen prüfen, neue Einträge speichern, Doppel-Signaturen erkennen. */
async function store(m: MatchRow, raw: unknown[]): Promise<void> {
  const { data } = await db.from('match_records').select('ply, kind, by, action').eq('match_id', m.id);
  const keys = { w: parseSeatKeys(m.key_w, m.keys_w), b: parseSeatKeys(m.key_b, m.keys_b) };
  const known = new Map((data ?? []).map((r) => [`${r.ply}|${r.kind}|${r.by}`, r]));
  const fresh: Record<string, unknown>[] = [];
  for (const x of raw.slice(0, 60)) {
    const r: RankedRecord | null = parseRecord(x);
    if (!r) continue;
    if (!(await verifyRecord(keys, m.id, r))) continue; // Schlüssel je Halbzug, siehe keyForPly
    const id = `${r.ply}|${r.kind}|${r.by}`;
    const old = known.get(id);
    if (old) {
      const prev = r.kind === 'act' ? parseRecord({ ...old, sig: '' }) : null;
      if (r.action && prev?.action && actionKey(prev.action) !== actionKey(r.action) && !m.equivocated) {
        m.equivocated = r.by; // zwei gültig signierte, verschiedene Züge für denselben Halbzug
        await db.from('matches').update({ equivocated: r.by }).eq('id', m.id);
      }
      continue;
    }
    known.set(id, { ply: r.ply, kind: r.kind, by: r.by, action: r.action ?? null });
    fresh.push({ match_id: m.id, ply: r.ply, kind: r.kind, by: r.by, action: r.action ?? null, sig: r.sig });
  }
  if (!fresh.length) return;
  await db.from('match_records').upsert(fresh, { onConflict: 'match_id,ply,kind,by', ignoreDuplicates: true });
  // Gleichzeitige Einreichung desselben Halbzugs: Hat eine andere Anfrage vorher einen anderen Zug gespeichert,
  // ist das ebenfalls eine Doppel-Signatur.
  const { data: now } = await db.from('match_records').select('ply, kind, by, action').eq('match_id', m.id).eq('kind', 'act');
  for (const f of fresh) {
    if (f.kind !== 'act' || m.equivocated) continue;
    const stored = (now ?? []).find((r) => r.ply === f.ply && r.by === f.by);
    const a = stored ? parseRecord({ ...stored, sig: '' })?.action : undefined;
    const b = parseRecord({ ...f, sig: '' })?.action;
    if (a && b && actionKey(a) !== actionKey(b)) {
      m.equivocated = f.by as Color;
      await db.from('matches').update({ equivocated: f.by }).eq('id', m.id);
    }
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  let body: { match?: unknown; records?: unknown; sweep?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'json' }, 400);
  }

  try {
    if (body.sweep === true) {
      const secret = Deno.env.get('SWEEP_SECRET');
      if (!secret || req.headers.get('x-sweep-secret') !== secret) return json({ error: 'auth' }, 401);
      const { data } = await db.from('matches').select(MATCH_COLS).eq('status', 'active').limit(200);
      let settled = 0;
      for (const m of (data ?? []) as MatchRow[]) if ((await settle(m)).status !== 'active') settled++;
      return json({ settled });
    }

    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    const { data: auth } = await db.auth.getUser(jwt);
    const uid = auth.user?.id;
    if (!uid) return json({ error: 'auth' }, 401);
    if (typeof body.match !== 'string' || !/^[0-9a-f-]{36}$/.test(body.match)) return json({ error: 'match' }, 400);

    const { data: row } = await db.from('matches').select(MATCH_COLS).eq('id', body.match).maybeSingle();
    const m = row as MatchRow | null;
    if (!m || (m.white !== uid && m.black !== uid)) return json({ error: 'match' }, 404);
    if (m.status !== 'active') return json({ status: m.status });

    // Lebenszeichen der aufrufenden Seite
    const now = new Date().toISOString();
    if (m.white === uid) m.seen_w = now; else m.seen_b = now;
    await db.from('matches').update(m.white === uid ? { seen_w: now } : { seen_b: now }).eq('id', m.id);

    if (Array.isArray(body.records)) await store(m, body.records);
    return json(await settle(m));
  } catch (e) {
    console.error(e);
    return json({ error: 'server' }, 500);
  }
});
