// Echtes Postgres im Speicher (PGlite, ohne Docker) für supabase/schema.sql, dazu supabase-js darauf nachgebaut.
import { readFileSync } from 'node:fs';
import type { PGlite } from '@electric-sql/pglite';

// ponytail: Nachbau nur dessen, was schema.sql von Supabase braucht (Rollen, auth, Standardrechte, cron).
// pg_cron/pg_net gibt es in PGlite nicht: die create-extension-Zeilen fallen weg, cron.schedule ist ein Stub.
export const SUPABASE = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb not null default '{}', raw_app_meta_data jsonb not null default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
create schema cron;
create function cron.schedule(text, text, text) returns bigint language sql as 'select 1::bigint';
`;
export const schema = readFileSync('supabase/schema.sql', 'utf8').replace(/^create extension if not exists pg_(cron|net);\r?$/gm, '');

/** Abfragen mit der Rolle und dem Konto eines Aufrufers. Je Abfrage eine Transaktion: gleichzeitige mischen ihre Rollen nicht. */
export const asRole = (pg: PGlite) => (role: string, uid: string | null, sql: string, params: unknown[] = []) =>
  pg.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? '']);
    await tx.exec(`set local role ${role}`);
    return (await tx.query<Record<string, any>>(sql, params)).rows;
  });

export const openRanked = (pg: PGlite, open: boolean) =>
  pg.exec(`create or replace function public.ranked_open() returns boolean language sql immutable as 'select ${open}'`);

/** supabase-js als service_role, so viel wie supabase/functions/ranked/db.ts nutzt. Zeilen kommen wie bei PostgREST als JSON
 *  (Zeitstempel als Text mit Mikrosekunden), Fehler als Wert. Das JWT ist hier die Konto-ID selbst. */
export function supabaseClient(pg: PGlite) {
  const as = asRole(pg);
  const answer = async (run: () => Promise<unknown>) => {
    try {
      return { data: await run(), error: null };
    } catch (e) {
      const { message, code } = e as Error & { code?: string };
      return { data: null, error: { message, code } };
    }
  };

  function from(table: string) {
    const params: unknown[] = [], where: string[] = [], order: string[] = [];
    let cols = '*', set = '', page = '', single = false;
    const p = (v: unknown) => '$' + params.push(v);
    const run = async () => {
      const cond = where.length ? ' where ' + where.join(' and ') : '';
      if (set) return void (await as('service_role', null, `update public.${table} set ${set}${cond}`, params));
      const sorted = order.length ? ' order by ' + order.join(', ') : '';
      const rows = (await as('service_role', null, `select to_jsonb(t) as r from (select ${cols} from public.${table}${cond}${sorted}${page}) t`, params)).map((x) => x.r);
      return single ? rows[0] ?? null : rows;
    };
    const q = {
      select(c: string) { cols = c; return q; },
      update(values: object) {
        const row = p(values);
        set = Object.keys(values).map((k) => `${k} = (jsonb_populate_record(null::public.${table}, ${row})).${k}`).join(', ');
        return q;
      },
      eq(k: string, v: unknown) { where.push(`${k} = ${p(v)}`); return q; },
      in(k: string, v: unknown[]) { where.push(`${k} = any(${p(v)})`); return q; },
      is(k: string, v: null) { where.push(`${k} is ${v}`); return q; },
      /** Nur die Marke zum Weiterblättern nach (created_at, id). */
      or(filter: string) {
        const m = /^created_at\.gt\."([^"]+)",and\(created_at\.eq\."([^"]+)",id\.gt\."([^"]+)"\)$/.exec(filter);
        if (!m) throw new Error('Filter nicht nachgebaut: ' + filter);
        where.push(`(created_at > ${p(m[1])} or (created_at = ${p(m[2])} and id > ${p(m[3])}))`);
        return q;
      },
      order(k: string) { order.push(k); return q; },
      limit(n: number) { page = ` limit ${n}`; return q; },
      range(first: number, last: number) { page = ` limit ${last - first + 1} offset ${first}`; return q; },
      maybeSingle() { single = true; return q; },
      then: (done: (v: unknown) => unknown, fail?: (e: unknown) => unknown) => answer(run).then(done, fail),
    };
    return q;
  }

  return {
    from,
    rpc: (name: string, args: Record<string, unknown>) => answer(async () =>
      (await as('service_role', null, `select public.${name}(${Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, Object.values(args)))[0].r),
    auth: {
      async getUser(jwt: string) {
        return /^[0-9a-f-]{36}$/.test(jwt) ? { data: { user: { id: jwt } }, error: null } : { data: { user: null }, error: { message: 'invalid JWT', status: 403 } };
      },
    },
  };
}
