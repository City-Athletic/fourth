-- Fourth: core schema for day 1 (profiles, clubs, groups, games, responses)

create extension if not exists pgcrypto;

-- Helpers ------------------------------------------------------------------
create or replace function public.short_code(n int default 10)
returns text language sql volatile as $$
  select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', 1 + floor(random() * 31)::int, 1), '')
  from generate_series(1, n);
$$;

create or replace function public.is_anonymous_user()
returns boolean language sql stable as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);
$$;

-- Profiles -----------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  side_pref text check (side_pref in ('left', 'right', 'both')),
  seed_level numeric(3, 2) check (seed_level between 0 and 7),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(trim(new.raw_user_meta_data ->> 'display_name'), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Clubs ----------------------------------------------------------------------
create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  area text,
  city text not null default 'Miami',
  timezone text not null default 'America/New_York',
  playtomic_url text,
  created_at timestamptz not null default now()
);

-- Groups ---------------------------------------------------------------------
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  invite_code text not null unique default public.short_code(10),
  default_club_id uuid references public.clubs (id),
  level_min numeric(3, 2) check (level_min between 0 and 7),
  level_max numeric(3, 2) check (level_max between 0 and 7),
  default_spots int not null default 4 check (default_spots between 2 and 8),
  default_price_cents int check (default_price_cents >= 0),
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('organizer', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id);

create or replace function public.is_group_member(gid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_members where group_id = gid and user_id = auth.uid());
$$;

create or replace function public.is_group_organizer(gid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_members where group_id = gid and user_id = auth.uid() and role = 'organizer');
$$;

create or replace function public.shares_group_with(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.group_members a
    join public.group_members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and b.user_id = other
  );
$$;

-- Games ----------------------------------------------------------------------
create table public.games (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  organizer_id uuid not null references public.profiles (id),
  club_id uuid references public.clubs (id),
  starts_at timestamptz not null,
  duration_min int not null default 90 check (duration_min between 30 and 240),
  spots int not null default 4 check (spots between 2 and 8),
  level_min numeric(3, 2),
  level_max numeric(3, 2),
  price_cents int check (price_cents >= 0),
  notes text check (char_length(notes) <= 280),
  status text not null default 'open' check (status in ('open', 'cancelled', 'played')),
  booking_status text not null default 'none' check (booking_status in ('none', 'booked')),
  court_label text check (char_length(court_label) <= 40),
  created_at timestamptz not null default now()
);
create index games_group_idx on public.games (group_id, starts_at);

-- One row per person who answered. 'in' rows are ordered by queued_at:
-- the first `spots` are confirmed, the rest are on the bench (waitlist).
create table public.game_participants (
  game_id uuid not null references public.games (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null check (status in ('in', 'out')),
  queued_at timestamptz not null default clock_timestamp(),
  responded_at timestamptz not null default now(),
  primary key (game_id, user_id)
);

create or replace view public.game_roster with (security_invoker = true) as
select
  gp.game_id,
  gp.user_id,
  p.display_name,
  gp.status,
  gp.queued_at,
  case when gp.status = 'in' then row_number() over (partition by gp.game_id, gp.status order by gp.queued_at, gp.user_id) end as position,
  case when gp.status = 'in'
       then row_number() over (partition by gp.game_id, gp.status order by gp.queued_at, gp.user_id) <= g.spots
       else false end as confirmed
from public.game_participants gp
join public.games g on g.id = gp.game_id
join public.profiles p on p.id = gp.user_id;

-- RPCs -----------------------------------------------------------------------
create or replace function public.create_group(p_name text, p_club uuid default null, p_level_min numeric default null,
                                               p_level_max numeric default null, p_price_cents int default null)
returns public.groups language plpgsql security definer set search_path = public as $$
declare g public.groups;
begin
  if auth.uid() is null or public.is_anonymous_user() then
    raise exception 'Sign in with your email to create a group';
  end if;
  insert into public.groups (name, owner_id, default_club_id, level_min, level_max, default_price_cents)
  values (trim(p_name), auth.uid(), p_club, p_level_min, p_level_max, p_price_cents)
  returning * into g;
  insert into public.group_members (group_id, user_id, role) values (g.id, auth.uid(), 'organizer');
  return g;
end;
$$;

create or replace function public.group_preview(p_code text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'id', g.id, 'name', g.name,
    'club', c.name,
    'members', (select count(*) from public.group_members m where m.group_id = g.id),
    'organizer', (select display_name from public.profiles where id = g.owner_id)
  )
  from public.groups g left join public.clubs c on c.id = g.default_club_id
  where g.invite_code = p_code;
$$;

create or replace function public.join_group(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select id into gid from public.groups where invite_code = p_code;
  if gid is null then raise exception 'Invite link not found'; end if;
  insert into public.group_members (group_id, user_id) values (gid, auth.uid()) on conflict do nothing;
  return gid;
end;
$$;

create or replace function public.game_preview(p_game uuid)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'id', g.id, 'group_name', gr.name, 'club', c.name, 'timezone', coalesce(c.timezone, 'America/New_York'),
    'starts_at', g.starts_at, 'duration_min', g.duration_min, 'spots', g.spots,
    'level_min', g.level_min, 'level_max', g.level_max, 'price_cents', g.price_cents,
    'status', g.status, 'booking_status', g.booking_status,
    'confirmed', (select count(*) from public.game_roster r where r.game_id = g.id and r.confirmed),
    'names', (select coalesce(json_agg(r.display_name order by r.position), '[]'::json)
              from public.game_roster r where r.game_id = g.id and r.confirmed)
  )
  from public.games g
  join public.groups gr on gr.id = g.group_id
  left join public.clubs c on c.id = g.club_id
  where g.id = p_game;
$$;

create or replace function public.create_game(p_group uuid, p_starts_at timestamptz, p_club uuid default null,
                                              p_duration int default 90, p_spots int default null,
                                              p_price_cents int default null, p_notes text default null,
                                              p_organizer_in boolean default true)
returns public.games language plpgsql security definer set search_path = public as $$
declare gr public.groups; g public.games;
begin
  if not public.is_group_organizer(p_group) then raise exception 'Only organizers can propose games'; end if;
  select * into gr from public.groups where id = p_group;
  insert into public.games (group_id, organizer_id, club_id, starts_at, duration_min, spots, level_min, level_max, price_cents, notes)
  values (p_group, auth.uid(), coalesce(p_club, gr.default_club_id), p_starts_at, coalesce(p_duration, 90),
          coalesce(p_spots, gr.default_spots), gr.level_min, gr.level_max, coalesce(p_price_cents, gr.default_price_cents), p_notes)
  returning * into g;
  if p_organizer_in then
    insert into public.game_participants (game_id, user_id, status) values (g.id, auth.uid(), 'in');
  end if;
  return g;
end;
$$;

-- Answer a game. Answering joins the group (the link was shared inside it).
-- Saying "in" again keeps your place; saying "out" then "in" puts you at the back.
create or replace function public.respond_to_game(p_game uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare g public.games;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if p_status not in ('in', 'out') then raise exception 'Invalid response'; end if;
  select * into g from public.games where id = p_game for update;
  if g.id is null then raise exception 'Game not found'; end if;
  if g.status <> 'open' then raise exception 'This game is closed'; end if;
  if g.starts_at < now() then raise exception 'This game has already started'; end if;
  insert into public.group_members (group_id, user_id) values (g.group_id, auth.uid()) on conflict do nothing;
  insert into public.game_participants (game_id, user_id, status)
  values (p_game, auth.uid(), p_status)
  on conflict (game_id, user_id) do update
    set status = excluded.status,
        responded_at = now(),
        queued_at = case when public.game_participants.status = excluded.status
                         then public.game_participants.queued_at else clock_timestamp() end;
end;
$$;

create or replace function public.update_game(p_game uuid, p_booking_status text default null, p_court_label text default null,
                                              p_status text default null)
returns void language plpgsql security definer set search_path = public as $$
declare g public.games;
begin
  select * into g from public.games where id = p_game;
  if g.id is null or not public.is_group_organizer(g.group_id) then raise exception 'Only organizers can change this game'; end if;
  update public.games set
    booking_status = coalesce(p_booking_status, booking_status),
    court_label = coalesce(p_court_label, court_label),
    status = coalesce(p_status, status)
  where id = p_game;
end;
$$;

-- Row Level Security ------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.clubs enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.games enable row level security;
alter table public.game_participants enable row level security;

create policy "profiles: self or shared group" on public.profiles for select
  using (id = auth.uid() or public.shares_group_with(id));
create policy "profiles: update self" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

create policy "clubs: readable by signed-in users" on public.clubs for select to authenticated using (true);

create policy "groups: members read" on public.groups for select using (public.is_group_member(id));
create policy "groups: organizers update" on public.groups for update
  using (public.is_group_organizer(id)) with check (public.is_group_organizer(id));

create policy "members: members read" on public.group_members for select using (public.is_group_member(group_id));
create policy "members: leave group" on public.group_members for delete using (user_id = auth.uid());

create policy "games: members read" on public.games for select using (public.is_group_member(group_id));

create policy "participants: members read" on public.game_participants for select
  using (exists (select 1 from public.games g where g.id = game_id and public.is_group_member(g.group_id)));

-- Writes go through the RPCs above (security definer), so no insert/update policies
-- exist on groups, games or participants.

grant execute on function public.group_preview(text) to anon, authenticated;
grant execute on function public.game_preview(uuid) to anon, authenticated;

-- Realtime for live game cards
alter publication supabase_realtime add table public.game_participants, public.games;
