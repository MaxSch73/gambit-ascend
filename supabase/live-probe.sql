-- Live-Probe nach dem Ausführen von schema.sql: prüft Rechte und Verhalten mit eigenen Testkonten in einer Transaktion.
-- Ganze Datei auf einmal ausführen (SQL Editor oder Supabase-MCP execute_sql). Sie endet immer mit einem Fehler, damit alles
-- zurückgerollt wird: „Probe bestanden“ ist das gute Ende, „Probe FEHLER: …“ nennt die erste Abweichung.
-- tests/db.test.ts führt sie gegen PGlite aus. Neues Verhalten im Schema bekommt hier eine Zeile.

-- Führt q als Rolle r (und Spieler uid) aus: 'ok <Zeilen>' oder die Fehlermeldung
create or replace function pg_temp.als(r text, uid uuid, q text) returns text language plpgsql as $f$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), true);
  perform set_config('request.jwt.claims', case when uid is null then '' else json_build_object('sub', uid, 'role', r)::text end, true);
  execute format('set local role %I', r);
  execute q;
  get diagnostics n = row_count;
  reset role;
  return 'ok ' || n;
exception when others then return sqlerrm; -- nimmt auch die Rolle zurück
end $f$;

create or replace function pg_temp.soll(was text, ist text, muster text) returns void language plpgsql as $f$
begin
  if coalesce(ist, 'null') !~ muster then raise exception 'Probe FEHLER: %: % (erwartet: %)', was, coalesce(ist, 'null'), muster; end if;
end $f$;

do $probe$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  name_a text := 'P' || substr(md5(a::text), 1, 12);
  c uuid := gen_random_uuid(); laufend uuid := gen_random_uuid(); vierte uuid := gen_random_uuid(); schluessel text := repeat('A', 80);
  offen uuid := gen_random_uuid(); fertig uuid := gen_random_uuid(); abgebrochen uuid := gen_random_uuid();
  t text; r text; n int; c2 uuid;
begin
  -- Registrierung und Namensregel
  insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
    (a, a || '@example.com', '{"provider": "email"}', jsonb_build_object('name', name_a)), (b, b || '@example.com', '{"provider": "email"}', '{"name": "Vorname Nachname"}'),
    (c, c || '@example.com', '{"provider": "google"}', '{"full_name": "Vorname"}');
  perform pg_temp.soll('Registrierung: gültiger Name', (select name from public.profiles where id = a), '^' || name_a || '$');
  perform pg_temp.soll('Registrierung: ungültiger Name', (select name from public.profiles where id = b), '^Spieler(-[0-9a-f]{4})?$');
  perform pg_temp.soll('Registrierung per E-Mail: keine Namenswahl', (select name_pending::text from public.profiles where id = a), '^false$');
  perform pg_temp.soll('Anmeldung über Google: neutraler Name, Namenswahl offen', (select name || ' ' || name_pending from public.profiles where id = c), '^Spieler-[0-9a-f]{4} true$');
  perform pg_temp.soll('Name gewählt', pg_temp.als('authenticated', c, format('update public.profiles set name = name where id = %L', c)), '^ok 1$');
  perform pg_temp.soll('Namenswahl erledigt', (select name_pending::text from public.profiles where id = c), '^false$');
  foreach t in array array['Max Muster', 'Jörg', '  ', 'Ma' || chr(8203) || 'x', 'Ma--x', 'Max-'] loop
    perform pg_temp.soll('Name ' || quote_literal(t), pg_temp.als('authenticated', a, format('update public.profiles set name = %L where id = %L', t, a)), 'namensregel verletzt');
  end loop;
  perform pg_temp.soll('Gesperrter Name', pg_temp.als('authenticated', a, format('update public.profiles set name = %L where id = %L', 'SysAdmin', a)), 'name gesperrt');
  perform pg_temp.soll('Gültiger Name', pg_temp.als('authenticated', a, format('update public.profiles set name = %L where id = %L', name_a || '_1', a)), '^ok 1$');
  perform pg_temp.soll('Fremder Name', pg_temp.als('authenticated', a, format('update public.profiles set name = %L where id = %L', name_a || '_2', b)), '^ok 0$');

  -- Rechte: Schreiben nur im eigenen Namen, Lesen nur Freigegebenes, Serverfunktionen nur für den Server
  select string_agg(rol || ' ' || c.relname || ' ' || p, ', ') into t
    from unnest(array['anon', 'authenticated']) rol, pg_class c, unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) p
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p', 'f') and has_table_privilege(rol, c.oid, p);
  perform pg_temp.soll('Schreibrechte auf Tabellen', t, '^null$');
  select string_agg(rol || ' ' || c.relname || '.' || s.attname || ' ' || p, ', ') into t
    from unnest(array['anon', 'authenticated']) rol, pg_class c join pg_attribute s on s.attrelid = c.oid and s.attnum > 0 and not s.attisdropped,
      unnest(array['INSERT', 'UPDATE', 'REFERENCES']) p
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p', 'f') and has_column_privilege(rol, c.oid, s.attnum, p);
  perform pg_temp.soll('Schreibrechte auf Spalten', t, '^authenticated profiles.name UPDATE$');
  foreach r in array array['anon', 'authenticated'] loop
    perform pg_temp.soll(r || ' liest Namen', pg_temp.als(r, a, format('select name from public.profiles where id = %L', b)), '^ok 1$');
    foreach t in array array['select is_admin from public.profiles', 'select name_pending from public.profiles', 'select * from public.daily_counts', 'select * from public.queue', 'select public.cleanup_old_data()',
        'select public.finalize_stale()', 'select * from public.turn_state', 'select * from public.turn_credentials', 'select * from public.turn_clients',
        $q$select public.turn_reserve('x')$q$, $q$select public.turn_store('x', now())$q$, 'select public.turn_report(0)', $q$select public.turn_revoked('x')$q$, 'select public.turn_limit_bytes()', $q$select public.apply_result(gen_random_uuid(), 'w', 1, 1, 1, 0, 1, 1, 1, 0)$q$, $q$select public.add_records(gen_random_uuid(), 0, '[]')$q$] loop
      perform pg_temp.soll(r || ': ' || t, pg_temp.als(r, a, t), 'permission denied');
    end loop;
  end loop;
  foreach t in array array['select public.delete_account()', 'select public.export_my_data()', 'select public.name_pending()', $q$select public.switch_key(gen_random_uuid(), 'x')$q$,
    $q$select public.commit_setup(gen_random_uuid(), 'x')$q$, $q$select public.report_loadout(gen_random_uuid(), '{}', 'x', 'x')$q$] loop
    perform pg_temp.soll('anon: ' || t, pg_temp.als('anon', null, t), 'permission denied');
  end loop;
  perform pg_temp.soll('Statistik ohne Admin', pg_temp.als('authenticated', a, 'select * from public.admin_stats()'), 'nur für Admins');
  perform pg_temp.soll('Datenexport', pg_temp.als('authenticated', a, 'select public.export_my_data()'), '^ok 1$');
  if not public.ranked_open() then
    perform pg_temp.soll('Suche in der Pause', pg_temp.als('authenticated', a, $q$select public.join_queue('5+0', 'mirror')$q$), 'pausieren');
  end if;

  -- Warteschlange: nur bekannte Bedenkzeiten, je Konto eine laufende Partie. Der Schalter gilt nur in dieser Probe.
  create or replace function public.ranked_open() returns boolean language sql immutable as 'select true';
  delete from public.queue;
  perform pg_temp.soll('Unbekannte Bedenkzeit', pg_temp.als('authenticated', a, $q$select public.join_queue('1+0', 'mirror')$q$), 'ungültig');
  insert into public.matches (id, white, black, room, tc, format) values (laufend, a, c, 'probe', '5+0', 'mirror');
  perform pg_temp.soll('Suche bei laufender Partie', pg_temp.als('authenticated', a, $q$select public.join_queue('5+0', 'mirror')$q$), 'partie läuft bereits');
  insert into public.queue (user_id, tc, format, rating) select id, '5+0', 'mirror', rating from public.profiles where id = c;
  perform pg_temp.soll('Suche', pg_temp.als('authenticated', b, $q$select public.join_queue('5+0', 'mirror')$q$), '^ok 1$');
  perform pg_temp.soll('Wartende mit laufender Partie werden übergangen',
    (select count(*)::text from public.matches where status = 'active' and b in (white, black)), '^0$');
  delete from public.queue;
  delete from public.matches where id = laufend;

  -- Tageszähler
  perform pg_temp.soll('Unbekanntes Ereignis', pg_temp.als('anon', null, $q$select public.count_event('hack', '')$q$), 'unbekanntes Ereignis');
  perform pg_temp.soll('Unbekannter Spielschlüssel', pg_temp.als('anon', null, $q$select public.count_event('game_start', 'x')$q$), 'unbekanntes Ereignis');
  perform pg_temp.soll('Ereignis zählen', pg_temp.als('anon', null, $q$select public.count_event('game_end', 'bot/free')$q$), '^ok 1$');
  perform pg_temp.als('anon', null, $q$select public.count_event('error', 'TypeError: probe ' || i) from generate_series(1, 250) i$q$);
  perform pg_temp.als('anon', null, $q$select public.count_event('error', 'RangeError: probe')$q$);
  perform pg_temp.soll('Fehlertypen begrenzt', (select count(*)::text from public.daily_counts where day = current_date and event = 'error'), '^200$');
  perform pg_temp.soll('Neuer Fehlertyp zählt', (select count(*)::text from public.daily_counts where day = current_date and key = 'RangeError: probe'), '^1$');

  -- TURN: Grenzen je Anschluss und Tag, Sperre ab der Verbrauchsgrenze oder ohne frische Prüfung, dann auch Widerruf
  update public.turn_state set enabled = true, usage_bytes = 0, checked_at = now(), day = current_date, issued = 0;
  for i in 1..10 loop perform pg_temp.soll('TURN-Ausgabe', public.turn_reserve('probe'), '^ok$'); end loop;
  perform pg_temp.soll('TURN: Grenze je Anschluss', public.turn_reserve('probe'), '^client$');
  update public.turn_state set issued = 200;
  perform pg_temp.soll('TURN: Tagesgrenze', public.turn_reserve('probe 2'), '^daily$');
  perform pg_temp.soll('TURN: gemerkt', public.turn_store('probe', now() + interval '2 hours')::text, '^true$');
  perform pg_temp.soll('TURN: kein Widerruf im Normalfall', ('probe' = any(public.turn_report(0)))::text, '^false$');
  update public.turn_state set checked_at = now() - interval '6 minutes';
  perform pg_temp.soll('TURN: Prüfung veraltet', public.turn_reserve('probe 2'), '^stale$');
  update public.turn_state set checked_at = now() - interval '16 minutes';
  perform pg_temp.soll('TURN: Widerruf ohne Prüfung', ('probe' = any(public.turn_report(null)))::text, '^true$');
  perform pg_temp.soll('TURN: Widerruf an der Grenze', ('probe' = any(public.turn_report(50000000000)))::text, '^true$');
  perform pg_temp.soll('TURN: Verbrauchsgrenze', public.turn_reserve('probe 2'), '^limit$');
  update public.turn_state set enabled = false, usage_bytes = 0;
  perform pg_temp.soll('TURN: abgeschaltet', public.turn_reserve('probe 2'), '^off$');

  -- Löschfristen
  insert into public.matches (id, white, black, room, tc, format, status, created_at, finished_at) values
    (offen, a, b, 'probe', '5+0', 'mirror', 'active', now() - interval '40 days', null),
    (fertig, a, b, 'probe', '5+0', 'mirror', 'done', now() - interval '40 days', now() - interval '31 days'),
    (abgebrochen, a, b, 'probe', '5+0', 'mirror', 'abandoned', now() - interval '40 days', now() - interval '31 days');
  insert into public.match_records (match_id, ply, kind, by, sig) values (offen, 0, 'act', 'w', 'x'), (fertig, 0, 'act', 'w', 'x');
  perform public.cleanup_old_data();
  select string_agg(case id when offen then 'offen' when fertig then 'fertig' else 'abgebrochen' end, ',' order by status) into t from public.matches where id in (offen, fertig, abgebrochen);
  perform pg_temp.soll('Aufräumen: Partien', t, '^offen,fertig$');
  perform pg_temp.soll('Aufräumen: Züge', (select string_agg(match_id::text, ',') from public.match_records where match_id in (offen, fertig)), '^' || offen || '$');

  -- Partien und Züge sehen nur die Beteiligten; Gerätewechsel nur auf der eigenen Seite einer laufenden Partie
  perform pg_temp.soll('Eigene Partie lesen', pg_temp.als('authenticated', a, format('select 1 from public.matches where id = %L', offen)), '^ok 1$');
  perform pg_temp.soll('Eigene Züge lesen', pg_temp.als('authenticated', a, format('select 1 from public.match_records where match_id = %L', offen)), '^ok 1$');
  foreach t in array array['select 1 from public.matches where id = %L', 'select 1 from public.match_records where match_id = %L'] loop
    perform pg_temp.soll('Fremder Spieler: ' || t, pg_temp.als('authenticated', c, format(t, offen)), '^ok 0$');
    perform pg_temp.soll('anon: ' || t, pg_temp.als('anon', null, format(t, offen)), '^ok 0$');
  end loop;
  insert into public.matches (id, white, black, room, tc, format, key_w, key_b) values (laufend, a, b, 'probe', '5+0', 'mirror', schluessel, schluessel);
  for i in 1..2 loop
    perform pg_temp.soll('Gerätewechsel', pg_temp.als('authenticated', a, format('select public.switch_key(%L, %L)', laufend, schluessel)), '^ok 1$');
  end loop;
  perform pg_temp.soll('Gerätewechsel hängt an, nur eigene Seite',
    (select jsonb_array_length(keys_w) || ' ' || (keys_w->0->>'from') || ' ' || jsonb_array_length(keys_b) from public.matches where id = laufend), '^2 0 0$');
  insert into public.match_records (match_id, ply, kind, by, sig) values (laufend, 1999, 'act', 'b', 'x');
  perform pg_temp.als('authenticated', a, format('select public.switch_key(%L, %L)', laufend, schluessel));
  perform pg_temp.soll('Gerätewechsel: nur lückenlose Halbzüge zählen', (select keys_w->-1->>'from' from public.matches where id = laufend), '^0$');
  insert into public.match_records (match_id, ply, kind, by, sig) values (laufend, 0, 'act', 'w', 'x');
  perform pg_temp.als('authenticated', a, format('select public.switch_key(%L, %L)', laufend, schluessel));
  perform pg_temp.soll('Gerätewechsel: ab dem ersten Halbzug ohne Zug',
    (select jsonb_array_length(keys_w) || ' ' || (keys_w->-1->>'from') from public.matches where id = laufend), ' 1$');
  delete from public.match_records where match_id = laufend;
  update public.matches set keys_w = (select jsonb_agg(jsonb_build_object('from', 0, 'key', schluessel)) from generate_series(1, 20)) where id = laufend;
  perform pg_temp.soll('Gerätewechsel: Obergrenze', pg_temp.als('authenticated', a, format('select public.switch_key(%L, %L)', laufend, schluessel)), 'zu oft gewechselt');
  -- Einträge nur auf dem geprüften Stand
  t := format($q$select 1 where public.add_records(%L, 0, '[{"ply": 0, "kind": "nodraw", "by": "w", "action": null, "sig": "x"}]')$q$, laufend);
  perform pg_temp.soll('Eintrag speichern', pg_temp.als('service_role', null, t), '^ok 1$');
  perform pg_temp.soll('Eintrag auf altem Stand', pg_temp.als('service_role', null, t), '^ok 0$');
  delete from public.match_records where match_id = laufend;
  -- Karten: ohne beide Prüfsummen keine Meldung; der Aufruf älterer Clients läuft ins Leere
  perform pg_temp.soll('Alte Meldung', pg_temp.als('authenticated', a, format($q$select public.report_setup(%L, '{}')$q$, laufend)), '^ok 1$');
  perform pg_temp.soll('Prüfsumme hinterlegen', pg_temp.als('authenticated', a, format('select public.commit_setup(%L, %L)', laufend, repeat('1', 64))), '^ok 1$');
  perform pg_temp.soll('Meldung zu früh', pg_temp.als('authenticated', a, format($q$select public.report_loadout(%L, '{}', %L, %L)$q$, laufend, repeat('a', 32), repeat('1', 64))), 'prüfsummen fehlen');
  perform pg_temp.soll('Prüfsumme ersetzen', pg_temp.als('authenticated', a, format('select public.commit_setup(%L, %L)', laufend, repeat('2', 64))), '^ok 1$');
  perform pg_temp.als('authenticated', b, format('select public.commit_setup(%L, %L)', laufend, repeat('3', 64)));
  perform pg_temp.soll('Meldung zur ersetzten Prüfsumme', pg_temp.als('authenticated', a, format($q$select public.report_loadout(%L, '{}', %L, %L)$q$, laufend, repeat('a', 32), repeat('1', 64))), 'andere prüfsumme');
  perform pg_temp.soll('Meldung', pg_temp.als('authenticated', a, format($q$select public.report_loadout(%L, '{}', %L, %L)$q$, laufend, repeat('a', 32), repeat('2', 64))), '^ok 1$');
  perform pg_temp.soll('Prüfsumme nach der Meldung', pg_temp.als('authenticated', b, format('select public.commit_setup(%L, %L)', laufend, repeat('4', 64))), 'schon gemeldet');
  perform pg_temp.soll('Gerätewechsel: fremde Partie', pg_temp.als('authenticated', c, format('select public.switch_key(%L, %L)', laufend, schluessel)), 'nicht beteiligt');
  perform pg_temp.soll('Gerätewechsel: beendete Partie', pg_temp.als('authenticated', a, format('select public.switch_key(%L, %L)', fertig, schluessel)), 'keine laufende partie');

  -- Wertung, auch bei älterem Namen; ab der 4. Partie derselben Paarung in 24 Stunden bleibt sie stehen; Rangliste ohne Vorläufige
  alter table public.profiles disable trigger profiles_name_check;
  update public.profiles set name = 'Ö ' || substr(md5(b::text), 1, 12) where id = b;
  alter table public.profiles enable trigger profiles_name_check;
  perform pg_temp.soll('Wertung bei älterem Namen', pg_temp.als('service_role', null, format($q$select public.apply_result(%L, 'w', 1210, 300, 0.06, 0, 1190, 300, 0.06, 0)$q$, offen)), '^ok 1$');
  perform pg_temp.soll('Wertung verbucht', (select games || ' ' || rating from public.profiles where id = b), '^1 1190$');
  -- Auch eine verbuchte Partie, die keine Zahl geändert hat, zählt zur Grenze
  insert into public.matches (id, white, black, room, tc, format, status, rating_w, rating_b, delta_w, delta_b, finished_at) values
    (gen_random_uuid(), a, b, 'probe', '5+0', 'mirror', 'done', 1200, 1200, 0, 0, now()), (gen_random_uuid(), b, a, 'probe', '5+0', 'mirror', 'done', 1200, 1200, 5, -5, now()),
    (vierte, a, b, 'probe', '5+0', 'mirror', 'active', null, null, null, null, null);
  perform pg_temp.soll('4. Partie der Paarung', pg_temp.als('service_role', null, format($q$select public.apply_result(%L, 'w', 1300, 200, 0.06, 1, 1100, 200, 0.06, 1)$q$, vierte)), '^ok 1$');
  perform pg_temp.soll('4. Partie zählt nicht', (select p.games || ' ' || p.rating || ' ' || p.rd || ' ' || m.delta_w || ' ' || m.status from public.profiles p, public.matches m where p.id = b and m.id = vierte), '^1 1190 300 0 done$');
  perform pg_temp.soll('Ohne Wertung verbucht', (select (rating_w is null)::text from public.matches where id = vierte), '^true$');
  -- Rangliste erst ab 10 verschiedenen Gegnern (bisher zählt nur b); gelöschte zählen zusammen als einer
  update public.profiles set rating = 9999, rd = 100 where id = a;
  for i in 1..9 loop
    c2 := gen_random_uuid();
    insert into auth.users (id, email) values (c2, c2 || '@example.com');
    if i = 9 then
      perform pg_temp.soll('Rangliste mit 9 Gegnern', pg_temp.als('anon', null, format('select 1 from public.leaderboard(100) where id = %L', a)), '^ok 0$');
    end if;
    insert into public.matches (white, black, room, tc, format, status, rating_w, rating_b) values (a, c2, 'probe', '5+0', 'mirror', 'done', 1200, 1200);
  end loop;
  perform pg_temp.soll('Eigener Stand', public.opponent_count(a)::text, '^10$');
  perform pg_temp.soll('Eigener Stand lesbar', pg_temp.als('authenticated', a, 'select public.my_opponent_count()'), '^ok 1$');
  foreach r in array array['anon', 'authenticated'] loop
    perform pg_temp.soll(r || ': fremder Stand', pg_temp.als(r, c, format('select public.opponent_count(%L)', a)), 'permission denied');
  end loop;
  perform pg_temp.soll('anon: eigener Stand', pg_temp.als('anon', null, 'select public.my_opponent_count()'), 'permission denied');
  update public.profiles set rating = 9999, rd = 111 where id = a;
  perform pg_temp.soll('Rangliste ohne Vorläufige', pg_temp.als('anon', null, format('select 1 from public.leaderboard(100) where id = %L', a)), '^ok 0$');
  update public.profiles set rd = 110 where id = a;
  perform pg_temp.soll('Rangliste', pg_temp.als('anon', null, format('select 1 from public.leaderboard(100) where id = %L', a)), '^ok 1$');

  -- Konto löschen
  perform pg_temp.soll('Konto löschen', pg_temp.als('authenticated', b, 'select public.delete_account()'), '^ok 1$');
  perform pg_temp.soll('Laufende Partie endet mit dem Konto', (select status from public.matches where id = laufend), '^abandoned$');
  perform pg_temp.soll('Gelöschter Gegner zählt weiter', public.opponent_count(a)::text, '^10$');
  perform pg_temp.soll('Gelöschtes Konto', (select count(*)::text from public.profiles where id = b), '^0$');
  perform pg_temp.soll('Partie bleibt anonym', (select (white = a) || ' ' || (black is null) || ' ' || result from public.matches where id = offen), '^true true w$');

  -- Indizes und Zeitpläne (cron.job fehlt in PGlite)
  select count(*) into n from pg_indexes where schemaname = 'public' and indexname in ('profiles_rating_idx', 'profiles_name_ci', 'matches_status');
  perform pg_temp.soll('Indizes', n::text, '^3$');
  if to_regclass('cron.job') is not null then
    execute $q$select string_agg(jobname, ',' order by jobname) from cron.job where active and jobname like 'ga-%'$q$ into t;
    perform pg_temp.soll('Zeitpläne', t, '^ga-cleanup-old-data,ga-finalize-stale,ga-ranked-sweep,ga-turn-sweep$');
  end if;

  raise exception 'Probe bestanden, alles zurückgerollt';
end $probe$;
