-- Role-based access control and the full matchup lifecycle.
-- Additive migration: fresh installs and databases that already applied 0001-0006
-- both end up with the same tables, helpers, policies and audit triggers.

create table if not exists public.matches (
  id               text primary key,
  tournament_id    text not null references public.tournaments(id) on delete cascade,
  tournament_title text not null,
  game_id          text not null references public.games(id),
  round            integer not null check (round > 0),
  position         integer not null check (position >= 0),
  a_id             text,
  a_label          text not null default 'TBD',
  a_seed           integer,
  a_is_team        boolean not null default false,
  b_id             text,
  b_label          text not null default 'TBD',
  b_seed           integer,
  b_is_team        boolean not null default false,
  match_type       text not null check (match_type in ('solo', 'team')),
  scheduled_at     timestamptz not null,
  status           text not null check (status in (
                     'scheduled', 'check-in', 'in-progress', 'result-submitted',
                     'under-review', 'completed', 'cancelled', 'disputed', 'forfeited')),
  score_a          integer,
  score_b          integer,
  winner_id        text,
  referee_id       text,
  result_evidence  text,
  result_note      text,
  verified_at      timestamptz,
  checked_in_a     boolean not null default false,
  checked_in_b     boolean not null default false,
  submitted_by     text,
  updated_at       timestamptz not null default now(),
  unique (tournament_id, round, position)
);

create table if not exists public.staff_assignments (
  id            text primary key,
  user_id       uuid not null references auth.users(id) on delete cascade,
  role          text not null check (role in ('tournament_manager', 'match_referee', 'finance_officer')),
  -- '*' means the assignment is global; any other value scopes it to a tournament.
  tournament_id text not null default '*',
  created_at    timestamptz not null default now(),
  unique (user_id, role, tournament_id)
);

-- Team captains are a contextual role stored on the existing membership table.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'team_members' and column_name = 'role'
  ) then
    alter table public.team_members
      add column role text not null default 'member' check (role in ('captain', 'member'));
  end if;
end $$;

update public.team_members tm
   set role = 'captain'
  from public.teams t
 where t.id = tm.team_id and t.captain_id = tm.player_id;

create index if not exists idx_matches_tournament on public.matches (tournament_id, round, position);
create index if not exists idx_matches_status on public.matches (status);
create index if not exists idx_staff_assignments_user on public.staff_assignments (user_id);
create index if not exists idx_staff_assignments_tournament on public.staff_assignments (tournament_id);

-- SECURITY DEFINER avoids RLS recursion when a policy calls these helpers.
create or replace function private.can_manage_staff() returns boolean
language sql security definer set search_path = pg_catalog, private, public as $$
  select exists (
    select 1 from public.user_roles ur
     where ur.user_id = (select auth.uid()) and ur.role in ('admin', 'owner')
  );
$$;

create or replace function private.is_tournament_manager(p_tournament_id text default null) returns boolean
language sql security definer set search_path = pg_catalog, private, public as $$
  select (select private.can_manage_staff()) or exists (
    select 1 from public.staff_assignments sa
     where sa.user_id = (select auth.uid())
       and sa.role = 'tournament_manager'
       and (p_tournament_id is null or sa.tournament_id = '*' or sa.tournament_id = p_tournament_id)
  );
$$;

create or replace function private.is_match_referee(p_tournament_id text default null) returns boolean
language sql security definer set search_path = pg_catalog, private, public as $$
  select (select private.can_manage_staff()) or exists (
    select 1 from public.staff_assignments sa
     where sa.user_id = (select auth.uid())
       and sa.role = 'match_referee'
       and (p_tournament_id is null or sa.tournament_id = '*' or sa.tournament_id = p_tournament_id)
  );
$$;

alter table public.matches enable row level security;
alter table public.staff_assignments enable row level security;

drop policy if exists "Public read matches" on public.matches;
create policy "Public read matches" on public.matches for select to anon, authenticated
  using (true);

drop policy if exists "Managers create matches" on public.matches;
create policy "Managers create matches" on public.matches for insert to authenticated
  with check ((select private.is_tournament_manager(tournament_id)));

drop policy if exists "Staff update matches" on public.matches;
create policy "Staff update matches" on public.matches for update to authenticated
  using ((select private.is_tournament_manager(tournament_id)) or (select private.is_match_referee(tournament_id)))
  with check ((select private.is_tournament_manager(tournament_id)) or (select private.is_match_referee(tournament_id)));

drop policy if exists "Managers delete matches" on public.matches;
create policy "Managers delete matches" on public.matches for delete to authenticated
  using ((select private.is_tournament_manager(tournament_id)));

-- The public bracket read model is refreshed from generated match data.
drop policy if exists "Managers insert bracket matches" on public.bracket_matches;
create policy "Managers insert bracket matches" on public.bracket_matches for insert to authenticated
  with check ((select private.is_tournament_manager(tournament_id)));
drop policy if exists "Managers update bracket matches" on public.bracket_matches;
create policy "Managers update bracket matches" on public.bracket_matches for update to authenticated
  using ((select private.is_tournament_manager(tournament_id)))
  with check ((select private.is_tournament_manager(tournament_id)));
drop policy if exists "Managers delete bracket matches" on public.bracket_matches;
create policy "Managers delete bracket matches" on public.bracket_matches for delete to authenticated
  using ((select private.is_tournament_manager(tournament_id)));

-- Staff assignments are owner-only writes; people may read their own assignment.
drop policy if exists "Staff read assignments" on public.staff_assignments;
create policy "Staff read assignments" on public.staff_assignments for select to authenticated
  using ((select private.can_manage_staff()) or user_id = (select auth.uid()));
drop policy if exists "Owners insert staff assignments" on public.staff_assignments;
create policy "Owners insert staff assignments" on public.staff_assignments for insert to authenticated
  with check ((select private.can_manage_staff()));
drop policy if exists "Owners update staff assignments" on public.staff_assignments;
create policy "Owners update staff assignments" on public.staff_assignments for update to authenticated
  using ((select private.can_manage_staff()))
  with check ((select private.can_manage_staff()));
drop policy if exists "Owners delete staff assignments" on public.staff_assignments;
create policy "Owners delete staff assignments" on public.staff_assignments for delete to authenticated
  using ((select private.can_manage_staff()));

grant select on public.matches to anon, authenticated;
grant insert, update, delete on public.matches to authenticated;
grant select on public.staff_assignments to authenticated;
grant insert, update, delete on public.staff_assignments to authenticated;
grant insert, update, delete on public.bracket_matches to authenticated;
grant update on public.team_members to authenticated;

-- Every role and result mutation is appended to the append-only audit log.
create or replace function private.write_audit() returns trigger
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
      when 'matches' then 'Match updated'
      when 'staff_assignments' then 'Staff role changed'
      when 'team_members' then 'Team role changed'
      else tg_op
    end,
    coalesce(payload ->> 'tournament_id', payload ->> 'team_id', payload ->> 'id', '—'),
    coalesce(payload ->> 'result_note', payload ->> 'review_note', payload ->> 'resolution_note', payload ->> 'status', payload ->> 'role', ''),
    case tg_table_name
      when 'disputes' then 'ember'
      when 'result_submissions' then 'volt'
      when 'matches' then 'violet'
      when 'staff_assignments', 'team_members' then 'aqua'
      else 'neutral'
    end
  );
  return new;
end;
$$;

drop trigger if exists trg_audit_matches on public.matches;
create trigger trg_audit_matches
after insert or update on public.matches
for each row execute function private.write_audit();

drop trigger if exists trg_audit_staff_assignments on public.staff_assignments;
create trigger trg_audit_staff_assignments
after insert or update on public.staff_assignments
for each row execute function private.write_audit();
