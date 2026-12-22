// supabase/schema.sql gegen echtes Postgres (PGlite, ohne Docker): zweimal ausführen, dann Rechte-Proben.
// node --no-warnings tests/db.test.ts. Regeln per Textsuche: tests/schema.test.ts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { needs, satisfied } from '../scripts/schema-check.ts';
import { RANKED_OPEN } from '../src/lib/rankedOpen.ts';

// ponytail: Nachbau nur dessen, was schema.sql von Supabase braucht (Rollen, auth, Standardrechte, cron).
// pg_cron/pg_net gibt es in PGlite nicht: die create-extension-Zeilen fallen weg, cron.schedule ist ein Stub.
const SUPABASE = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb not null default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
create schema cron;
create function cron.schedule(text, text, text) returns bigint language sql as 'select 1::bigint';
`;
const schema = readFileSync('supabase/schema.sql', 'utf8').replace(/^create extension if not exists pg_(cron|net);\r?$/gm, '');

const db = new PGlite();
let count = 0;
const check = async (name: string, fn: () => Promise<void>) => { await fn(); count++; console.log('ok ' + name); };
const as = async (role: string, uid: string | null, sql: string) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false); set role ${role};`);
  try { return (await db.query<Record<string, unknown>>(sql)).rows; } finally { await db.exec('reset role;'); }
};
const denied = async (role: string, uid: string | null, sql: string) =>
  assert.rejects(as(role, uid, sql), /permission denied/, `${role} darf: ${sql}`);

const A = '00000000-0000-0000-0000-00000000000a';

await check('schema.sql läuft zweimal hintereinander durch', async () => {
  await db.exec(SUPABASE);
  await db.exec(schema);
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${A}', 'a@example.com', '{"name": "Anna"}');
    update public.profiles set rating = 1500, games = 7, rd = 222, vol = 0.07 where id = '${A}';`);
  await db.exec(schema);
});

await check('zweiter Lauf lässt Profile unverändert', async () => {
  const [p] = (await db.query<Record<string, unknown>>(`select name, rating, games, rd, vol from public.profiles where id = '${A}'`)).rows;
  assert.deepEqual(p, { name: 'Anna', rating: 1500, games: 7, rd: 222, vol: 0.07 });
});

await check('anon: öffentliche Profilspalten ja, is_admin und Zähler nein', async () => {
  assert.equal((await as('anon', null, 'select name from public.profiles'))[0].name, 'Anna');
  await denied('anon', null, 'select is_admin from public.profiles');
  await denied('anon', null, 'select * from public.profiles');
  await denied('anon', null, 'select * from public.daily_counts');
  await denied('anon', null, 'select public.delete_account()');
  await denied('anon', null, `select public.switch_key(gen_random_uuid(), 'x')`);
  await as('anon', null, `select public.count_event('game_end', 'bot/free')`);
  assert.equal((await db.query<{ n: number }>(`select n::int from public.daily_counts`)).rows[0].n, 1);
});

await check('authenticated: nur eigener Name schreibbar, Wertung nur über service_role', async () => {
  await as('authenticated', A, `update public.profiles set name = 'Anne' where id = '${A}'`);
  await denied('authenticated', A, `update public.profiles set rd = 1 where id = '${A}'`);
  await denied('authenticated', A, `update public.profiles set is_admin = true where id = '${A}'`);
  await denied('authenticated', A, `select public.apply_result(gen_random_uuid(), 'w', 1, 1, 1, 0, 1, 1, 1, 0)`);
  assert.equal((await as('authenticated', A, 'select public.is_admin() as x'))[0].x, false);
  await assert.rejects(as('authenticated', A, 'select * from public.admin_stats()'), /nur für Admins/);
  await as('service_role', null, `select public.apply_result(gen_random_uuid(), 'w', 1, 1, 1, 0, 1, 1, 1, 0)`);
});

await check('schema_info() (als anon) deckt alles, was der Code braucht (wie scripts/schema-check.ts live)', async () => {
  const have = (await as('anon', null, 'select public.schema_info() as x'))[0].x as string[];
  const missing = needs().filter((n) => !satisfied(n, have));
  assert.deepEqual(missing, []);
  assert.ok(!have.includes('authenticated col profiles.is_admin'), 'is_admin lesbar');
});

const B = '00000000-0000-0000-0000-00000000000b';
const KEY = 'A'.repeat(100);

await check('gewertete Partien: Server nimmt neue Suchen nur an, wenn auch die Oberfläche sie anbietet', async () => {
  const search = () => as('authenticated', A, `select public.join_queue('5+0', 'mirror') as id`);
  if (RANKED_OPEN) await search();
  else await assert.rejects(search(), /pausieren/);
  assert.equal((await db.query(`select * from public.queue`)).rows.length, RANKED_OPEN ? 1 : 0);
  assert.equal((await as('anon', null, 'select public.ranked_open() as x'))[0].x, RANKED_OPEN, 'Schalter in Client und Server');
});

await check('beim Ausführen wartende Suchen verfallen nur in der Pause, laufende Partien bleiben spielbar', async () => {
  await db.exec(`insert into auth.users (id, email) values ('${B}', 'b@example.com');
    delete from public.queue;
    insert into public.queue (user_id, tc, format, rating) values ('${B}', '5+0', 'mirror', 1500);
    insert into public.matches (white, black, room, tc, format) values ('${A}', '${B}', 'raum', '5+0', 'mirror');`);
  await db.exec(schema);
  assert.equal((await db.query(`select * from public.queue`)).rows.length, RANKED_OPEN ? 1 : 0);
  const [{ id }] = (await db.query<{ id: string }>(`select id from public.matches where room = 'raum' and status = 'active'`)).rows;
  await as('authenticated', A, `select public.register_key('${id}', '${KEY}')`);
  await as('authenticated', A, `select public.switch_key('${id}', '${KEY}')`);
});

await check('Datenexport: die Karten der eigenen Partie sind lesbar, fremde Partien nicht', async () => {
  const lo = { evo: 'n', hero: 'b', champ: 'k' };
  await as('authenticated', A, `select public.report_setup(id, '${JSON.stringify({ w: lo, b: lo })}') from public.matches where room = 'raum'`);
  const sql = `select loadout_w, loadout_b, setup_w, setup_b from public.matches where room = 'raum'`;
  assert.deepEqual((await as('authenticated', A, sql))[0].setup_w, { w: lo, b: lo });
  assert.deepEqual(await as('authenticated', '00000000-0000-0000-0000-00000000000c', sql), []);
});

await check('TURN: nur service_role; ohne frischen Verbrauch, über der Grenze oder über der Tagesobergrenze gesperrt', async () => {
  const reserve = async (client: string) => (await as('service_role', null, `select public.turn_reserve('${client}') as x`))[0].x;
  const report = async (bytes: string) => (await as('service_role', null, `select public.turn_report(${bytes}) as x`))[0].x;
  const store = async (name: string) => (await as('service_role', null, `select public.turn_store('${name}', now() + interval '2 hours') as x`))[0].x;
  for (const [role, uid] of [['anon', null], ['authenticated', A]] as const) {
    await denied(role, uid, `select public.turn_reserve('x')`);
    await denied(role, uid, `select public.turn_store('x', now())`);
    await denied(role, uid, 'select public.turn_report(0)');
    await denied(role, uid, `select public.turn_revoked('x')`);
    for (const t of ['turn_state', 'turn_credentials', 'turn_clients']) await denied(role, uid, `select * from public.${t}`);
    await denied(role, uid, 'update public.turn_state set enabled = true');
  }
  assert.equal(await reserve('a'), 'stale', 'nie geprüft');
  assert.deepEqual(await report('0'), []);
  assert.equal(await reserve('a'), 'ok');
  assert.equal(await store('u1'), true);
  await db.exec(`update public.turn_state set checked_at = now() - interval '6 minutes'`);
  assert.equal(await reserve('a'), 'stale');
  assert.deepEqual(await report('null'), []);
  assert.equal(await reserve('a'), 'stale', 'gescheiterte Prüfung zählt nicht');
  assert.deepEqual(await report('49999999999'), []);
  for (let i = 1; i < 10; i++) assert.equal(await reserve('a'), 'ok');
  assert.equal(await reserve('a'), 'client');
  await db.exec(`update public.turn_state set issued = 200`);
  assert.equal(await reserve('b'), 'daily');
  await db.exec(`update public.turn_state set day = current_date - 1`);
  assert.equal(await reserve('b'), 'ok');
  assert.deepEqual(await report('50000000000'), ['u1']);
  assert.equal(await reserve('c'), 'limit');
  assert.equal(await store('u2'), false, 'nach der Grenze nichts mehr ausgeben');
  assert.deepEqual(((await report('null')) as string[]).sort(), ['u1', 'u2'], 'offene Widerrufe bleiben');
  await as('service_role', null, `select public.turn_revoked('u1')`);
  assert.deepEqual(await report('50000000000'), ['u2']);
  await db.exec(`update public.turn_state set enabled = false`);
  assert.deepEqual(await report('0'), ['u2'], 'Handschalter widerruft auch');
  assert.equal(await reserve('c'), 'off');
  await db.exec(`update public.turn_credentials set expires_at = now() - interval '1 second'`);
  assert.deepEqual(await report('0'), []);
  assert.equal((await db.query('select * from public.turn_credentials')).rows.length, 0);
  await db.exec(schema);
  assert.equal(await reserve('c'), 'off', 'erneutes Ausführen schaltet nicht wieder ein');
});

await db.close();
console.log(`\n${count} Datenbank-Prüfungen bestanden`);
