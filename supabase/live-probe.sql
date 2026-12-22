-- Live-Probe nach dem Ausführen von schema.sql: prüft Rechte und Verhalten mit eigenen Testkonten in einer Transaktion.
-- Ganze Datei auf einmal ausführen (SQL Editor oder Supabase-MCP execute_sql). Sie endet immer mit einem Fehler, damit alles
-- zurückgerollt wird: „Probe bestanden“ ist das gute Ende, „Probe FEHLER: …“ nennt die erste Abweichung.
-- tests/db.test.ts führt sie gegen PGlite aus. Neues Verhalten im Schema bekommt hier eine Zeile.

-- Führt q als Rolle r (und Spieler uid) aus: 'ok' oder die Fehlermeldung
create or replace function pg_temp.als(r text, uid uuid, q text) returns text language plpgsql as $f$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), true);
  perform set_config('request.jwt.claims', case when uid is null then '' else json_build_object('sub', uid, 'role', r)::text end, true);
  execute format('set local role %I', r);
  execute q;
  reset role;
  return 'ok';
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
  offen uuid := gen_random_uuid(); fertig uuid := gen_random_uuid(); abgebrochen uuid := gen_random_uuid();
  t text; r text; n int;
begin
  -- Registrierung und Namensregel
  insert into auth.users (id, email, raw_user_meta_data) values
    (a, a || '@example.com', jsonb_build_object('name', name_a)), (b, b || '@example.com', '{"name": "Vorname Nachname"}');
  perform pg_temp.soll('Registrierung: gültiger Name', (select name from public.profiles where id = a), '^' || name_a || '$');
  perform pg_temp.soll('Registrierung: ungültiger Name', (select name from public.profiles where id = b), '^Spieler(-[0-9a-f]{4})?$');
  foreach t in array array['Max Muster', 'Jörg', '  ', 'Ma' || chr(8203) || 'x', 'Ma--x', 'Max-'] loop
    perform pg_temp.soll('Name ' || quote_literal(t), pg_temp.als('authenticated', a, format('update public.profiles set name = %L where id = %L', t, a)), 'namensregel verletzt');
  end loop;
  perform pg_temp.soll('Gesperrter Name', pg_temp.als('authenticated', a, format('update public.profiles set name = %L where id = %L', 'SysAdmin', a)), 'name gesperrt');
  perform pg_temp.soll('Gültiger Name', pg_temp.als('authenticated', a, format('update public.profiles set name = %L where id = %L', name_a || '_1', a)), '^ok$');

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
    perform pg_temp.soll(r || ' liest Namen', pg_temp.als(r, a, 'select name from public.profiles'), '^ok$');
    foreach t in array array['select is_admin from public.profiles', 'select * from public.daily_counts', 'select * from public.queue', 'select public.cleanup_old_data()',
        'select public.finalize_stale()', $q$select public.apply_result(gen_random_uuid(), 'w', 1, 1, 1, 0, 1, 1, 1, 0)$q$] loop
      perform pg_temp.soll(r || ': ' || t, pg_temp.als(r, a, t), 'permission denied');
    end loop;
  end loop;
  foreach t in array array['select public.delete_account()', 'select public.export_my_data()', $q$select public.switch_key(gen_random_uuid(), 'x')$q$] loop
    perform pg_temp.soll('anon: ' || t, pg_temp.als('anon', null, t), 'permission denied');
  end loop;
  perform pg_temp.soll('Statistik ohne Admin', pg_temp.als('authenticated', a, 'select * from public.admin_stats()'), 'nur für Admins');
  perform pg_temp.soll('Datenexport', pg_temp.als('authenticated', a, 'select public.export_my_data()'), '^ok$');
  if not public.ranked_open() then
    perform pg_temp.soll('Suche in der Pause', pg_temp.als('authenticated', a, $q$select public.join_queue('5+0', 'mirror')$q$), 'pausieren');
  end if;

  -- Tageszähler
  perform pg_temp.soll('Unbekanntes Ereignis', pg_temp.als('anon', null, $q$select public.count_event('hack', '')$q$), 'unbekanntes Ereignis');
  perform pg_temp.soll('Ereignis zählen', pg_temp.als('anon', null, $q$select public.count_event('game_end', 'bot/free')$q$), '^ok$');
  perform pg_temp.als('anon', null, $q$select public.count_event('error', 'TypeError: probe ' || i) from generate_series(1, 250) i$q$);
  perform pg_temp.als('anon', null, $q$select public.count_event('error', 'RangeError: probe')$q$);
  perform pg_temp.soll('Fehlertypen begrenzt', (select count(*)::text from public.daily_counts where day = current_date and event = 'error'), '^200$');
  perform pg_temp.soll('Neuer Fehlertyp zählt', (select count(*)::text from public.daily_counts where day = current_date and key = 'RangeError: probe'), '^1$');

  -- Löschfristen, Wertung bei älterem Namen, Konto löschen
  insert into public.matches (id, white, black, room, tc, format, status, created_at, finished_at) values
    (offen, a, b, 'probe', '5+0', 'mirror', 'active', now() - interval '40 days', null),
    (fertig, a, b, 'probe', '5+0', 'mirror', 'done', now() - interval '40 days', now() - interval '31 days'),
    (abgebrochen, a, b, 'probe', '5+0', 'mirror', 'abandoned', now() - interval '40 days', now() - interval '31 days');
  insert into public.match_records (match_id, ply, kind, by, sig) values (offen, 0, 'act', 'w', 'x'), (fertig, 0, 'act', 'w', 'x');
  perform public.cleanup_old_data();
  select string_agg(case id when offen then 'offen' when fertig then 'fertig' else 'abgebrochen' end, ',' order by status) into t from public.matches where id in (offen, fertig, abgebrochen);
  perform pg_temp.soll('Aufräumen: Partien', t, '^offen,fertig$');
  perform pg_temp.soll('Aufräumen: Züge', (select string_agg(match_id::text, ',') from public.match_records where match_id in (offen, fertig)), '^' || offen || '$');

  alter table public.profiles disable trigger profiles_name_check;
  update public.profiles set name = 'Ö ' || substr(md5(b::text), 1, 12) where id = b;
  alter table public.profiles enable trigger profiles_name_check;
  perform pg_temp.soll('Wertung bei älterem Namen', pg_temp.als('service_role', null, format($q$select public.apply_result(%L, 'w', 1210, 300, 0.06, 0, 1190, 300, 0.06, 0)$q$, offen)), '^ok$');
  perform pg_temp.soll('Wertung verbucht', (select games || ' ' || rating from public.profiles where id = b), '^1 1190$');

  perform pg_temp.soll('Konto löschen', pg_temp.als('authenticated', b, 'select public.delete_account()'), '^ok$');
  perform pg_temp.soll('Gelöschtes Konto', (select count(*)::text from public.profiles where id = b), '^0$');
  perform pg_temp.soll('Partie bleibt anonym', (select (white = a) || ' ' || (black is null) || ' ' || result from public.matches where id = offen), '^true true w$');

  -- Indizes und Zeitpläne (cron.job fehlt in PGlite)
  select count(*) into n from pg_indexes where schemaname = 'public' and indexname in ('profiles_rating_idx', 'profiles_name_ci', 'matches_status');
  perform pg_temp.soll('Indizes', n::text, '^3$');
  if to_regclass('cron.job') is not null then
    execute $q$select string_agg(jobname, ',' order by jobname) from cron.job where active and jobname like 'ga-%'$q$ into t;
    perform pg_temp.soll('Zeitpläne', t, '^ga-cleanup-old-data,ga-finalize-stale,ga-ranked-sweep$');
  end if;

  raise exception 'Probe bestanden, alles zurückgerollt';
end $probe$;
