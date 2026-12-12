-- Fourth: day 2, the loop that runs itself.
-- Weekly repeats, cost split, member removal, notification plumbing and a 10-minute scheduler.

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- Private schema: only the service role (the app's server) can read it --------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.app_config (
  key text primary key,
  value text not null
);

-- One-time tokens the scheduler sends with each tick, so the app can trust the call
-- without a shared secret that someone has to copy around.
create table if not exists private.cron_tokens (
  token text primary key,
  created_at timestamptz not null default now()
);

grant usage on schema private to service_role;
grant all on all tables in schema private to service_role;

-- Games: weekly repeat ---------------------------------------------------------------
alter table public.games
  add column repeats_weekly boolean not null default false,
  add column previous_game_id uuid references public.games (id) on delete set null;
create unique index games_next_week_idx on public.games (previous_game_id) where previous_game_id is not null;

-- Cost split: who has paid ---------------------------------------------------------------
alter table public.game_participants add column paid_at timestamptz;

-- How players pay the organizer (e.g. "Venmo @jon"), shown on each game.
alter table public.groups add column pay_note text check (char_length(pay_note) <= 80);

-- Reminders preferences ------------------------------------------------------------------
alter table public.profiles add column email_reminders boolean not null default true;

-- Recreate the roster view so it exposes paid_at.
drop view if exists public.game_roster;
create view public.game_roster with (security_invoker = true) as
select
  gp.game_id,
  gp.user_id,
  p.display_name,
  gp.status,
  gp.queued_at,
  gp.paid_at,
  case when gp.status = 'in' then row_number() over (partition by gp.game_id, gp.status order by gp.queued_at, gp.user_id) end as position,
  case when gp.status = 'in'
       then row_number() over (partition by gp.game_id, gp.status order by gp.queued_at, gp.user_id) <= g.spots
       else false end as confirmed
from public.game_participants gp
join public.games g on g.id = gp.game_id
join public.profiles p on p.id = gp.user_id;

-- Web push subscriptions (one per device) ---------------------------------------------------
create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy "push: own rows" on public.push_subscriptions for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- What we've already sent, so every reminder goes out once -----------------------------------
create table public.notifications_sent (
  game_id uuid not null references public.games (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  sent_at timestamptz not null default now(),
  primary key (game_id, user_id, kind)
);
alter table public.notifications_sent enable row level security;
-- No policies: only the server (service role) reads or writes it.

-- RPCs ----------------------------------------------------------------------------------------

create or replace function public.create_game(p_group uuid, p_starts_at timestamptz, p_club uuid default null,
                                              p_duration int default 90, p_spots int default null,
                                              p_price_cents int default null, p_notes text default null,
                                              p_organizer_in boolean default true, p_repeats_weekly boolean default false)
returns public.games language plpgsql security definer set search_path = public as $$
declare gr public.groups; g public.games;
begin
  if not public.is_group_organizer(p_group) then raise exception 'Only organizers can propose games'; end if;
  select * into gr from public.groups where id = p_group;
  insert into public.games (group_id, organizer_id, club_id, starts_at, duration_min, spots, level_min, level_max,
                            price_cents, notes, repeats_weekly)
  values (p_group, auth.uid(), coalesce(p_club, gr.default_club_id), p_starts_at, coalesce(p_duration, 90),
          coalesce(p_spots, gr.default_spots), gr.level_min, gr.level_max, coalesce(p_price_cents, gr.default_price_cents),
          p_notes, coalesce(p_repeats_weekly, false))
  returning * into g;
  if p_organizer_in then
    insert into public.game_participants (game_id, user_id, status) values (g.id, auth.uid(), 'in');
  end if;
  return g;
end;
$$;
drop function if exists public.create_game(uuid, timestamptz, uuid, int, int, int, text, boolean);

-- Copy a game to the same time next week (idempotent: returns the existing copy if there is one).
-- Used by the "Same time next week" button and by the scheduler for weekly games.
create or replace function private.copy_to_next_week(p_game uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare g public.games; next_id uuid;
begin
  select id into next_id from public.games where previous_game_id = p_game;
  if next_id is not null then return next_id; end if;
  select * into g from public.games where id = p_game;
  insert into public.games (group_id, organizer_id, club_id, starts_at, duration_min, spots, level_min, level_max,
                            price_cents, notes, repeats_weekly, previous_game_id)
  values (g.group_id, g.organizer_id, g.club_id, g.starts_at + interval '7 days', g.duration_min, g.spots,
          g.level_min, g.level_max, g.price_cents, g.notes, g.repeats_weekly, g.id)
  on conflict do nothing
  returning id into next_id;
  if next_id is null then
    select id into next_id from public.games where previous_game_id = p_game;
  elsif exists (select 1 from public.game_participants where game_id = p_game and user_id = g.organizer_id and status = 'in') then
    insert into public.game_participants (game_id, user_id, status) values (next_id, g.organizer_id, 'in');
  end if;
  return next_id;
end;
$$;

create or replace function public.repeat_game(p_game uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from public.games where id = p_game;
  if gid is null or not public.is_group_organizer(gid) then raise exception 'Only organizers can repeat a game'; end if;
  return private.copy_to_next_week(p_game);
end;
$$;

create or replace function public.update_game(p_game uuid, p_booking_status text default null, p_court_label text default null,
                                              p_status text default null, p_repeats_weekly boolean default null)
returns void language plpgsql security definer set search_path = public as $$
declare g public.games;
begin
  select * into g from public.games where id = p_game;
  if g.id is null or not public.is_group_organizer(g.group_id) then raise exception 'Only organizers can change this game'; end if;
  update public.games set
    booking_status = coalesce(p_booking_status, booking_status),
    court_label = coalesce(p_court_label, court_label),
    status = coalesce(p_status, status),
    repeats_weekly = coalesce(p_repeats_weekly, repeats_weekly)
  where id = p_game;
end;
$$;
drop function if exists public.update_game(uuid, text, text, text);

-- Mark someone as paid (the organizer for anyone, a player for themselves).
create or replace function public.set_paid(p_game uuid, p_user uuid, p_paid boolean)
returns void language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from public.games where id = p_game;
  if gid is null then raise exception 'Game not found'; end if;
  if p_user <> auth.uid() and not public.is_group_organizer(gid) then
    raise exception 'Only the organizer can mark someone else as paid';
  end if;
  update public.game_participants set paid_at = case when p_paid then now() else null end
  where game_id = p_game and user_id = p_user;
end;
$$;

-- Organizers can remove a member. Their answers to upcoming games are removed too.
create or replace function public.remove_member(p_group uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_group_organizer(p_group) then raise exception 'Only organizers can remove members'; end if;
  if exists (select 1 from public.groups where id = p_group and owner_id = p_user) then
    raise exception 'The group owner can''t be removed';
  end if;
  delete from public.game_participants gp using public.games g
  where gp.game_id = g.id and g.group_id = p_group and gp.user_id = p_user and g.starts_at > now();
  delete from public.group_members where group_id = p_group and user_id = p_user;
end;
$$;

create or replace function public.update_group_pay_note(p_group uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_group_organizer(p_group) then raise exception 'Only organizers can change this'; end if;
  update public.groups set pay_note = nullif(trim(p_note), '') where id = p_group;
end;
$$;

-- Scheduler ----------------------------------------------------------------------------------
-- Every 10 minutes: roll weekly games forward, then ask the app to send due reminders.
create or replace function private.cron_tick()
returns void language plpgsql security definer set search_path = public as $$
declare site text; tok text; r record;
begin
  -- Weekly games: once a repeating game is less than 6 days away, post next week's copy.
  for r in select id from public.games g
           where g.repeats_weekly and g.status <> 'cancelled' and g.starts_at < now() + interval '6 days'
             and not exists (select 1 from public.games n where n.previous_game_id = g.id) loop
    perform private.copy_to_next_week(r.id);
  end loop;

  delete from private.cron_tokens where created_at < now() - interval '1 hour';
  select value into site from private.app_config where key = 'site_url';
  if site is null then return; end if;
  tok := encode(extensions.gen_random_bytes(24), 'hex');
  insert into private.cron_tokens (token) values (tok);
  perform net.http_post(
    url := rtrim(site, '/') || '/api/cron/tick',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-token', tok),
    body := '{}'::jsonb
  );
end;
$$;

-- The app's server calls this to check a tick token (single use).
create or replace function public.claim_cron_token(p_token text)
returns boolean language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  delete from private.cron_tokens where token = p_token and created_at > now() - interval '15 minutes'
  returning true into ok;
  return coalesce(ok, false);
end;
$$;
revoke execute on function public.claim_cron_token(text) from public, anon, authenticated;
grant execute on function public.claim_cron_token(text) to service_role;

-- Web push keys live in the private config; generated by the app on first use.
create or replace function public.get_config(p_key text)
returns text language sql stable security definer set search_path = public as $$
  select value from private.app_config where key = p_key;
$$;
create or replace function public.set_config_once(p_key text, p_value text)
returns text language plpgsql security definer set search_path = public as $$
declare v text;
begin
  insert into private.app_config (key, value) values (p_key, p_value) on conflict (key) do nothing;
  select value into v from private.app_config where key = p_key;
  return v;
end;
$$;
revoke execute on function public.get_config(text) from public, anon, authenticated;
revoke execute on function public.set_config_once(text, text) from public, anon, authenticated;
grant execute on function public.get_config(text) to service_role;
grant execute on function public.set_config_once(text, text) to service_role;

revoke execute on function private.cron_tick() from public;
revoke execute on function private.copy_to_next_week(uuid) from public;

select cron.schedule('fourth-tick', '*/10 * * * *', 'select private.cron_tick()');
