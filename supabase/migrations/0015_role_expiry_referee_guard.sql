-- Governance: scoped staff-role expiry, a real revoke path and referee guards.
--
-- Expiry is enforced inside the two *scoped* helpers only. can_manage_staff()
-- reads public.user_roles (admin/owner), which has no expiry column, so owner
-- and admin roles stay permanent. Every policy calling the scoped helpers is
-- recreated below so it binds to the expiry-aware versions.

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'staff_assignments' and column_name = 'expires_at'
  ) then
    alter table public.staff_assignments add column expires_at timestamptz;
  end if;
end $$;

create index if not exists idx_staff_assignments_expires_at
  on public.staff_assignments (expires_at) where expires_at is not null;

create or replace function private.is_tournament_manager(p_tournament_id text default null) returns boolean
language sql security definer set search_path = pg_catalog, private, public as $$
  select (select private.can_manage_staff()) or exists (
    select 1 from public.staff_assignments sa
     where sa.user_id = (select auth.uid())
       and sa.role = 'tournament_manager'
       and (sa.expires_at is null or sa.expires_at > now())
       and (p_tournament_id is null or sa.tournament_id = '*' or sa.tournament_id = p_tournament_id)
  );
$$;

create or replace function private.is_match_referee(p_tournament_id text default null) returns boolean
language sql security definer set search_path = pg_catalog, private, public as $$
  select (select private.can_manage_staff()) or exists (
    select 1 from public.staff_assignments sa
     where sa.user_id = (select auth.uid())
       and sa.role = 'match_referee'
       and (sa.expires_at is null or sa.expires_at > now())
       and (p_tournament_id is null or sa.tournament_id = '*' or sa.tournament_id = p_tournament_id)
  );
$$;

-- 0007 match and bracket policies.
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
drop policy if exists "Referees insert bracket matches" on public.bracket_matches;
create policy "Referees insert bracket matches" on public.bracket_matches for insert to authenticated
  with check ((select private.is_match_referee(tournament_id)));
drop policy if exists "Referees update bracket matches" on public.bracket_matches;
create policy "Referees update bracket matches" on public.bracket_matches for update to authenticated
  using ((select private.is_match_referee(tournament_id)))
  with check ((select private.is_match_referee(tournament_id)));

-- 0007 staff-assignment policies (they call can_manage_staff, which is unchanged).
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

-- 0012 tournament and registration-record policies.
drop policy if exists "Managers update tournaments" on public.tournaments;
create policy "Managers update tournaments" on public.tournaments for update to authenticated
  using ((select private.is_tournament_manager(id)))
  with check ((select private.is_tournament_manager(id)));
drop policy if exists "Managers read registration records" on public.tournament_registration_records;
create policy "Managers read registration records" on public.tournament_registration_records for select to authenticated
  using ((select private.is_tournament_manager(tournament_id)));
drop policy if exists "Managers insert registration records" on public.tournament_registration_records;
create policy "Managers insert registration records" on public.tournament_registration_records for insert to authenticated
  with check ((select private.is_tournament_manager(tournament_id)));
drop policy if exists "Managers update registration records" on public.tournament_registration_records;
create policy "Managers update registration records" on public.tournament_registration_records for update to authenticated
  using ((select private.is_tournament_manager(tournament_id)))
  with check ((select private.is_tournament_manager(tournament_id)));
drop policy if exists "Managers delete registration records" on public.tournament_registration_records;
create policy "Managers delete registration records" on public.tournament_registration_records for delete to authenticated
  using ((select private.is_tournament_manager(tournament_id)));

-- 0010 room policies.
drop policy if exists "Managers insert room assignments" on public.room_assignments;
create policy "Managers insert room assignments" on public.room_assignments for insert to authenticated
  with check ((select private.is_tournament_manager(tournament_id)));
drop policy if exists "Managers update room assignments" on public.room_assignments;
create policy "Managers update room assignments" on public.room_assignments for update to authenticated
  using ((select private.is_tournament_manager(tournament_id)))
  with check ((select private.is_tournament_manager(tournament_id)));
drop policy if exists "Managers delete room assignments" on public.room_assignments;
create policy "Managers delete room assignments" on public.room_assignments for delete to authenticated
  using ((select private.is_tournament_manager(tournament_id)));

-- 0014 owner deletion policy (recreated so all dependent policies are explicit).
drop policy if exists "Owners delete tournaments" on public.tournaments;
create policy "Owners delete tournaments" on public.tournaments for delete to authenticated
  using ((select private.can_manage_staff()));

-- Expiry revocation writes an OLD-based audit entry per removed assignment.
create or replace function private.write_staff_expiry_audit(p_row public.staff_assignments) returns void
language plpgsql security definer set search_path = pg_catalog, private, public as $$
declare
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
    'Staff role expired',
    p_row.user_id::text,
    p_row.role
      || coalesce(' · ' || nullif(p_row.tournament_id, '*'), ' · global')
      || ' · expired ' || p_row.expires_at::text,
    'ember'
  );
end;
$$;

create or replace function private.revoke_expired_staff(p_now timestamptz default now())
returns setof public.staff_assignments
language plpgsql security definer set search_path = pg_catalog, private, public as $$
declare
  assignment public.staff_assignments;
begin
  for assignment in
    select * from public.staff_assignments
     where expires_at is not null and expires_at <= p_now
  loop
    perform private.write_staff_expiry_audit(assignment);
  end loop;

  return query
  with revoked as (
    delete from public.staff_assignments
     where expires_at is not null and expires_at <= p_now
    returning *
  )
  select * from revoked;
end;
$$;

-- Owner/manager-callable, audited and real: the published client never calls
-- the private function directly and there is no silent no-op behind "Remove".
create or replace function public.revoke_expired_staff_assignments(p_now timestamptz default now())
returns setof public.staff_assignments
language plpgsql security definer set search_path = pg_catalog, private, public as $$
begin
  if not ((select private.can_manage_staff()) or (select private.is_tournament_manager())) then
    raise exception 'Only owners or tournament managers can revoke expired staff roles';
  end if;
  return query select * from private.revoke_expired_staff(p_now);
end;
$$;

revoke all on function private.write_staff_expiry_audit(public.staff_assignments) from public, anon, authenticated;
revoke all on function private.revoke_expired_staff(timestamptz) from public, anon, authenticated;
revoke all on function public.revoke_expired_staff_assignments(timestamptz) from public, anon;
grant execute on function public.revoke_expired_staff_assignments(timestamptz) to authenticated;

-- Server-side conflict guard. The client performs the same check for immediate
-- feedback; this trigger is the authoritative boundary for every writer.
create or replace function private.validate_referee_assignment() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
begin
  if new.referee_id is null or btrim(new.referee_id) = '' then
    return new;
  end if;

  if new.referee_id = new.a_id or new.referee_id = new.b_id then
    raise exception 'Referee is a participant in this match';
  end if;

  if exists (
    select 1 from public.team_members tm
     where tm.player_id = new.referee_id and tm.team_id in (new.a_id, new.b_id)
  ) or exists (
    select 1 from public.teams t
     where t.captain_id = new.referee_id and t.id in (new.a_id, new.b_id)
  ) then
    raise exception 'Referee is a member of a competing team';
  end if;

  if exists (
    select 1 from public.matches m
     where m.tournament_id = new.tournament_id
       and m.id <> new.id
       and (m.a_id = new.referee_id or m.b_id = new.referee_id)
  ) then
    raise exception 'Referee is a participant in this tournament';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_referee_assignment on public.matches;
create trigger trg_validate_referee_assignment
  before insert or update of referee_id on public.matches
  for each row execute function private.validate_referee_assignment();

revoke all on function private.validate_referee_assignment() from public, anon, authenticated;
