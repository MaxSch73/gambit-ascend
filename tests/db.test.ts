// supabase/schema.sql gegen echtes Postgres (PGlite, ohne Docker): zweimal ausführen, dann Rechte-Proben.
// node --no-warnings tests/db.test.ts. Regeln per Textsuche: tests/schema.test.ts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { needs, satisfied } from '../scripts/schema-check.ts';
import { TIME_CONTROLS } from '../src/lib/clock.ts';
import { LEADERBOARD_OPPONENTS, RANKED_OPEN } from '../src/lib/rankedOpen.ts';

// ponytail: Nachbau nur dessen, was schema.sql von Supabase braucht (Rollen, auth, Standardrechte, cron).
// pg_cron/pg_net gibt es in PGlite nicht: die create-extension-Zeilen fallen weg, cron.schedule ist ein Stub.
const SUPABASE = `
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
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values ('${A}', 'a@example.com', '{"name": "Anna"}', '{"provider": "email"}');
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

// Namensregel: ^[A-Za-z0-9]+([_-][A-Za-z0-9]+)*$, 2 bis 20 Zeichen
const uid = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const nameOf = async (id: string) => (await db.query<{ name: string }>(`select name from public.profiles where id = '${id}'`)).rows[0].name;
const register = async (n: number, name: string) => {
  await db.query(`insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3, '{"provider": "email"}')`, [uid(n), `${n}@example.com`, JSON.stringify({ name })]);
  return nameOf(uid(n));
};
const rename = (id: string, name: string) => as('authenticated', id, `update public.profiles set name = '${name}' where id = '${id}'`);
const ZERO_WIDTH = String.fromCodePoint(0x200b);
const invalid = ['Max Muster', ' Max', '   ', 'Jörg', `Ma${ZERO_WIDTH}x`, 'Мах', 'Max\n', 'Ma--x', 'Ma_-x', '-Max', 'Max-', '_Max', 'Max_', 'M', 'x'.repeat(21)];

await check('Namensregel: Umbenennen auf ungültige oder gesperrte Namen scheitert, gültige gehen', async () => {
  for (const n of invalid) await assert.rejects(rename(A, n), { code: '23514', message: /namensregel/ }, JSON.stringify(n));
  await assert.rejects(rename(A, 'Sys-Admin'), { code: '23514', message: /gesperrt/ });
  for (const n of ['Ab', 'a-b_c9', 'x'.repeat(20), 'Anne']) { await rename(A, n); assert.equal(await nameOf(A), n); }
  await denied('authenticated', A, 'select public.check_profile_name()');
});

await check('Registrierung scheitert nie am Namen, vergebene Namen erfüllen die Regel', async () => {
  const valid = /^(?=.{2,20}$)[A-Za-z0-9]+([_-][A-Za-z0-9]+)*$/;
  let n = 100;
  // Randleerzeichen werden abgeschnitten, ' Max' ist bei der Registrierung also gültig
  for (const bad of [...invalid.filter((x) => x !== ' Max'), '', 'Sys-Admin']) assert.match(await register(++n, bad), /^Spieler(-[0-9a-f]{4})?$/, JSON.stringify(bad));
  assert.equal(await register(++n, '  Kasia '), 'Kasia');
  assert.match(await register(++n, 'kasia'), /^kasia-[0-9a-f]{4}$/);
  // gekürzt wird nach 15 Zeichen: kein "--" und kein "_-" vor dem Kürzel
  for (const [i, long] of ['abcdefghijklmn-opqr', 'ABCDEFGHIJKLMN_opqr'].entries()) {
    assert.equal(await register(200 + i, long), long);
    const second = await register(210 + i, long);
    assert.match(second, valid);
    assert.notEqual(second, long);
  }
  // auch wenn das Kürzel selbst schon vergeben ist
  await register(300, 'Doppel');
  await register(301, `Doppel-${uid(302).slice(0, 4)}`);
  assert.match(await register(302, 'Doppel'), valid);
});

await check('Profil mit altem Namen: Wertung, andere Spalten, erneuter Lauf und Umbenennen gehen', async () => {
  const old = uid(400), other = uid(401);
  await register(400, 'Alt');
  await register(401, 'Gegner');
  await db.exec(`alter table public.profiles disable trigger profiles_name_check;
    update public.profiles set name = 'Jörg der Admin' where id = '${old}';
    alter table public.profiles enable trigger profiles_name_check;`);
  const [{ id }] = (await db.query<{ id: string }>(`insert into public.matches (white, black, room, tc, format)
    values ('${old}', '${other}', 'alt', '5+0', 'mirror') returning id`)).rows;
  await as('service_role', null, `select public.apply_result('${id}', 'w', 1210, 300, 0.06, 0, 1190, 300, 0.06, 0)`);
  await db.exec(schema);
  await db.exec(`update public.profiles set rd = 200, name = name where id = '${old}'`);
  assert.deepEqual((await db.query(`select name, rating, games, rd from public.profiles where id = '${old}'`)).rows[0],
    { name: 'Jörg der Admin', rating: 1210, games: 1, rd: 200 });
  await rename(old, 'Joerg');
  assert.equal(await nameOf(old), 'Joerg');
  await db.exec(`delete from public.matches where id = '${id}'`);
});

// Anmeldung über Google (oder einen anderen Anbieter): Supabase legt dessen Profil in raw_user_meta_data ab.
const google = async (id: string) => {
  await db.query(`insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3, '{"provider": "google"}')`,
    [id, `erika.beispiel+${id}@example.com`, JSON.stringify({ name: 'Erika', full_name: 'Erika Beispiel', avatar_url: 'https://example.com/erika.png', email: 'erika.beispiel@example.com' })]);
  return nameOf(id);
};
const pending = async (id: string) => (await as('authenticated', id, 'select public.name_pending() as x'))[0].x;

await check('Google-Konto bekommt einen neutralen, eindeutigen Namen und nichts aus dem Google-Profil', async () => {
  const first = await google(uid(500));
  assert.match(first, /^Spieler-[0-9a-f]{4}$/);
  // gleicher Anfang der Konto-ID: trotzdem eindeutig
  const second = await google(uid(501));
  assert.match(second, /^Spieler-[0-9a-f]{4}$/);
  assert.notEqual(second, first);
  const rows = await as('anon', null, `select id, name, rating, rd, vol, games, wins, draws, losses, created_at from public.profiles where id in ('${uid(500)}', '${uid(501)}')`);
  assert.doesNotMatch(JSON.stringify(rows), /erika|beispiel/i);
});

await check('Namenswahl offen: nur Google-Konten, privat, erledigt durch Umbenennen oder Überspringen', async () => {
  await register(510, 'Mailkonto');
  assert.equal(await nameOf(uid(510)), 'Mailkonto');
  assert.equal(await pending(uid(510)), false);
  assert.equal(await pending(uid(500)), true);
  assert.equal(await pending(uid(501)), true);
  await denied('anon', null, 'select public.name_pending()');
  await denied('anon', null, 'select name_pending from public.profiles');
  await denied('authenticated', uid(500), 'select name_pending from public.profiles');
  await denied('authenticated', uid(500), 'update public.profiles set name_pending = false');
  await db.exec(schema);
  assert.equal(await pending(uid(500)), true, 'erneuter Lauf');
  await rename(uid(500), 'Gewaehlt');
  assert.equal(await pending(uid(500)), false);
  // Überspringen: der Client speichert den vorhandenen Namen noch einmal
  const kept = await nameOf(uid(501));
  await rename(uid(501), kept);
  assert.equal(await pending(uid(501)), false);
  assert.equal(await nameOf(uid(501)), kept);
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

const openRanked = (open: boolean) => db.exec(`create or replace function public.ranked_open() returns boolean language sql immutable as 'select ${open}'`);
const join = async (n: number, tc = '5+0') => (await as('authenticated', uid(n), `select public.join_queue('${tc}', 'mirror') as id`))[0].id;
const waiting = async () => (await db.query<{ user_id: string }>('select user_id from public.queue order by joined_at')).rows.map((r) => r.user_id);

await check('Suche: nur mit angebotener Bedenkzeit, je Konto höchstens eine laufende Partie', async () => {
  await openRanked(true);
  await db.exec(`delete from public.queue;
    insert into auth.users (id, email) values ('${uid(901)}', 'q1@example.com'), ('${uid(902)}', 'q2@example.com'), ('${uid(903)}', 'q3@example.com');`);
  for (const { id } of TIME_CONTROLS.filter((c) => c.id !== 'none')) {
    await join(901, id);
    await db.exec('delete from public.queue');
  }
  for (const tc of ['none', '1+0', '5+1', '999', 'abc']) await assert.rejects(join(901, tc), /ungültig/, tc);

  assert.equal(await join(901), null);
  const match = await join(902);
  assert.ok(match);
  for (const n of [901, 902]) await assert.rejects(join(n), /partie läuft bereits/);
  assert.deepEqual(await waiting(), []);
  // Wer trotz laufender Partie noch wartet, wird übergangen
  await db.exec(`insert into public.queue (user_id, tc, format, rating, joined_at) values ('${uid(901)}', '5+0', 'mirror', 1200, now() - interval '5 seconds')`);
  assert.equal(await join(903), null);
  assert.deepEqual(await waiting(), [uid(901), uid(903)]);
  await db.exec(`delete from public.queue; update public.matches set status = 'done' where id = '${match}'`);
  assert.equal(await join(901), null, 'nach der Partie wieder frei');

  await db.exec(`delete from public.queue; delete from public.matches where id = '${match}';
    delete from auth.users where id in ('${uid(901)}', '${uid(902)}', '${uid(903)}');`);
  await openRanked(RANKED_OPEN);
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

await check('Gerätewechsel: der neue Schlüssel gilt ab dem ersten Halbzug ohne gespeicherten Zug', async () => {
  const [{ id }] = (await db.query<{ id: string }>(`select id from public.matches where room = 'raum'`)).rows;
  const add = (ply: number, by: string, action: string) =>
    db.query(`insert into public.match_records (match_id, ply, kind, by, action, sig) values ($1, $2, 'act', $3, $4, 'x')`, [id, ply, by, action]);
  const from = async () => (await as('authenticated', A, `select public.switch_key('${id}', '${KEY}') as p`))[0].p;
  await add(1999, 'b', '{"t": "move", "from": 48, "to": 40}');
  assert.equal(await from(), 0);
  await add(0, 'w', '{"t": "move", "from": 12, "to": 28}');
  await add(1, 'b', '{"t": "resign", "c": "b"}');
  assert.equal(await from(), 1, 'eine Aufgabe ist kein Zug');
  await db.exec(`delete from public.match_records where match_id = '${id}'`);
});

await check('Gerätewechsel: frühere Schlüssel bleiben registriert, begrenzt oft; ohne ersten Schlüssel ist er der erste', async () => {
  const [{ id, white }] = (await db.query<{ id: string; white: string }>(`select id, white from public.matches where room = 'raum'`)).rows;
  const side = white === A ? 'w' : 'b';
  const key = (n: number) => String(n).padStart(80, 'K');
  const sw = (n: number) => as('authenticated', A, `select public.switch_key('${id}', '${key(n)}')`);
  const row = async () => (await db.query<Record<string, any>>(`select key_${side} as first, keys_${side} as list from public.matches where id = '${id}'`)).rows[0];
  await db.exec(`update public.matches set key_${side} = null, keys_${side} = '[]' where id = '${id}'`);
  await sw(0);
  assert.deepEqual(await row(), { first: key(0), list: [] });
  for (let n = 1; n <= 20; n++) await sw(n);
  assert.deepEqual((await row()).list.map((e: any) => e.key), Array.from({ length: 20 }, (_, i) => key(i + 1)), 'auch bei gleichem Halbzug');
  await assert.rejects(sw(21), /zu oft/);
  await db.exec(`update public.matches set key_${side} = '${KEY}', keys_${side} = '[]' where id = '${id}'`);
});

await check('Einträge speichern: nur der Server, nur auf dem Stand, den er geprüft hat', async () => {
  const [{ id }] = (await db.query<{ id: string }>(`select id from public.matches where room = 'raum'`)).rows;
  const sql = (known: number, ...recs: object[]) => `select public.add_records('${id}', ${known}, '${JSON.stringify(recs)}') as ok`;
  const e4 = { ply: 0, kind: 'act', by: 'w', action: { t: 'move', from: 12, to: 28 }, sig: 'x' };
  await denied('anon', null, sql(0, e4));
  await denied('authenticated', A, sql(0, e4));
  const add = async (...a: Parameters<typeof sql>) => (await as('service_role', null, sql(...a)))[0].ok;
  assert.equal(await add(0, e4, { ply: 1, kind: 'draw', by: 'w', action: null, sig: 'y' }), true);
  assert.equal(await add(0, { ...e4, ply: 1, by: 'b' }), false, 'inzwischen steht mehr da');
  assert.equal(await add(2, { ply: 1, kind: 'nodraw', by: 'w', action: null, sig: 'z' }), true);
  const rows = (await db.query(`select ply, kind, by, action, sig from public.match_records where match_id = '${id}' order by ply, kind`)).rows;
  assert.deepEqual(rows, [e4, { ply: 1, kind: 'draw', by: 'w', action: null, sig: 'y' }, { ply: 1, kind: 'nodraw', by: 'w', action: null, sig: 'z' }]);
  await db.exec(`delete from public.match_records where match_id = '${id}'`);
});

await check('report_setup: ältere Clients rufen es noch auf, es bewirkt nichts', async () => {
  const [{ id }] = (await db.query<{ id: string }>(`select id from public.matches where room = 'raum'`)).rows;
  const before = (await db.query(`select * from public.matches where id = '${id}'`)).rows;
  await as('authenticated', A, `select public.report_setup('${id}', '{}')`);
  assert.deepEqual((await db.query(`select * from public.matches where id = '${id}'`)).rows, before);
  await denied('anon', null, `select public.report_setup('${id}', '{}')`);
});

await check('Karten: erst beide Prüfsummen, dann die Meldungen; ab der ersten Meldung unveränderlich', async () => {
  const C = '00000000-0000-0000-0000-00000000000c';
  const [{ id, white }] = (await db.query<{ id: string; white: string }>(`select id, white from public.matches where room = 'raum'`)).rows;
  await db.exec(`update public.matches set setup_w = null, setup_b = null, commit_w = null, commit_b = null, status = 'active' where id = '${id}'`);
  const [w, b] = white === A ? [A, B] : [B, A];
  const hash = (c: string) => c.repeat(64);
  const commit = (who: string, h: string) => as('authenticated', who, `select public.commit_setup('${id}', '${h}')`);
  const report = (who: string, lo: object, nonce = 'a'.repeat(32), sum = hash(who === w ? '2' : '3')) =>
    as('authenticated', who, `select public.report_loadout('${id}', '${JSON.stringify(lo)}', '${nonce}', '${sum}')`);
  const lo = { evo: 'n', hero: 'b', champ: 'k' };
  const row = async () => (await db.query<Record<string, any>>(`select * from public.matches where id = '${id}'`)).rows[0];

  await commit(w, hash('1'));
  await assert.rejects(report(w, lo), /prüfsummen fehlen/);
  assert.equal((await row()).setup_w, null, 'vor beiden Prüfsummen steht nichts darin');
  await commit(w, hash('2'));
  assert.equal((await row()).commit_w, hash('2'), 'ein neues Gerät ersetzt sie, solange niemand gemeldet hat');
  await assert.rejects(commit(C, hash('3')), /nicht beteiligt/);
  await assert.rejects(commit(b, 'kurz'), /ungültig/);
  await commit(b, hash('3'));
  await assert.rejects(report(w, { ...lo, evo: 'x' }), /ungültig/);
  await assert.rejects(report(w, lo, 'kurz'), /ungültig/);
  await assert.rejects(report(C, lo), /nicht beteiligt/);
  await assert.rejects(report(w, lo, undefined, hash('1')), /prüfsumme/, 'das abgelöste Gerät meldet nicht mehr');
  await report(w, lo);
  await report(w, { ...lo, evo: 'p' }, 'b'.repeat(32));
  await commit(b, hash('3')); // Wiederholung
  await assert.rejects(commit(b, hash('4')), /schon gemeldet/);
  assert.equal((await row()).commit_b, hash('3'));
  const after = await row();
  assert.deepEqual(after.setup_w, { ...lo, nonce: 'a'.repeat(32) }, 'unveränderlich');
  assert.ok(after.setup_at_w);
  await assert.rejects(as('anon', null, `select public.commit_setup('${id}', '${hash('1')}')`), /permission denied/);
});

await check('Datenexport: die Karten der eigenen Partie sind lesbar, fremde Partien nicht', async () => {
  const lo = { evo: 'n', hero: 'b', champ: 'k' };
  // Alte Zeilen tragen in setup_* die Meldung einer Seite über beide
  await db.exec(`update public.matches set setup_w = '${JSON.stringify({ w: lo, b: lo })}' where room = 'raum'`);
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
    await denied(role, uid, 'select public.turn_limit_bytes()');
    for (const t of ['turn_state', 'turn_credentials', 'turn_clients']) await denied(role, uid, `select * from public.${t}`);
    await denied(role, uid, 'update public.turn_state set enabled = true');
  }
  assert.equal((await as('service_role', null, 'select public.turn_limit_bytes()::text as x'))[0].x, '50000000000');
  assert.equal(await reserve('a'), 'stale', 'nie geprüft');
  assert.deepEqual(await report('0'), []);
  assert.equal(await reserve('a'), 'ok');
  assert.equal(await store('u1'), true);
  await db.exec(`update public.turn_state set checked_at = now() - interval '6 minutes'`);
  assert.equal(await reserve('a'), 'stale');
  assert.deepEqual(await report('null'), []);
  assert.equal(await reserve('a'), 'stale', 'gescheiterte Prüfung zählt nicht');
  await db.exec(`update public.turn_state set checked_at = now() - interval '14 minutes'`);
  assert.deepEqual(await report('null'), [], 'kurzer Ausfall trennt keine Partie');
  await db.exec(`update public.turn_state set checked_at = now() - interval '16 minutes'`);
  assert.deepEqual(await report('null'), ['u1'], 'ab 15 Minuten ohne Prüfung widerrufen');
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

await check('Fehlertypen: bei voller Liste ersetzt ein neuer den seltensten und zählt weiter', async () => {
  const rows = async (where: string) => (await db.query(`select day::text, event, key, n::int from public.daily_counts where ${where} order by 1, 2, 3`)).rows;
  const today = `day = current_date and event = 'error'`;
  const n = async (key: string) => (await db.query<{ n: number }>(`select n::int from public.daily_counts where ${today} and key = '${key}'`)).rows[0]?.n;
  const report = (key: string) => as('anon', null, `select public.count_event('error', '${key}')`);
  await db.exec(`insert into public.daily_counts (day, event, key, n)
    select current_date, 'error', 'TypeError: voll ' || i, case when i = 1 then 2 else 3 end from generate_series(1, 200) i;
    insert into public.daily_counts (day, event, key, n) values (current_date - 1, 'error', 'TypeError: gestern', 1)`);
  const others = await rows(`not (${today})`);
  await report('RangeError: oft');
  assert.equal(await n('RangeError: oft'), 3, 'Anzahl des ersetzten + 1');
  assert.equal(await n('TypeError: voll 1'), undefined, 'der seltenste weicht');
  for (let i = 0; i < 9; i++) await report('RangeError: oft');
  for (let i = 0; i < 250; i++) await report(`SyntaxError: einmal ${i}`);
  assert.equal(await n('RangeError: oft'), 12, 'häufiger Typ bleibt');
  assert.equal((await rows(today)).length, 200, 'Liste wächst nicht');
  assert.deepEqual(await rows(`not (${today})`), others, 'andere Ereignisse und Tage unberührt');
});

await check('Rangliste erst ab genug verschiedenen Gegnern; gelöschte zählen zusammen als einer', async () => {
  const uid = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
  const P = uid(700), min = LEADERBOARD_OPPONENTS;
  for (let i = 700; i <= 700 + min; i++) await db.exec(`insert into auth.users (id) values ('${uid(i)}')`);
  const game = (opp: string, status = 'done', rated: number | null = 1200) => db.exec(`insert into public.matches (white, black, room, tc, format, status, rating_w, rating_b)
    values ('${opp}', '${P}', 'liste', '5+0', 'mirror', '${status}', ${rated}, ${rated})`);
  const listed = async () => (await as('anon', null, `select 1 from public.leaderboard(100) where id = '${P}'`)).length === 1;
  const mine = async () => (await as('authenticated', P, 'select public.my_opponent_count() as n'))[0].n;
  await db.exec(`update public.profiles set rd = 60, games = 20 where id = '${P}'`);
  for (let i = 1; i < min; i++) { await game(uid(700 + i)); await game(uid(700 + i)); }
  // zählt nicht: ohne Wertung verbucht (Grenze je Paarung), abgebrochen, laufend
  const tenth = uid(700 + min);
  await game(tenth, 'done', null);
  await game(tenth, 'abandoned', null);
  await game(tenth, 'active', null);
  assert.equal(await mine(), min - 1);
  assert.equal(await listed(), false);
  const [{ id }] = (await db.query<{ id: string }>(`select id from public.matches where room = 'liste' and status = 'active'`)).rows;
  await as('service_role', null, `select public.apply_result('${id}', 'w', 1210, 60, 0.06, 0, 1200, 60, 0.06, 20)`);
  assert.equal(await mine(), min);
  assert.equal(await listed(), true);
  await db.exec(`delete from auth.users where id = '${uid(701)}'`);
  assert.equal(await mine(), min, 'ein gelöschter Gegner zählt weiter');
  assert.equal(await listed(), true);
  await db.exec(`delete from auth.users where id = '${uid(702)}'`);
  assert.equal(await mine(), min - 1, 'mehrere gelöschte zählen zusammen als einer');
  assert.equal(await listed(), false);
  await denied('anon', null, 'select public.my_opponent_count()');
  for (const [role, user] of [['anon', null], ['authenticated', P]] as const) await denied(role, user, `select public.opponent_count('${P}')`);
  await db.exec(`delete from public.matches where room = 'liste'`);
});

await check('Katalogprobe: keine Schreibrechte auf Tabellen in public außer profiles.name', async () => {
  // MAINTAIN gibt es erst ab Postgres 17
  const [{ v }] = (await db.query<{ v: number }>(`select current_setting('server_version_num')::int as v`)).rows;
  const tablePrivs = ['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', ...(v >= 170000 ? ['MAINTAIN'] : [])];
  const { rows } = await db.query<{ x: string }>(`
    with t as (select c.oid, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p', 'f')),
      r(rol) as (values ('anon'), ('authenticated'))
    select rol || ' ' || relname || ' ' || p as x from r, t, unnest(array['${tablePrivs.join("','")}']) p
      where has_table_privilege(rol, t.oid, p)
    union all
    select rol || ' ' || relname || ' ' || p || ' ' || a.attname from r, t, unnest(array['INSERT', 'UPDATE', 'REFERENCES']) p, pg_attribute a
      where a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped and has_column_privilege(rol, t.oid, a.attnum, p)
    order by 1`);
  assert.deepEqual(rows.map((r) => r.x), ['authenticated profiles UPDATE name']);
});

await check('Tabellenrechte: anon und authenticated schreiben nirgends außer im eigenen Namen', async () => {
  for (const role of ['anon', 'authenticated']) {
    const user = role === 'anon' ? null : A;
    for (const [t, col] of [['profiles', 'rating'], ['queue', 'tc'], ['matches', 'tc'], ['match_records', 'sig'], ['daily_counts', 'n']]) {
      await denied(role, user, `insert into public.${t} default values`);
      await denied(role, user, `update public.${t} set ${col} = ${col}`);
      await denied(role, user, `delete from public.${t}`);
      await denied(role, user, `truncate public.${t} cascade`);
    }
    await denied(role, user, 'select * from public.queue');
    await as(role, user, 'select * from public.matches');
    await as(role, user, 'select * from public.match_records');
  }
});

await check('live-probe.sql besteht, hinterlässt nichts und meldet Abweichungen', async () => {
  const probe = readFileSync('supabase/live-probe.sql', 'utf8');
  const counts = async () => (await db.query(`select (select count(*) from auth.users) u, (select count(*) from public.profiles) p,
    (select count(*) from public.matches) m, (select sum(n) from public.daily_counts) c`)).rows;
  await db.exec('delete from public.daily_counts');
  const before = await counts();
  await assert.rejects(db.exec(probe), /Probe bestanden/);
  assert.deepEqual(await counts(), before);
  await db.exec('grant delete on public.matches to anon');
  await assert.rejects(db.exec(probe), /Probe FEHLER: Schreibrechte auf Tabellen: anon matches DELETE/);
  await db.exec('revoke delete on public.matches from anon');
});

await db.close();
console.log(`\n${count} Datenbank-Prüfungen bestanden`);
