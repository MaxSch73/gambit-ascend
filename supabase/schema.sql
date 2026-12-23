-- Gambit Ascend: Datenbank für Konten, Warteschlange, gewertete Partien und Rangliste.
-- Einmal komplett im Supabase SQL Editor ausführen. Erneutes Ausführen ist gefahrlos (idempotent).
--
-- Sicherheitsmodell: Clients lesen Profile und eigene Partien direkt (RLS), schreiben aber nur ihren Namen.
-- Alles andere (Warteschlange, Ergebnis, Wertung) läuft über die SECURITY-DEFINER-Funktionen unten.

-- ---------- Profile ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 2 and 20),
  rating int not null default 1200,
  games int not null default 0,
  wins int not null default 0,
  draws int not null default 0,
  losses int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "profiles lesbar" on public.profiles;
create policy "profiles lesbar" on public.profiles for select using (true);
drop policy if exists "eigener name" on public.profiles;
create policy "eigener name" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
-- Alle Rechte weg (auch Spaltenrechte, truncate, references, trigger), dann nur das Nötige. Die Leserechte stehen weiter unten.
revoke all on public.profiles from anon, authenticated;
grant update (name) on public.profiles to authenticated;

-- Glicko-2 (#32): Unsicherheit (rd) und Volatilität (vol). Bestehende Profile behalten ihre Zahl,
-- rd je nach Partienzahl (wie startRd in src/core/glicko.ts: 350 neu, linear bis 100 ab 20 Partien).
-- Umstellung nur für Zeilen ohne rd, ein erneutes Ausführen ändert nichts.
alter table public.profiles add column if not exists rd double precision;
alter table public.profiles add column if not exists vol double precision;
update public.profiles set rd = 350 - 250 * least(games, 20) / 20.0, vol = 0.06 where rd is null or vol is null;
-- Korrektur: Zeilen, die mit der früheren Formel (bis 150) umgestellt wurden und seitdem keine gewertete Partie hatten (rd und vol
-- unverändert, jede Wertung ändert sie), bekommen die neue. Trifft nach der Korrektur keine Zeile mehr.
update public.profiles set rd = 350 - 250 * least(games, 20) / 20.0
  where games > 0 and vol = 0.06 and rd = 350 - 200 * least(games, 20) / 20.0;
alter table public.profiles alter column rd set default 350, alter column rd set not null;
alter table public.profiles alter column vol set default 0.06, alter column vol set not null;

-- Namen sind eindeutig (ohne Groß-/Kleinschreibung). Vorhandene Doppel bekommen einmalig ein Kürzel angehängt.
update public.profiles p set name = left(p.name, 15) || '-' || left(p.id::text, 4)
  where exists (select 1 from public.profiles q where lower(q.name) = lower(p.name) and q.created_at < p.created_at);
create unique index if not exists profiles_name_ci on public.profiles (lower(name));
-- Neue und geänderte Namen: A-Z, a-z, Ziffern, dazwischen einzeln _ oder -, 2 bis 20 Zeichen; dazu eine kurze Sperrliste
-- gegen Namen, die nach Betreiber aussehen. Bewusst ein Trigger und kein CHECK (auch nicht „not valid“): einen CHECK prüft
-- Postgres bei jedem Update der Zeile, damit scheiterte bei einem älteren Namen jede Wertungsänderung.
alter table public.profiles drop constraint if exists profiles_name_ok;
-- Noch kein eigener Name gewählt (Anmeldung über einen Anbieter, siehe handle_new_user). Privat: nicht im grant select
-- unten, der Client fragt name_pending(). Jedes Schreiben des Namens erledigt die Frage, auch das unveränderte.
alter table public.profiles add column if not exists name_pending boolean not null default false;
create or replace function public.check_profile_name() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.name_pending := false;
    if new.name is not distinct from old.name then return new; end if;
  end if;
  if char_length(new.name) not between 2 and 20 or new.name !~ '^[A-Za-z0-9]+([_-][A-Za-z0-9]+)*$' then
    raise exception 'namensregel verletzt' using errcode = '23514';
  end if;
  if new.name ~* '(admin|moderat|support|offiziell|official|system|gambit.?ascend)' then
    raise exception 'name gesperrt' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.check_profile_name() from public, anon, authenticated;
drop trigger if exists profiles_name_check on public.profiles;
create trigger profiles_name_check before insert or update of name on public.profiles
  for each row execute function public.check_profile_name();

-- Neues Konto bekommt automatisch ein Profil. Registrierung per E-Mail: der dort gewählte Name, wenn der Trigger oben ihn
-- annimmt, sonst „Spieler“; ist er vergeben, kommt ein Kürzel dran. Jede andere Anmeldung (Google): „Spieler“ mit Kürzel und
-- offener Namenswahl, denn dort stammt raw_user_meta_data aus dem Profil des Anbieters. Den Anbieter (raw_app_meta_data)
-- setzt Supabase Auth selbst, Clients können ihn nicht wählen. Eine Registrierung scheitert nie am Namen.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  base text := trim(coalesce(new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'full_name', ''));
  n text := base;
  i int := 0;
  by_mail boolean := coalesce(new.raw_app_meta_data->>'provider', '') = 'email';
begin
  if not by_mail then
    base := 'Spieler'; n := base || '-' || left(new.id::text, 4); i := 1;
  end if;
  loop
    begin
      insert into public.profiles (id, name, name_pending) values (new.id, n, not by_mail) on conflict (id) do nothing;
      return new;
    exception
      when check_violation then base := 'Spieler'; n := base;
      when unique_violation then
        -- erst die Konto-ID, falls auch das vergeben ist eine Prüfsumme daraus; rtrim: kein „--“ nach dem Kürzen
        n := rtrim(left(base, 15), '_-') || '-' || left(case when i = 0 then new.id::text else md5(new.id::text || i) end, 4);
        i := i + 1;
    end;
  end loop;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- Warteschlange & Partien ----------
create table if not exists public.queue (
  user_id uuid primary key references public.profiles on delete cascade,
  tc text not null,
  format text not null,
  rating int not null,
  joined_at timestamptz not null default now()
);
-- Lebenszeichen: poll_queue frischt es auf; wer länger als 20 s schweigt (Tab zu), fällt aus der Suche
alter table public.queue add column if not exists last_seen timestamptz not null default now();
alter table public.queue enable row level security; -- keine Policies: nur über Funktionen
revoke all on public.queue from anon, authenticated;

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  white uuid references public.profiles on delete set null,
  black uuid references public.profiles on delete set null,
  room text not null,
  tc text not null,
  format text not null,
  status text not null default 'active' check (status in ('active', 'done', 'disputed', 'abandoned')),
  result text check (result in ('w', 'b', 'd')),
  claim_w text check (claim_w in ('w', 'b', 'd')),
  claim_b text check (claim_b in ('w', 'b', 'd')),
  claimed_at timestamptz,
  loadout_w jsonb,
  loadout_b jsonb,
  rating_w int,
  rating_b int,
  delta_w int,
  delta_b int,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
-- Gewertete Partien: Signaturschlüssel, gemeldete Karten und Lebenszeichen je Seite, Doppel-Signatur
alter table public.matches add column if not exists key_w text;
alter table public.matches add column if not exists key_b text;
alter table public.matches add column if not exists setup_w jsonb;
alter table public.matches add column if not exists setup_b jsonb;
alter table public.matches add column if not exists seen_w timestamptz;
alter table public.matches add column if not exists seen_b timestamptz;
alter table public.matches add column if not exists equivocated text check (equivocated in ('w', 'b'));
-- Grund des verbuchten Ergebnisses (Werte wie das Urteil in src/core/ranked.ts)
alter table public.matches add column if not exists reason text;
-- Vorab hinterlegte Prüfsumme der Karten (commitLoadout in src/lib/protocol.ts) und Zeitpunkt der Meldung dazu
alter table public.matches add column if not exists commit_w text;
alter table public.matches add column if not exists commit_b text;
alter table public.matches add column if not exists setup_at_w timestamptz;
alter table public.matches add column if not exists setup_at_b timestamptz;
-- Konto löschen (#22): Partien bleiben, der gelöschte Spieler wird null (anonym). Für Bestand: Spalten freigeben, Fremdschlüssel ersetzen.
alter table public.matches alter column white drop not null;
alter table public.matches alter column black drop not null;
alter table public.matches drop constraint if exists matches_white_fkey;
alter table public.matches add constraint matches_white_fkey foreign key (white) references public.profiles on delete set null;
alter table public.matches drop constraint if exists matches_black_fkey;
alter table public.matches add constraint matches_black_fkey foreign key (black) references public.profiles on delete set null;
create index if not exists matches_white on public.matches (white, created_at desc);
create index if not exists matches_black on public.matches (black, created_at desc);
-- Status (#24): Sweep (active), Kartenstatistik (done) und Aufräumen (abandoned, disputed nach finished_at)
create index if not exists matches_status on public.matches (status, finished_at);
alter table public.matches enable row level security;
drop policy if exists "eigene partien" on public.matches;
create policy "eigene partien" on public.matches for select using (auth.uid() in (white, black));
revoke all on public.matches from anon, authenticated;
grant select on public.matches to anon, authenticated;

-- Signierte Züge gewerteter Partien. Schreiben darf nur die Edge Function „ranked“ (service_role), lesen die Beteiligten.
create table if not exists public.match_records (
  match_id uuid not null references public.matches on delete cascade,
  ply int not null check (ply between 0 and 2000),
  kind text not null check (kind in ('act', 'draw', 'nodraw', 'draft')),
  by text not null check (by in ('w', 'b')),
  action jsonb,
  sig text not null,
  at timestamptz not null default now(),
  primary key (match_id, ply, kind, by)
);
-- Seit wann die Gegenseite den Eintrag haben konnte (selbst eingereicht oder in einer Antwort bekommen)
alter table public.match_records add column if not exists got_at timestamptz;
-- Für Bestand: Schritte beim Abwechselnd-Wählen sind eine eigene Art
alter table public.match_records drop constraint if exists match_records_kind_check;
alter table public.match_records add constraint match_records_kind_check check (kind in ('act', 'draw', 'nodraw', 'draft'));
alter table public.match_records enable row level security;
drop policy if exists "eigene zuege" on public.match_records;
create policy "eigene zuege" on public.match_records for select
  using (exists (select 1 from public.matches m where m.id = match_id and auth.uid() in (m.white, m.black)));
revoke all on public.match_records from anon, authenticated;
grant select on public.match_records to anon, authenticated;

-- Gewertete Partie verbuchen und abschließen. Die Edge Function „ranked“ rechnet die neuen Werte mit
-- src/core/glicko.ts (rateGame); hier wird nur gespeichert. Anti-Farming bleibt hier: dieselbe Paarung zählt
-- höchstens 3-mal in 24 Stunden, danach Delta 0 und rd/vol unverändert (die übergebenen Werte werden ignoriert).
-- Optimistische Sperre: die Function übergibt mit, bei welcher Partienzahl (games) sie gerechnet hat. `games` zählt bei jeder
-- Verbuchung hoch; stimmt sie unter der Zeilensperre nicht mehr, hat eine gleichzeitige Partie desselben Spielers verbucht
-- und der Aufruf scheitert mit 40001, die Function liest neu und rechnet noch einmal (kein verlorenes Update).
drop function if exists public.apply_result(uuid, text);
drop function if exists public.apply_result(uuid, text, int, double precision, double precision, int, double precision, double precision);
create or replace function public.apply_result(
  p_match uuid, p_res text,
  p_rating_w int, p_rd_w double precision, p_vol_w double precision, p_games_w int,
  p_rating_b int, p_rd_b double precision, p_vol_b double precision, p_games_b int
) returns void
language plpgsql security definer set search_path = public as $$
declare
  mt public.matches; pw public.profiles; pb public.profiles;
begin
  select * into mt from public.matches where id = p_match for update;
  if not found or mt.status <> 'active' or mt.white is null or mt.black is null then return; end if;
  if (select count(*) from public.matches where status = 'done' and rating_w is not null
        and finished_at > now() - interval '24 hours'
        and ((white = mt.white and black = mt.black) or (white = mt.black and black = mt.white))) >= 3 then
    update public.matches set status = 'done', result = p_res, delta_w = 0, delta_b = 0, finished_at = now() where id = p_match;
    return;
  end if;
  select * into pw from public.profiles where id = mt.white for update;
  select * into pb from public.profiles where id = mt.black for update;
  if pw.games <> p_games_w or pb.games <> p_games_b then
    raise exception 'profil geändert' using errcode = '40001';
  end if;
  -- ponytail: rating bleibt int (Rundung je Partie), double precision erst bei messbarem Drift
  update public.profiles set rating = p_rating_w, rd = p_rd_w, vol = p_vol_w, games = games + 1,
    wins = wins + (p_res = 'w')::int, draws = draws + (p_res = 'd')::int, losses = losses + (p_res = 'b')::int
    where id = mt.white;
  update public.profiles set rating = p_rating_b, rd = p_rd_b, vol = p_vol_b, games = games + 1,
    wins = wins + (p_res = 'b')::int, draws = draws + (p_res = 'd')::int, losses = losses + (p_res = 'w')::int
    where id = mt.black;
  update public.matches set status = 'done', result = p_res, rating_w = pw.rating, rating_b = pb.rating,
    delta_w = p_rating_w - pw.rating, delta_b = p_rating_b - pb.rating, finished_at = now() where id = p_match;
end $$;
revoke execute on function public.apply_result(uuid, text, int, double precision, double precision, int, int, double precision, double precision, int) from public, anon, authenticated;
grant execute on function public.apply_result(uuid, text, int, double precision, double precision, int, int, double precision, double precision, int) to service_role;

-- Aufräumen (pg_cron jede Minute, siehe unten): Geister aus der Warteschlange, hängende Partien.
-- Gewertet wird nur in der Edge Function „ranked“, die die signierten Züge mit chess.ts nachspielt.
create or replace function public.finalize_stale() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.queue where last_seen < now() - interval '20 seconds';
  update public.matches set status = 'abandoned', finished_at = now()
    where status = 'active' and created_at < now() - interval '6 hours';
end $$;
revoke execute on function public.finalize_stale() from public, anon, authenticated;

-- Schalter für gewertete Partien; dasselbe steht für die Oberfläche in src/lib/rankedOpen.ts (tests/db.test.ts hält beide
-- zusammen). false: keine neuen Suchen, wartende verfallen; laufende Partien werden zu Ende gespielt und gewertet.
create or replace function public.ranked_open() returns boolean language sql immutable as $$ select false $$;
delete from public.queue where not public.ranked_open();

-- In die Warteschlange: passt schon jemand (ähnliche Elo, Fenster wächst mit der Wartezeit), entsteht sofort eine Partie.
create or replace function public.join_queue(p_tc text, p_format text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); my_rating int; opp public.queue; m uuid; white_first boolean := random() < 0.5;
begin
  if me is null then raise exception 'nicht angemeldet'; end if;
  if not public.ranked_open() then raise exception 'gewertete partien pausieren'; end if;
  -- Bedenkzeiten wie TIME_CONTROLS in src/lib/clock.ts, ohne „ohne Uhr“ (tests/db.test.ts hält beide zusammen)
  if p_format is null or p_format not in ('mirror', 'draft', 'free')
    or p_tc is null or p_tc not in ('2+1', '3+0', '3+2', '5+0', '5+3', '10+0', '10+5', '15+10', '30+0') then raise exception 'ungültig'; end if;
  perform public.finalize_stale();
  -- Sperre je Konto: gleichzeitige Aufrufe laufen nacheinander. `no key`, damit Partien anderer weiter auf das Profil verweisen können.
  select rating into my_rating from public.profiles where id = me for no key update;
  -- Zuerst den eigenen Eintrag: wer ihn gerade paart, ist danach fertig und die Partie unten sichtbar
  delete from public.queue where user_id = me;
  if exists (select 1 from public.matches where status = 'active' and me in (white, black)) then
    raise exception 'partie läuft bereits';
  end if;
  select * into opp from public.queue q
    where tc = p_tc and format = p_format and user_id <> me
      and abs(rating - my_rating) <= 150 + extract(epoch from now() - joined_at) * 10
      and not exists (select 1 from public.matches m where m.status = 'active' and q.user_id in (m.white, m.black))
    order by joined_at limit 1 for update skip locked;
  if found then
    delete from public.queue where user_id = opp.user_id;
    insert into public.matches (white, black, room, tc, format)
      values (case when white_first then me else opp.user_id end, case when white_first then opp.user_id else me end,
              substr(md5(gen_random_uuid()::text), 1, 10), p_tc, p_format)
      returning id into m;
    return m;
  end if;
  insert into public.queue (user_id, tc, format, rating) values (me, p_tc, p_format, my_rating);
  return null;
end $$;

-- Noch in der Schlange? Dann null. Sonst die frischeste eigene Partie der letzten 2 Minuten.
-- Frischt dabei das Lebenszeichen auf.
drop function if exists public.poll_queue();
create function public.poll_queue() returns uuid
language plpgsql security definer set search_path = public as $$
begin
  update public.queue set last_seen = now() where user_id = auth.uid();
  if found then return null; end if;
  return (select id from public.matches where auth.uid() in (white, black) and status = 'active'
    and created_at > now() - interval '2 minutes' order by created_at desc limit 1);
end $$;

create or replace function public.leave_queue() returns void
language sql security definer set search_path = public as $$
  delete from public.queue where user_id = auth.uid();
$$;

-- Die alte Ergebnis-Meldung (Übereinstimmung beider Spieler) ist ersetzt durch signierte Züge, siehe Edge Function „ranked“.
drop function if exists public.report_result(uuid, text, jsonb, jsonb);

-- Öffentlichen Schlüssel für die Zugsignaturen an die eigene Seite binden. Nur einmal je Partie.
create or replace function public.register_key(p_match uuid, p_key text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); mt public.matches;
begin
  if p_key !~ '^[A-Za-z0-9+/=]{80,200}$' then raise exception 'ungültig'; end if;
  select * into mt from public.matches where id = p_match for update;
  if not found or mt.status <> 'active' then raise exception 'keine laufende partie'; end if;
  if me = mt.white then update public.matches set key_w = coalesce(key_w, p_key) where id = p_match;
  elsif me = mt.black then update public.matches set key_b = coalesce(key_b, p_key) where id = p_match;
  else raise exception 'nicht beteiligt'; end if;
end $$;

-- Gerätewechsel (#34): Neuer Schlüssel für die eigene Seite der eigenen laufenden Partie. Er gilt ab dem ersten
-- Halbzug ohne gespeicherten Zug in der lückenlosen Folge ab 0 (keys_w/keys_b: Liste {from, key}, bei gleichem from zählt der
-- letzte). Frühere bleiben stehen: Was die Gegenseite damit signiert bekommen hat, gilt weiter (src/core/ranked.ts,
-- signerKey). Ohne ersten Schlüssel wird er der erste. Gibt den Halbzug zurück.
alter table public.matches add column if not exists keys_w jsonb not null default '[]';
alter table public.matches add column if not exists keys_b jsonb not null default '[]';
create or replace function public.switch_key(p_match uuid, p_key text) returns int
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); mt public.matches; p int;
begin
  if me is null then raise exception 'nicht angemeldet'; end if;
  if p_key !~ '^[A-Za-z0-9+/=]{80,200}$' then raise exception 'ungültig'; end if;
  select * into mt from public.matches where id = p_match for update;
  if not found or mt.status <> 'active' then raise exception 'keine laufende partie'; end if;
  p := (select min(n) from generate_series(0, 2001) n where not exists (select 1 from public.match_records
    where match_id = p_match and kind = 'act' and ply = n and action->>'t' is distinct from 'resign'));
  if me is distinct from mt.white and me is distinct from mt.black then raise exception 'nicht beteiligt'; end if;
  -- Der Server prüft Signaturen gegen jeden Schlüssel der Seite: die Liste bleibt kurz
  if jsonb_array_length(case when me = mt.white then mt.keys_w else mt.keys_b end) >= 20 then raise exception 'zu oft gewechselt'; end if;
  if me = mt.white then
    update public.matches set key_w = coalesce(key_w, p_key),
      keys_w = case when key_w is null then keys_w else keys_w || jsonb_build_object('from', p, 'key', p_key) end where id = p_match;
  else
    update public.matches set key_b = coalesce(key_b, p_key),
      keys_b = case when key_b is null then keys_b else keys_b || jsonb_build_object('from', p, 'key', p_key) end where id = p_match;
  end if;
  return p;
end $$;

-- Einträge, die die Edge Function „ranked“ geprüft hat, unter Sperre speichern. p_known: so viele standen beim Prüfen da;
-- sind es inzwischen andere, wird nichts gespeichert (false) und sie prüft neu. Einträge werden nie geändert.
create or replace function public.add_records(p_match uuid, p_known int, p_records jsonb) returns boolean
language plpgsql set search_path = public as $$
begin
  perform 1 from public.matches where id = p_match for update;
  if (select count(*) from public.match_records where match_id = p_match) <> p_known then return false; end if;
  insert into public.match_records (match_id, ply, kind, by, action, sig)
    select p_match, r.ply, r.kind, r.by, nullif(r.action, 'null'::jsonb), r.sig
    from jsonb_to_recordset(p_records) as r(ply int, kind text, by text, action jsonb, sig text);
  return true;
end $$;
revoke execute on function public.add_records(uuid, int, jsonb) from public, anon, authenticated;
grant execute on function public.add_records(uuid, int, jsonb) to service_role;

-- Karten: Erst hinterlegt jede Seite eine Prüfsumme, erst wenn beide liegen, meldet sie ihre Karten samt Nonce. So sieht
-- niemand fremde Karten, bevor er sich festgelegt hat. Bis zur ersten Meldung darf ein neues Gerät seine Prüfsumme ersetzen
-- (es kennt die Nonce des alten nicht), danach ist sie unveränderlich. Ob Meldung und Prüfsumme passen
-- und welche Karten gelten, entscheidet die Edge Function „ranked“; sie füllt loadout_w/b (speist card_winrates()).
-- Ältere Clients rufen report_setup noch auf: Die Hülle bewirkt nichts und hält sie nur fehlerfrei.
create or replace function public.report_setup(p_match uuid, p_lo jsonb) returns void
language sql set search_path = public as $$ select $$;
create or replace function public.commit_setup(p_match uuid, p_commit text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); mt public.matches;
begin
  if p_commit is null or p_commit !~ '^[0-9a-f]{64}$' then raise exception 'ungültig'; end if;
  select * into mt from public.matches where id = p_match for update;
  if not found or mt.status <> 'active' then raise exception 'keine laufende partie'; end if;
  if me is distinct from mt.white and me is distinct from mt.black then raise exception 'nicht beteiligt'; end if;
  if p_commit = (case when me = mt.white then mt.commit_w else mt.commit_b end) then return; end if;
  if mt.setup_w is not null or mt.setup_b is not null then raise exception 'karten schon gemeldet'; end if;
  if me = mt.white then update public.matches set commit_w = p_commit where id = p_match;
  else update public.matches set commit_b = p_commit where id = p_match; end if;
end $$;

-- p_commit: die Prüfsumme zu dieser Meldung; hat inzwischen ein neues Gerät eine andere hinterlegt, zählt nur dessen Meldung.
create or replace function public.report_loadout(p_match uuid, p_lo jsonb, p_nonce text, p_commit text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); mt public.matches; v jsonb;
begin
  -- Nur die gültige Kurzform {evo, hero, champ}, Werte wie sanitizeLoadout() in chess.ts
  -- Typ zuerst und getrennt prüfen: jsonb_object_keys() wirft bei Nicht-Objekten, OR wertet nicht der Reihe nach aus
  if jsonb_typeof(p_lo) is distinct from 'object' then raise exception 'ungültig'; end if;
  if exists (select 1 from jsonb_object_keys(p_lo) k where k not in ('evo', 'hero', 'champ'))
    or coalesce(p_lo->>'evo', 'p') !~ '^[pnbr]$' or coalesce(p_lo->>'hero', 'p') !~ '^[pnbr]$'
    or coalesce(p_lo->>'champ', 'k') !~ '^[kq]$'
    or p_nonce is null or p_nonce !~ '^[0-9a-f]{32}$'
  then raise exception 'ungültig'; end if;
  select * into mt from public.matches where id = p_match for update;
  if not found or mt.status <> 'active' then raise exception 'keine laufende partie'; end if;
  if me is distinct from mt.white and me is distinct from mt.black then raise exception 'nicht beteiligt'; end if;
  if mt.commit_w is null or mt.commit_b is null then raise exception 'prüfsummen fehlen'; end if;
  if p_commit is distinct from (case when me = mt.white then mt.commit_w else mt.commit_b end) then raise exception 'andere prüfsumme hinterlegt'; end if;
  v := p_lo || jsonb_build_object('nonce', p_nonce);
  if me = mt.white then update public.matches set setup_w = coalesce(setup_w, v), setup_at_w = coalesce(setup_at_w, now()) where id = p_match;
  else update public.matches set setup_b = coalesce(setup_b, v), setup_at_b = coalesce(setup_at_b, now()) where id = p_match; end if;
end $$;

-- ---------- Rangliste & Kartenstatistik ----------
-- Verschiedene Gegner in verbuchten Partien. Verbucht ist, was die Wertung ändern durfte: rating_w setzt apply_result nur
-- dort, nicht bei Partien über der Grenze je Paarung. Gelöschte Gegner stehen als null in matches und lassen sich nicht
-- mehr unterscheiden: sie zählen zusammen als genau ein Gegner.
create or replace function public.opponent_count(p_id uuid) returns int
language sql set search_path = public stable as $$
  select (count(distinct opp) + (count(*) > count(opp))::int)::int
  from (select case when white = p_id then black else white end as opp from public.matches
        where (white = p_id or black = p_id) and status = 'done' and rating_w is not null) m
$$;
revoke execute on function public.opponent_count(uuid) from public, anon, authenticated;

-- Der eigene Stand zur Bedingung unten, nur für das eigene Konto.
create or replace function public.my_opponent_count() returns int
language sql security definer set search_path = public stable as $$
  select public.opponent_count(auth.uid())
$$;
revoke execute on function public.my_opponent_count() from public, anon;
grant execute on function public.my_opponent_count() to authenticated;

create or replace function public.leaderboard(p_limit int default 100)
returns table (id uuid, name text, rating int, games int, wins int, draws int, losses int)
language sql security definer set search_path = public stable as $$
  select id, name, rating, games, wins, draws, losses from public.profiles
  where games > 0 and rd <= 110 -- vorläufig ab rd > PROVISIONAL_RD (src/core/glicko.ts), Wert dort ändern = hier ändern
    and public.opponent_count(id) >= 10 -- LEADERBOARD_OPPONENTS (src/lib/rankedOpen.ts), Wert dort ändern = hier ändern
  order by rating desc, games desc limit least(greatest(p_limit, 1), 200);
$$;

-- Index für die Rangliste (where games > 0 order by rating desc)
create index if not exists profiles_rating_idx on public.profiles (rating desc, games desc) where games > 0;

-- Gewinnrate je Karte aus echten gewerteten Partien (für die Balance); Spiegel-Partien zählen nicht (beide Seiten gleiches Loadout)
create or replace function public.card_winrates()
returns table (slot text, kind text, games bigint, score numeric)
language sql security definer set search_path = public stable as $$
  with sides as (
    select loadout_w as lo, case result when 'w' then 1 when 'd' then 0.5 else 0 end as s from public.matches where status = 'done' and format <> 'mirror' and loadout_w is not null
    union all
    select loadout_b, case result when 'b' then 1 when 'd' then 0.5 else 0 end from public.matches where status = 'done' and format <> 'mirror' and loadout_b is not null
  )
  select k.slot, sides.lo->>k.slot, count(*), round(avg(sides.s), 3)
  from sides cross join (values ('evo'), ('hero'), ('champ')) as k(slot)
  where sides.lo->>k.slot is not null
  group by 1, 2 order by 1, 2;
$$;

-- Eigenes Konto löschen (#22): Suche beenden, laufende Partien ohne Wertung abbrechen (der Gegner behält seine Wertung),
-- dann den Anmeldedatensatz löschen. Profil geht per Kaskade mit, abgeschlossene Partien bleiben mit white/black = null.
create or replace function public.delete_account() returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'nicht angemeldet'; end if;
  delete from public.queue where user_id = me;
  update public.matches set status = 'abandoned', finished_at = now() where status = 'active' and me in (white, black);
  delete from auth.users where id = me;
end $$;

-- Eigene Daten als JSON (#23): Profil, eigene Partien, eigene Züge. Vom Gegner nur der Name; keine fremden Schlüssel.
create or replace function public.export_my_data() returns jsonb
language plpgsql security definer set search_path = public stable as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'nicht angemeldet'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'email', (select email from auth.users where id = me),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = me),
    'matches', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'created_at', m.created_at, 'finished_at', m.finished_at, 'status', m.status,
        'tc', m.tc, 'format', m.format, 'result', m.result,
        'color', case when m.white = me then 'w' else 'b' end,
        'opponent_name', (select name from public.profiles o where o.id = case when m.white = me then m.black else m.white end),
        'rating_before', case when m.white = me then m.rating_w else m.rating_b end,
        'rating_change', case when m.white = me then m.delta_w else m.delta_b end,
        'my_key', case when m.white = me then m.key_w else m.key_b end,
        'my_moves', coalesce((
          select jsonb_agg(jsonb_build_object('ply', r.ply, 'kind', r.kind, 'action', r.action, 'at', r.at) order by r.ply, r.kind)
          from public.match_records r
          where r.match_id = m.id and r.by = case when m.white = me then 'w' else 'b' end), '[]'::jsonb)
      ) order by m.created_at)
      from public.matches m where me in (m.white, m.black)), '[]'::jsonb));
end $$;

-- Funktionen sind in Postgres standardmäßig für PUBLIC ausführbar: erst entziehen, dann gezielt erlauben
revoke execute on function public.join_queue(text, text), public.poll_queue(), public.leave_queue(),
  public.register_key(uuid, text), public.switch_key(uuid, text), public.commit_setup(uuid, text), public.report_loadout(uuid, jsonb, text, text), public.report_setup(uuid, jsonb), public.delete_account(), public.export_my_data(), public.handle_new_user() from public, anon;
grant execute on function public.join_queue(text, text), public.poll_queue(), public.leave_queue(),
  public.register_key(uuid, text), public.switch_key(uuid, text), public.commit_setup(uuid, text), public.report_loadout(uuid, jsonb, text, text), public.report_setup(uuid, jsonb), public.delete_account(), public.export_my_data() to authenticated;

-- Löschfristen (#24): die Frist steht nur hier. Signierte Züge beendeter Partien und abgebrochene/strittige Partien
-- verfallen nach 30 Tagen; Ergebnis, Wertung und Wertungsänderung abgeschlossener Partien bleiben. Laufende Partien nie.
create or replace function public.cleanup_old_data() returns void
language plpgsql security definer set search_path = public as $$
declare keep interval := interval '30 days';
begin
  delete from public.match_records r using public.matches m
    where m.id = r.match_id and m.status = 'done' and m.finished_at < now() - keep;
  delete from public.matches where status in ('abandoned', 'disputed') and finished_at < now() - keep; -- match_records per Kaskade
end $$;
revoke execute on function public.cleanup_old_data() from public, anon, authenticated;

-- ---------- Zeitgesteuert (pg_cron) ----------
-- Aufräumen jede Minute, auch wenn gerade niemand sucht. cron.schedule mit gleichem Namen ersetzt den Job.
create extension if not exists pg_cron;
select cron.schedule('ga-finalize-stale', '* * * * *', 'select public.finalize_stale()');
-- Löschfristen einmal täglich (Frist in cleanup_old_data)
select cron.schedule('ga-cleanup-old-data', '17 3 * * *', 'select public.cleanup_old_data()');
-- Partien auf Zeit und Abwesenheit prüfen: ruft die Edge Function „ranked“ auf. Braucht pg_net und zwei
-- Einträge im Vault (Schritt 8 in docs/ONLINE.md). Fehlen sie, schlägt nur dieser Job fehl.
create extension if not exists pg_net;
select cron.schedule('ga-ranked-sweep', '* * * * *', $cron$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'ga_project_url') || '/functions/v1/ranked',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-sweep-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ga_sweep_secret')),
    body := '{"sweep": true}'::jsonb)
$cron$);
grant execute on function public.leaderboard(int), public.card_winrates() to anon, authenticated;

-- ---------- Anonyme Tageszähler (#25) und Statistik für Admins (#27) ----------
-- Nur Tag, Ereignis, grober Schlüssel und Anzahl: keine IDs, IPs oder Uhrzeiten. Schreiben nur über count_event,
-- lesen nur über admin_stats; die Tabelle selbst ist für anon und authenticated gesperrt (RLS ohne Policy plus revoke).
create table if not exists public.daily_counts (
  day date not null default current_date,
  event text not null,
  key text not null default '',
  n bigint not null default 0,
  primary key (day, event, key)
);
alter table public.daily_counts enable row level security;
revoke all on public.daily_counts from anon, authenticated;

-- Feste Ereignisliste; Spielschlüssel sind Modus/Format, Fehlerschlüssel gekürzter Fehlertyp (counter.ts).
create or replace function public.count_event(p_event text, p_key text default '') returns void
language plpgsql security definer set search_path = public as $$
declare k text := coalesce(p_key, ''); start bigint := 1;
begin
  if not (
    (p_event in ('game_start', 'game_end', 'game_abort') and k ~ '^(local|bot|online|ranked)/(mirror|draft|free)$')
    or (p_event = 'error' and k ~ '^[A-Za-z]{1,30}(: [^\n]{1,48})?$')
    or (p_event = 'return_visit' and k = '')
  ) then raise exception 'unbekanntes Ereignis'; end if;
  -- Fehlertypen pro Tag begrenzen, damit niemand die Tabelle mit Zufallstexten füllt. Ist die Liste voll, ersetzt ein neuer
  -- Typ den seltensten und zählt ab dessen Anzahl weiter (Space-Saving): häufige Typen bleiben, n Ersetzter ist eine Obergrenze.
  if p_event = 'error' and not exists (select 1 from public.daily_counts where day = current_date and event = p_event and key = k)
     and (select count(*) from public.daily_counts where day = current_date and event = 'error') >= 200 then
    delete from public.daily_counts where (day, event, key) = (select day, event, key from public.daily_counts
      where day = current_date and event = 'error' order by n limit 1 for update skip locked)
      returning n + 1 into start;
    if not found then return; end if; -- alle Zeilen gerade gesperrt
  end if;
  insert into public.daily_counts (day, event, key, n) values (current_date, p_event, k, start)
    on conflict (day, event, key) do update set n = public.daily_counts.n + 1;
end $$;
revoke execute on function public.count_event(text, text) from public;
grant execute on function public.count_event(text, text) to anon, authenticated;

-- Admin-Kennzeichen: Clients können es nicht ändern (`grant update (name)` oben). Der Maintainer setzt es einmal im SQL Editor
-- (docs/SUPABASE-CHECKLIST.md).
alter table public.profiles add column if not exists is_admin boolean not null default false;
-- Lesen: die öffentliche Leseregel gilt zeilenweise für alle, darum nur ausgewählte Spalten freigeben (is_admin nicht).
-- Wer Admin ist, prüft der Client über is_admin() (nur für das eigene Konto).
revoke select on public.profiles from anon, authenticated;
grant select (id, name, rating, rd, vol, games, wins, draws, losses, created_at) on public.profiles to anon, authenticated;
create or replace function public.is_admin() returns boolean
language sql security definer set search_path = public stable as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false)
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Fragt der Client nach dem Anmelden noch nach einem Namen? Nur für das eigene Konto.
create or replace function public.name_pending() returns boolean
language sql security definer set search_path = public stable as $$
  select coalesce((select p.name_pending from public.profiles p where p.id = auth.uid()), false)
$$;
revoke execute on function public.name_pending() from public, anon;
grant execute on function public.name_pending() to authenticated;

-- Zähler der letzten 30 Tage, nur für Admins; alle anderen bekommen einen Fehler.
create or replace function public.admin_stats() returns table (day date, event text, key text, n bigint)
language plpgsql security definer set search_path = public stable as $$
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin) then
    raise exception 'nur für Admins' using errcode = '42501';
  end if;
  return query select c.day, c.event, c.key, c.n from public.daily_counts c
    where c.day >= current_date - 29 order by c.day desc, c.event, c.key;
end $$;
revoke execute on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;
-- ---------- TURN (#6) ----------
-- Schalter und Zähler der Edge Function „turn“; alles nur für service_role. Die Grenzen stehen nur hier:
-- 50 GB (turn_limit_bytes) ausgelieferte Daten (weit unter dem Freikontingent von Cloudflare), Verbrauch höchstens 5 Minuten alt,
-- 200 Ausgaben je Tag, davon 10 je Anschluss. Ist die letzte Prüfung älter als 15 Minuten, werden auch die noch gültigen
-- Zugangsdaten widerrufen (kürzere Ausfälle trennen keine laufende Partie). Ganz abschalten: update public.turn_state set enabled = false;
create table if not exists public.turn_state (
  id boolean primary key default true check (id),
  enabled boolean not null default true,
  usage_bytes bigint,
  checked_at timestamptz,
  day date,
  issued int not null default 0
);
insert into public.turn_state (id) values (true) on conflict do nothing;
-- Ausgegebene, noch gültige Zugangsdaten (nur der Benutzername), damit sie widerrufen werden können
create table if not exists public.turn_credentials (
  username text primary key,
  expires_at timestamptz not null,
  revoked boolean not null default false
);
-- Ausgaben je Anschluss und Tag; client ist ein HMAC aus Tag und IP, keine IP
create table if not exists public.turn_clients (
  day date not null,
  client text not null,
  n int not null,
  primary key (day, client)
);
alter table public.turn_state enable row level security;
alter table public.turn_credentials enable row level security;
alter table public.turn_clients enable row level security;
revoke all on public.turn_state, public.turn_credentials, public.turn_clients from anon, authenticated;

create or replace function public.turn_limit_bytes() returns bigint language sql immutable set search_path = public as $$
  select 50000000000::bigint
$$;

create or replace function public.turn_open() returns boolean language sql stable set search_path = public as $$
  select coalesce((select enabled and usage_bytes < public.turn_limit_bytes() and checked_at > now() - interval '5 minutes' from public.turn_state), false)
$$;

-- Vor der Ausgabe: unter Sperre prüfen und zählen. 'ok' oder der Grund der Ablehnung.
create or replace function public.turn_reserve(p_client text) returns text
language plpgsql set search_path = public as $$
declare s public.turn_state;
begin
  select * into s from public.turn_state for update;
  if not found or not s.enabled then return 'off'; end if;
  if s.usage_bytes >= public.turn_limit_bytes() then return 'limit'; end if;
  if not public.turn_open() then return 'stale'; end if;
  if s.day is distinct from current_date then s.issued := 0; end if;
  if s.issued >= 200 then return 'daily'; end if;
  if exists (select 1 from public.turn_clients where day = current_date and client = p_client and n >= 10) then return 'client'; end if;
  insert into public.turn_clients (day, client, n) values (current_date, p_client, 1)
    on conflict (day, client) do update set n = public.turn_clients.n + 1;
  update public.turn_state set day = current_date, issued = s.issued + 1 where id;
  return 'ok';
end $$;

-- Nach dem Abruf bei Cloudflare: merken und unter derselben Sperre noch einmal prüfen (false: sofort widerrufen)
create or replace function public.turn_store(p_username text, p_expires timestamptz) returns boolean
language plpgsql set search_path = public as $$
begin
  perform 1 from public.turn_state for update;
  insert into public.turn_credentials (username, expires_at) values (p_username, p_expires) on conflict do nothing;
  return public.turn_open();
end $$;

-- Minutenlauf: Verbrauch eintragen (null: nicht abrufbar, der alte Stand veraltet) und die zu widerrufenden Namen holen
create or replace function public.turn_report(p_bytes bigint) returns text[]
language plpgsql set search_path = public as $$
begin
  update public.turn_state set usage_bytes = p_bytes, checked_at = now() where p_bytes is not null;
  delete from public.turn_credentials where expires_at <= now();
  delete from public.turn_clients where day < current_date;
  return array(select c.username from public.turn_credentials c, public.turn_state s
    where not c.revoked and (not s.enabled or coalesce(s.usage_bytes, 0) >= public.turn_limit_bytes()
      or s.checked_at < now() - interval '15 minutes'));
end $$;

create or replace function public.turn_revoked(p_username text) returns void
language sql set search_path = public as $$
  update public.turn_credentials set revoked = true where username = p_username
$$;

revoke execute on function public.turn_limit_bytes(), public.turn_open(), public.turn_reserve(text), public.turn_store(text, timestamptz), public.turn_report(bigint), public.turn_revoked(text) from public, anon, authenticated;
grant execute on function public.turn_limit_bytes(), public.turn_open(), public.turn_reserve(text), public.turn_store(text, timestamptz), public.turn_report(bigint), public.turn_revoked(text) to service_role;

-- Verbrauch jede Minute prüfen (dieselben Vault-Einträge wie ga-ranked-sweep)
select cron.schedule('ga-turn-sweep', '* * * * *', $cron$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'ga_project_url') || '/functions/v1/turn',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-sweep-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ga_sweep_secret')),
    body := '{"sweep": true}'::jsonb)
$cron$);

-- Deploy-Sperre (scripts/schema-check.ts): welche Spalten authenticated/service_role lesen und welche RPCs sie aufrufen dürfen,
-- als „rolle col tabelle.spalte“ und „rolle rpc name(argumentnamen)“. Nur Katalogdaten, die auch in dieser Datei stehen; läuft als Aufrufer.
create or replace function public.schema_info() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select r.rol || ' col ' || c.relname || '.' || a.attname as x
      from (values ('authenticated'::name), ('service_role'::name)) r(rol)
      cross join pg_catalog.pg_class c
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
      join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
      where c.relkind in ('r', 'v', 'p') and pg_catalog.has_column_privilege(r.rol, c.oid, a.attnum, 'SELECT')
    union all
    select r.rol || ' rpc ' || p.proname || '(' || pg_catalog.array_to_string(coalesce(p.proargnames, '{}'), ',') || ')'
      from (values ('authenticated'::name), ('service_role'::name)) r(rol)
      cross join pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace and n.nspname = 'public'
      where pg_catalog.has_function_privilege(r.rol, p.oid, 'EXECUTE')
  ) t
$$;
grant execute on function public.schema_info() to anon, authenticated;

-- Stand dieser Datei (scripts/schema-check.ts vergleicht ihn live). Steht am Ende, damit er erst gilt, wenn alles davor gelaufen ist.
-- Nach jeder Änderung nennt tests/schema.test.ts den neuen Wert.
create or replace function public.schema_version() returns text
language sql immutable set search_path = '' as $$ select '95dc3add0436'::text $$;
grant execute on function public.schema_version() to anon, authenticated;
