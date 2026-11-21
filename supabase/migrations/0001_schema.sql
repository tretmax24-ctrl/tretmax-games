-- TRETMAX GAMES — Phase 2 schema
-- Target: Tretmax Dev (cnlspaphnxtrnzaroqnx), Postgres 17
-- All tables in public have RLS enabled. See docs/superpowers/specs/2026-11-21-supabase-integration-design.md

-- Private schema for trigger functions. Not exposed through the Data API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reference / content tables
-- ---------------------------------------------------------------------------

create table public.games (
  id              text primary key,
  name            text not null,
  short_name      text not null,
  tagline         text not null,
  description     text not null,
  genre           text not null,
  scope           text not null check (scope in ('solo', 'team', 'both')),
  platforms       text[] not null default '{}',
  player_id_label text not null,
  icon            text not null,
  formats         text[] not null default '{}',
  gradient        text not null,
  accent          text not null,
  accent_soft     text not null,
  rules           text[] not null default '{}',
  stat_labels     text[] not null check (cardinality(stat_labels) = 3)
);

create table public.achievements (
  id          text primary key,
  title       text not null,
  description text not null,
  icon        text not null,
  rarity      text not null check (rarity in ('common', 'rare', 'epic', 'legendary'))
);

create table public.players (
  id              text primary key,
  handle          text not null unique,
  display_name    text not null,
  avatar_gradient text not null,
  country         text not null,
  city            text not null,
  joined_at       date not null,
  bio             text not null default '',
  verified        boolean not null default false,
  main_game       text not null references public.games(id)
);

create table public.player_stats (
  player_id   text primary key references public.players(id) on delete cascade,
  wins        integer not null default 0 check (wins >= 0),
  losses      integer not null default 0 check (losses >= 0),
  tournaments integer not null default 0 check (tournaments >= 0),
  earnings    bigint not null default 0 check (earnings >= 0),
  win_rate    numeric(5, 2) generated always as (
                case when (wins + losses) = 0 then 0
                     else round(100.0 * wins / (wins + losses), 2) end
              ) stored,
  rank_points integer not null default 0 check (rank_points >= 0)
);

create table public.player_game_ids (
  player_id  text not null references public.players(id) on delete cascade,
  game_id    text not null references public.games(id),
  identifier text not null,
  primary key (player_id, game_id)
);

create table public.player_achievements (
  player_id      text not null references public.players(id) on delete cascade,
  achievement_id text not null references public.achievements(id),
  unlocked_at    date,
  primary key (player_id, achievement_id)
);

create table public.teams (
  id          text primary key,
  name        text not null,
  tag         text not null,
  game_id     text not null references public.games(id),
  captain_id  text not null references public.players(id),
  region      text not null,
  created_at  date not null,
  rank_points integer not null default 0,
  wins        integer not null default 0,
  losses      integer not null default 0,
  gradient    text not null
);

create table public.team_members (
  team_id   text not null references public.teams(id) on delete cascade,
  player_id text not null references public.players(id) on delete cascade,
  primary key (team_id, player_id)
);

-- ---------------------------------------------------------------------------
-- Tournament tables
-- ---------------------------------------------------------------------------

create table public.tournaments (
  id                    text primary key,
  game_id               text not null references public.games(id),
  title                 text not null,
  description           text not null,
  format                text not null check (format in (
                          'single-elimination', 'double-elimination', 'round-robin',
                          'battle-royale', 'league', 'squad', 'team-deathmatch')),
  scope                 text not null check (scope in ('solo', 'team', 'both')),
  entry_type            text not null check (entry_type in ('free', 'paid')),
  entry_fee             bigint not null default 0 check (entry_fee >= 0),
  prize_pool            bigint not null default 0 check (prize_pool >= 0),
  currency              text not null default 'UGX',
  region                text not null,
  max_participants      integer not null check (max_participants >= 2),
  registration_deadline timestamptz not null,
  start_date            timestamptz not null,
  end_date              timestamptz not null,
  status                text not null check (status in (
                          'registering', 'check-in', 'upcoming', 'live', 'completed')),
  check_in_required     boolean not null default false,
  featured              boolean not null default false,
  rules                 text[] not null default '{}',
  eligibility           text[] not null default '{}',
  gradient              text not null,
  cover_pattern         text not null,
  created_at            timestamptz not null default now(),
  constraint valid_dates check (end_date >= start_date)
);

create table public.tournament_registrations (
  tournament_id text not null references public.tournaments(id) on delete cascade,
  player_id     text not null references public.players(id),
  registered_at timestamptz not null default now(),
  primary key (tournament_id, player_id)
);

create table public.tournament_check_ins (
  tournament_id text not null,
  player_id     text not null,
  checked_in_at timestamptz not null default now(),
  primary key (tournament_id, player_id),
  foreign key (tournament_id, player_id)
    references public.tournament_registrations (tournament_id, player_id)
    on delete cascade
);

create table public.bracket_matches (
  id            text primary key,
  tournament_id text not null references public.tournaments(id) on delete cascade,
  round         integer not null check (round > 0),
  position      integer not null check (position >= 0),
  a_id          text,
  a_label       text not null,
  a_seed        integer,
  a_score       integer,
  b_id          text,
  b_label       text not null,
  b_seed        integer,
  b_score       integer,
  status        text not null check (status in ('scheduled', 'live', 'completed')),
  scheduled_at  timestamptz not null,
  unique (tournament_id, round, position)
);

create table public.standings (
  tournament_id  text not null references public.tournaments(id) on delete cascade,
  rank           integer not null check (rank > 0),
  participant_id text not null,
  label          text not null,
  points         integer not null,
  wins           integer not null,
  losses         integer not null,
  prize_amount   bigint,
  prize_currency text,
  primary key (tournament_id, rank)
);

-- ---------------------------------------------------------------------------
-- Auth bridge, notifications, admin tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  player_id    text not null unique references public.players(id),
  display_name text not null,
  email        text not null,
  created_at   timestamptz not null default now()
);

create table public.user_roles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  role       text not null check (role in ('player', 'admin', 'owner')),
  created_at timestamptz not null default now()
);

create table public.notifications (
  id         text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  type       text not null check (type in (
               'tournament', 'registration', 'match', 'checkin',
               'bracket', 'result', 'team', 'announcement')),
  title      text not null,
  body       text not null,
  created_at timestamptz not null default now(),
  read       boolean not null default false
);

create table public.activity_items (
  id     text primary key,
  type   text not null check (type in ('registration', 'result', 'achievement', 'team', 'rank')),
  title  text not null,
  detail text not null,
  at     timestamptz not null
);

create table public.result_submissions (
  id              text primary key,
  tournament_id   text not null references public.tournaments(id),
  match_label     text not null,
  submitted_by    text not null,
  opponent        text not null,
  submitted_score text not null,
  evidence_note   text not null default '',
  submitted_at    timestamptz not null,
  status          text not null default 'pending'
                    check (status in ('pending', 'approved', 'rejected')),
  reviewed_at     timestamptz,
  review_note     text
);

create table public.disputes (
  id              text primary key,
  tournament_id   text not null references public.tournaments(id),
  opened_by       text not null,
  against         text not null,
  reason          text not null,
  detail          text not null,
  status          text not null check (status in ('open', 'in-review', 'resolved', 'dismissed')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  resolution_note text
);

create table public.audit_entries (
  id     text primary key,
  at     timestamptz not null default now(),
  actor  text not null,
  action text not null,
  target text not null,
  detail text not null,
  tone   text not null check (tone in ('volt', 'aqua', 'violet', 'ember', 'neutral'))
);

-- ---------------------------------------------------------------------------
-- Derived views (security_invoker => underlying RLS applies)
-- ---------------------------------------------------------------------------

create view public.game_summaries with (security_invoker = true) as
select g.*,
       (select count(*) from public.tournaments t
          where t.game_id = g.id and t.status <> 'completed') as active_tournaments,
       (select count(distinct p.id) from public.players p
          where p.main_game = g.id) as total_players
from public.games g;

create view public.leaderboard_entries with (security_invoker = true) as
select row_number() over (order by s.rank_points desc, s.player_id)::integer as rank,
       p.id as player_id,
       p.main_game as game_id,
       s.rank_points,
       s.wins,
       s.losses,
       s.win_rate::integer as win_rate,
       ((s.rank_points % 7) - 3)::integer as trend
from public.player_stats s
join public.players p on p.id = s.player_id;

-- ---------------------------------------------------------------------------
-- Helper functions for RLS (SECURITY INVOKER; respects table RLS)
-- ---------------------------------------------------------------------------

create function public.current_player_id() returns text
language sql stable set search_path = pg_catalog, public as $$
  select player_id from public.profiles where user_id = (select auth.uid())
$$;

create function public.is_admin() returns boolean
language sql stable set search_path = pg_catalog, public as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role in ('admin', 'owner')
  )
$$;

create function public.is_owner() returns boolean
language sql stable set search_path = pg_catalog, public as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = 'owner'
  )
$$;

-- ---------------------------------------------------------------------------
-- Invariant triggers
-- ---------------------------------------------------------------------------

create function private.enforce_registration() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
declare
  t public.tournaments%rowtype;
  current_count integer;
begin
  select * into t from public.tournaments where id = new.tournament_id;
  if not found then
    raise exception 'Tournament % does not exist', new.tournament_id;
  end if;
  if t.status <> 'registering' then
    raise exception 'Registration is not open for this tournament';
  end if;
  if now() > t.registration_deadline then
    raise exception 'Registration deadline has passed';
  end if;
  select count(*) into current_count
    from public.tournament_registrations where tournament_id = new.tournament_id;
  if current_count >= t.max_participants then
    raise exception 'Tournament is full';
  end if;
  return new;
end;
$$;

create trigger trg_enforce_registration
before insert on public.tournament_registrations
for each row execute function private.enforce_registration();

create function private.enforce_check_in() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
declare
  t public.tournaments%rowtype;
begin
  select * into t from public.tournaments where id = new.tournament_id;
  if not found then
    raise exception 'Tournament % does not exist', new.tournament_id;
  end if;
  if not t.check_in_required then
    raise exception 'This tournament does not require check-in';
  end if;
  if t.status not in ('check-in', 'upcoming') then
    raise exception 'Check-in is not open for this tournament';
  end if;
  return new;
end;
$$;

create trigger trg_enforce_check_in
before insert on public.tournament_check_ins
for each row execute function private.enforce_check_in();

create function private.ensure_team_captain() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
begin
  insert into public.team_members (team_id, player_id)
  values (new.id, new.captain_id)
  on conflict do nothing;
  return new;
end;
$$;

create trigger trg_ensure_team_captain
after insert on public.teams
for each row execute function private.ensure_team_captain();

create function private.enforce_submission_review() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
begin
  if old.status <> 'pending' then
    raise exception 'This result has already been reviewed';
  end if;
  if new.status not in ('approved', 'rejected') then
    raise exception 'Invalid review decision';
  end if;
  if new.review_note is null or btrim(new.review_note) = '' then
    raise exception 'A review note is required';
  end if;
  new.reviewed_at := now();
  return new;
end;
$$;

create trigger trg_enforce_submission_review
before update on public.result_submissions
for each row execute function private.enforce_submission_review();

create function private.enforce_dispute_update() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
begin
  if new.status in ('resolved', 'dismissed')
     and (new.resolution_note is null or btrim(new.resolution_note) = '') then
    raise exception 'A resolution note is required';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger trg_enforce_dispute_update
before update on public.disputes
for each row execute function private.enforce_dispute_update();

-- Append-only server audit. SECURITY DEFINER is required so the audit row is
-- written even when the acting role has no direct INSERT grant. The function
-- lives in the non-exposed `private` schema and is not client-callable.
create function private.write_audit() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
declare
  payload jsonb := to_jsonb(new);
  actor_name text;
begin
  select coalesce(pl.handle, p.display_name, u.email, 'System')
    into actor_name
    from auth.users u
    left join public.profiles p on p.user_id = u.id
    left join public.players pl on pl.id = p.player_id
   where u.id = (select auth.uid());

  insert into public.audit_entries (id, at, actor, action, target, detail, tone)
  values (
    'au_' || replace(gen_random_uuid()::text, '-', ''),
    now(),
    coalesce(actor_name, 'System'),
    case tg_table_name
      when 'result_submissions' then 'Result reviewed'
      when 'disputes' then 'Dispute updated'
      when 'tournaments' then 'Tournament updated'
      else tg_op
    end,
    coalesce(payload ->> 'tournament_id', payload ->> 'id', '—'),
    coalesce(payload ->> 'review_note', payload ->> 'resolution_note', payload ->> 'status', ''),
    case tg_table_name
      when 'disputes' then 'ember'
      when 'result_submissions' then 'volt'
      else 'neutral'
    end
  );
  return new;
end;
$$;

create trigger trg_audit_submissions
after update on public.result_submissions
for each row execute function private.write_audit();

create trigger trg_audit_disputes
after update on public.disputes
for each row execute function private.write_audit();

create trigger trg_audit_tournaments
after update on public.tournaments
for each row execute function private.write_audit();

-- ---------------------------------------------------------------------------
-- Indexes for RLS predicates and common filters
-- ---------------------------------------------------------------------------

create index idx_players_main_game on public.players (main_game);
create index idx_tournaments_game_status on public.tournaments (game_id, status);
create index idx_tournaments_featured on public.tournaments (featured) where featured;
create index idx_registrations_player on public.tournament_registrations (player_id);
create index idx_check_ins_player on public.tournament_check_ins (player_id);
create index idx_notifications_user_read on public.notifications (user_id, read);
create index idx_submissions_status on public.result_submissions (status);
create index idx_disputes_status on public.disputes (status);
create index idx_audit_at on public.audit_entries (at desc);
create index idx_disputes_tournament on public.disputes (tournament_id);
create index idx_player_achievements_achievement on public.player_achievements (achievement_id);
create index idx_player_game_ids_game on public.player_game_ids (game_id);
create index idx_submissions_tournament on public.result_submissions (tournament_id);
create index idx_team_members_player on public.team_members (player_id);
create index idx_teams_captain on public.teams (captain_id);
create index idx_teams_game on public.teams (game_id);

-- ---------------------------------------------------------------------------
-- Privileges: start from least privilege
-- ---------------------------------------------------------------------------

grant usage on schema public to anon, authenticated;

-- Supabase's default privileges grant broad access on new public tables.
-- Revoke writes explicitly, then grant back only what the policies allow.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on all tables in schema public to anon, authenticated;
grant select on all tables in schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

grant select on public.game_summaries, public.leaderboard_entries to anon, authenticated;
grant select on public.game_summaries, public.leaderboard_entries to service_role;

-- Write grants (RLS still applies)
grant update on public.players to authenticated;
grant insert, delete on public.team_members to authenticated;
grant insert on public.teams to authenticated;
grant insert on public.tournament_registrations to authenticated;
grant insert on public.tournament_check_ins to authenticated;
grant insert, update on public.tournaments to authenticated;
grant insert, update on public.notifications to authenticated;
grant update on public.result_submissions to authenticated;
grant update on public.disputes to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.games enable row level security;
alter table public.achievements enable row level security;
alter table public.players enable row level security;
alter table public.player_stats enable row level security;
alter table public.player_game_ids enable row level security;
alter table public.player_achievements enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.tournaments enable row level security;
alter table public.tournament_registrations enable row level security;
alter table public.tournament_check_ins enable row level security;
alter table public.bracket_matches enable row level security;
alter table public.standings enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.notifications enable row level security;
alter table public.activity_items enable row level security;
alter table public.result_submissions enable row level security;
alter table public.disputes enable row level security;
alter table public.audit_entries enable row level security;

-- Public read for catalogue and non-sensitive content
create policy "Public read games" on public.games for select to anon, authenticated using (true);
create policy "Public read achievements" on public.achievements for select to anon, authenticated using (true);
create policy "Public read players" on public.players for select to anon, authenticated using (true);
create policy "Public read player stats" on public.player_stats for select to anon, authenticated using (true);
create policy "Public read player game ids" on public.player_game_ids for select to anon, authenticated using (true);
create policy "Public read player achievements" on public.player_achievements for select to anon, authenticated using (true);
create policy "Public read teams" on public.teams for select to anon, authenticated using (true);
create policy "Public read team members" on public.team_members for select to anon, authenticated using (true);
create policy "Public read tournaments" on public.tournaments for select to anon, authenticated using (true);
create policy "Public read registrations" on public.tournament_registrations for select to anon, authenticated using (true);
create policy "Public read check ins" on public.tournament_check_ins for select to anon, authenticated using (true);
create policy "Public read bracket matches" on public.bracket_matches for select to anon, authenticated using (true);
create policy "Public read standings" on public.standings for select to anon, authenticated using (true);
create policy "Public read activity" on public.activity_items for select to anon, authenticated using (true);

-- Player self-service
create policy "Players update own row" on public.players for update to authenticated
  using (id = (select current_player_id()))
  with check (id = (select current_player_id()));

-- Team creation: captain must be the acting player
create policy "Captains create teams" on public.teams for insert to authenticated
  with check (captain_id = (select current_player_id()));
create policy "Captains manage members" on public.team_members for insert to authenticated
  with check (
    team_id in (select id from public.teams where captain_id = (select current_player_id()))
  );
create policy "Captains remove members" on public.team_members for delete to authenticated
  using (
    team_id in (select id from public.teams where captain_id = (select current_player_id()))
  );

-- Registration / check-in ownership
create policy "Players register themselves" on public.tournament_registrations for insert to authenticated
  with check (player_id = (select current_player_id()));
create policy "Players check themselves in" on public.tournament_check_ins for insert to authenticated
  with check (player_id = (select current_player_id()) or (select is_admin()));

-- Organiser tools: only server-verified admins can create or change tournaments.
create policy "Admins create tournaments" on public.tournaments for insert to authenticated
  with check ((select is_admin()));
create policy "Admins update tournaments" on public.tournaments for update to authenticated
  using ((select is_admin()))
  with check ((select is_admin()));

-- Auth bridge: users see only their own profile/role
create policy "Users read own profile" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users read own role" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()));

-- Notifications are private to the recipient
create policy "Users read own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users create own notifications" on public.notifications for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Users update own notifications" on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Admin-only tables. is_admin() checks the server-side user_roles table.
create policy "Admins read submissions" on public.result_submissions for select to authenticated
  using ((select is_admin()));
create policy "Admins review submissions" on public.result_submissions for update to authenticated
  using ((select is_admin()))
  with check ((select is_admin()));

create policy "Admins read disputes" on public.disputes for select to authenticated
  using ((select is_admin()));
create policy "Admins update disputes" on public.disputes for update to authenticated
  using ((select is_admin()))
  with check ((select is_admin()));

create policy "Admins read audit" on public.audit_entries for select to authenticated
  using ((select is_admin()));
