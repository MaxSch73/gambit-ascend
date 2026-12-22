// Supabase-Adapter für den Ablauf in core/rankedFlow.ts. Nur Typ-Importe: tests/rankedFlow.test.ts lädt die Datei in Node.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { MatchRow, ProfileRow, RankedDb, RecordRow } from '../_shared/core/rankedFlow.ts';

const MATCH_COLS = 'id, white, black, status, tc, created_at, key_w, key_b, keys_w, keys_b, loadout_w, loadout_b, seen_w, seen_b, equivocated, result, reason, format, commit_w, commit_b, setup_w, setup_b, setup_at_w, setup_at_b';
/** Seitengröße beim Lesen der Züge, unter der Zeilengrenze je Abfrage von PostgREST. */
const PAGE = 500;

/** Antwort auspacken: supabase-js meldet Fehler als Wert, hier werfen sie. */
function ok<T>(what: string, res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`, { cause: res.error });
  return res.data;
}

export function supabaseDb(db: SupabaseClient): RankedDb {
  return {
    async match(id) {
      return ok('matches', await db.from('matches').select(MATCH_COLS).eq('id', id).maybeSingle()) as MatchRow | null;
    },
    async activeMatches(after) {
      const q = db.from('matches').select(MATCH_COLS).eq('status', 'active').order('created_at').order('id').limit(200);
      // Anführungszeichen: Zeitstempel enthalten Zeichen, die im Filter sonst trennen
      const t = after && `"${after.created_at}"`;
      return ok('matches', await (after ? q.or(`created_at.gt.${t},and(created_at.eq.${t},id.gt."${after.id}")`) : q)) as MatchRow[];
    },
    async records(match) {
      const rows: RecordRow[] = [];
      for (;;) {
        const page = ok('match_records', await db.from('match_records').select('ply, kind, by, action, sig, at, got_at').eq('match_id', match)
          .order('ply').order('kind').order('by').range(rows.length, rows.length + PAGE - 1)) as RecordRow[] | null;
        rows.push(...(page ?? []));
        if ((page?.length ?? 0) < PAGE) return rows;
      }
    },
    async addRecords(match, records) {
      ok('match_records', await db.from('match_records').upsert(
        records.map((r) => ({ match_id: match, ply: r.ply, kind: r.kind, by: r.by, action: r.action ?? r.step ?? null, sig: r.sig })),
        { onConflict: 'match_id,ply,kind,by', ignoreDuplicates: true },
      ));
    },
    async markReceived(match, by, plies, at) {
      for (let i = 0; i < plies.length; i += PAGE) {
        ok('match_records', await db.from('match_records').update({ got_at: at }).eq('match_id', match).eq('kind', 'act').eq('by', by)
          .in('ply', plies.slice(i, i + PAGE)).is('got_at', null));
      }
    },
    async setReason(match, result, reason) {
      ok('matches', await db.from('matches').update({ reason }).eq('id', match).eq('result', result).is('reason', null));
    },
    async profiles(ids) {
      return ok('profiles', await db.from('profiles').select('id, rating, rd, vol, games').in('id', ids)) as ProfileRow[];
    },
    async setSeen(match, side, at) {
      ok('matches', await db.from('matches').update(side === 'w' ? { seen_w: at } : { seen_b: at }).eq('id', match));
    },
    async setEquivocated(match, by) {
      ok('matches', await db.from('matches').update({ equivocated: by }).eq('id', match));
    },
    async setLoadouts(match, w, b) {
      ok('matches', await db.from('matches').update({ loadout_w: w, loadout_b: b }).eq('id', match).eq('status', 'active'));
    },
    async abandon(match, at, reason) {
      ok('matches', await db.from('matches').update({ status: 'abandoned', finished_at: at, reason: reason ?? null }).eq('id', match).eq('status', 'active'));
    },
    async applyResult(r) {
      const res = await db.rpc('apply_result', { ...r });
      if (res.error?.code === '40001') return false;
      ok('apply_result', res);
      return true;
    },
  };
}

/** Konto zum JWT, null bei ungültiger Anmeldung. Ein Ausfall der Anmeldung wirft. */
export async function userId(db: SupabaseClient, jwt: string): Promise<string | null> {
  const { data, error } = await db.auth.getUser(jwt);
  if (error && ![400, 401, 403, 404].includes(error.status ?? 0)) throw new Error(`auth: ${error.message}`, { cause: error });
  return data.user?.id ?? null;
}
