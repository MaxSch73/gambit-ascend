-- Gambit Ascend: Datenbank für Konten, Warteschlange, gewertete Partien und Rangliste.
-- Einmal komplett im Supabase SQL Editor ausführen. Erneutes Ausführen ist gefahrlos (idempotent).
--
-- Sicherheitsmodell: Clients lesen Profile und eigene Partien direkt (RLS), schreiben aber nur ihren Namen.
-- Alles andere (Warteschlange, Ergebnis, Elo) läuft über die SECURITY-DEFINER-Funktionen unten.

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
revoke update on public.profiles from anon, authenticated;
grant update (name) on public.profiles to authenticated;

-- Neues Konto bekommt automatisch ein Profil (Name aus der Registrierung oder „Spieler-xxxx“)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare n text := left(trim(coalesce(new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'full_name', '')), 20);
begin
  if char_length(n) < 2 then n := 'Spieler-' || left(new.id::text, 4); end if;
  insert into public.profiles (id, name) values (new.id, n) on conflict (id) do nothing;
  return new;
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
alter table public.queue enable row level security; -- keine Policies: nur über Funktionen

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  white uuid not null references public.profiles on delete cascade,
  black uuid not null references public.profiles on delete cascade,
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
create index if not exists matches_white on public.matches (white, created_at desc);
create index if not exists matches_black on public.matches (black, created_at desc);
alter table public.matches enable row level security;
drop policy if exists "eigene partien" on public.matches;
create policy "eigene partien" on public.matches for select using (auth.uid() in (white, black));

-- Elo verbuchen (K = 40 für die ersten 20 Partien, danach 20), Partie abschließen
create or replace function public.apply_result(p_match uuid, p_res text) returns void
language plpgsql security definer set search_path = public as $$
declare
  mt public.matches; pw public.profiles; pb public.profiles;
  sw numeric; ew numeric; dw int; db int;
begin
  select * into mt from public.matches where id = p_match for update;
  if not found or mt.status <> 'active' then return; end if;
  select * into pw from public.profiles where id = mt.white for update;
  select * into pb from public.profiles where id = mt.black for update;
  sw := case p_res when 'w' then 1 when 'b' then 0 else 0.5 end;
  ew := 1 / (1 + power(10, (pb.rating - pw.rating) / 400.0));
  dw := round((case when pw.games < 20 then 40 else 20 end) * (sw - ew));
  db := round((case when pb.games < 20 then 40 else 20 end) * ((1 - sw) - (1 - ew)));
  update public.profiles set rating = rating + dw, games = games + 1,
    wins = wins + (p_res = 'w')::int, draws = draws + (p_res = 'd')::int, losses = losses + (p_res = 'b')::int
    where id = mt.white;
  update public.profiles set rating = rating + db, games = games + 1,
    wins = wins + (p_res = 'b')::int, draws = draws + (p_res = 'd')::int, losses = losses + (p_res = 'w')::int
    where id = mt.black;
  update public.matches set status = 'done', result = p_res, rating_w = pw.rating, rating_b = pb.rating,
    delta_w = dw, delta_b = db, finished_at = now() where id = p_match;
end $$;
revoke execute on function public.apply_result(uuid, text) from public, anon, authenticated;

-- Hängende Partien abschließen: eine einzelne Meldung gilt nach 10 Minuten, ganz ohne Meldung verfällt die Partie nach 6 Stunden.
-- ponytail: Ergebnis per Übereinstimmung beider Spieler statt Nachrechnen der Züge auf dem Server.
-- Wer betrügen will, braucht einen Gegner, der nie meldet. Upgrade: Edge Function, die die Züge mit chess.ts nachspielt.
create or replace function public.finalize_stale() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id, coalesce(claim_w, claim_b) as c from public.matches
           where status = 'active' and (claim_w is null) <> (claim_b is null) and claimed_at < now() - interval '10 minutes'
  loop
    perform public.apply_result(r.id, r.c);
  end loop;
  update public.matches set status = 'abandoned', finished_at = now()
    where status = 'active' and claim_w is null and claim_b is null and created_at < now() - interval '6 hours';
end $$;
revoke execute on function public.finalize_stale() from public, anon, authenticated;

-- In die Warteschlange: passt schon jemand (ähnliche Elo, Fenster wächst mit der Wartezeit), entsteht sofort eine Partie.
create or replace function public.join_queue(p_tc text, p_format text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); my_rating int; opp public.queue; m uuid; white_first boolean := random() < 0.5;
begin
  if me is null then raise exception 'nicht angemeldet'; end if;
  if p_format not in ('mirror', 'draft', 'free') or p_tc !~ '^[a-z0-9+]{1,8}$' then raise exception 'ungültig'; end if;
  perform public.finalize_stale();
  select rating into my_rating from public.profiles where id = me;
  delete from public.queue where user_id = me;
  select * into opp from public.queue
    where tc = p_tc and format = p_format and user_id <> me
      and abs(rating - my_rating) <= 150 + extract(epoch from now() - joined_at) * 10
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
create or replace function public.poll_queue() returns uuid
language sql security definer set search_path = public stable as $$
  select case when exists (select 1 from public.queue where user_id = auth.uid()) then null else (
    select id from public.matches where auth.uid() in (white, black) and status = 'active'
      and created_at > now() - interval '2 minutes' order by created_at desc limit 1) end;
$$;

create or replace function public.leave_queue() returns void
language sql security definer set search_path = public as $$
  delete from public.queue where user_id = auth.uid();
$$;

-- Ergebnis melden. Stimmen beide Meldungen überein, wird sofort gewertet; widersprechen sie sich, gibt es keine Wertung.
create or replace function public.report_result(p_match uuid, p_res text, p_loadout_w jsonb, p_loadout_b jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); mt public.matches;
begin
  if p_res not in ('w', 'b', 'd') then raise exception 'ungültig'; end if;
  select * into mt from public.matches where id = p_match for update;
  if not found or mt.status <> 'active' then return; end if;
  if me = mt.white then
    update public.matches set claim_w = p_res, claimed_at = coalesce(claimed_at, now()) where id = p_match;
  elsif me = mt.black then
    update public.matches set claim_b = p_res, claimed_at = coalesce(claimed_at, now()) where id = p_match;
  else
    raise exception 'nicht beteiligt';
  end if;
  -- Loadouts nur für die Kartenstatistik, darum nur gültige Kurzform übernehmen
  if jsonb_typeof(p_loadout_w) = 'object' and jsonb_typeof(p_loadout_b) = 'object' and pg_column_size(p_loadout_w) + pg_column_size(p_loadout_b) < 400 then
    update public.matches set loadout_w = coalesce(loadout_w, p_loadout_w), loadout_b = coalesce(loadout_b, p_loadout_b) where id = p_match;
  end if;
  select * into mt from public.matches where id = p_match;
  if mt.claim_w is not null and mt.claim_b is not null then
    if mt.claim_w = mt.claim_b then perform public.apply_result(p_match, mt.claim_w);
    else update public.matches set status = 'disputed', finished_at = now() where id = p_match;
    end if;
  end if;
end $$;

-- ---------- Rangliste & Kartenstatistik ----------
create or replace function public.leaderboard(p_limit int default 100)
returns table (id uuid, name text, rating int, games int, wins int, draws int, losses int)
language sql security definer set search_path = public stable as $$
  select id, name, rating, games, wins, draws, losses from public.profiles
  where games > 0 order by rating desc, games desc limit least(greatest(p_limit, 1), 200);
$$;

-- Gewinnrate je Karte aus echten gewerteten Partien (für die Balance)
create or replace function public.card_winrates()
returns table (slot text, kind text, games bigint, score numeric)
language sql security definer set search_path = public stable as $$
  with sides as (
    select loadout_w as lo, case result when 'w' then 1 when 'd' then 0.5 else 0 end as s from public.matches where status = 'done' and loadout_w is not null
    union all
    select loadout_b, case result when 'b' then 1 when 'd' then 0.5 else 0 end from public.matches where status = 'done' and loadout_b is not null
  )
  select k.slot, sides.lo->>k.slot, count(*), round(avg(sides.s), 3)
  from sides cross join (values ('evo'), ('hero'), ('champ')) as k(slot)
  where sides.lo->>k.slot is not null
  group by 1, 2 order by 1, 2;
$$;

-- Funktionen sind in Postgres standardmäßig für PUBLIC ausführbar: erst entziehen, dann gezielt erlauben
revoke execute on function public.join_queue(text, text), public.poll_queue(), public.leave_queue(),
  public.report_result(uuid, text, jsonb, jsonb), public.handle_new_user() from public, anon;
grant execute on function public.join_queue(text, text), public.poll_queue(), public.leave_queue(),
  public.report_result(uuid, text, jsonb, jsonb) to authenticated;
grant execute on function public.leaderboard(int), public.card_winrates() to anon, authenticated;
