-- Task 9 - data rights, soft delete and onboarding progress.
--
-- Account deletion is a soft delete: the player row is anonymised in place and
-- the auth user row is deliberately retained because this phase has no
-- privileged Auth admin credential. No service-role key is introduced.
--
-- profile rows are not touched by this soft delete: the auth bridge still maps
-- the retained user to the anonymised player row, and 0001 has no own-row
-- UPDATE policy/grant for profiles. No own-profile policy is added here.

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'players' and column_name = 'deleted_at'
  ) then
    alter table public.players add column deleted_at timestamptz;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'deleted_at'
  ) then
    alter table public.profiles add column deleted_at timestamptz;
  end if;
end $$;

create table if not exists public.onboarding_progress (
  player_id text primary key references public.players(id),
  profile_completed boolean not null default false,
  team_joined boolean not null default false,
  tournament_entered boolean not null default false,
  checked_in boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.onboarding_progress enable row level security;

drop policy if exists "Players read own progress" on public.onboarding_progress;
create policy "Players read own progress" on public.onboarding_progress for select to authenticated
  using (player_id = (select public.current_player_id()));

drop policy if exists "Players write own progress" on public.onboarding_progress;
create policy "Players write own progress" on public.onboarding_progress for update to authenticated
  using (player_id = (select public.current_player_id()))
  with check (player_id = (select public.current_player_id()));

drop policy if exists "Players insert own progress" on public.onboarding_progress;
create policy "Players insert own progress" on public.onboarding_progress for insert to authenticated
  with check (player_id = (select public.current_player_id()));

drop policy if exists "Owners read progress" on public.onboarding_progress;
create policy "Owners read progress" on public.onboarding_progress for select to authenticated
  using ((select private.can_manage_staff()));

revoke all on public.onboarding_progress from anon;
grant select, insert, update on public.onboarding_progress to authenticated;
grant all on public.onboarding_progress to service_role;

-- The shared audit writer derives its target from tournament_id/id columns,
-- neither of which exists here. Use a dedicated writer so progress audits are
-- attributed to the player instead of the placeholder dash.
create or replace function private.write_onboarding_audit() returns trigger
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
    'Onboarding progress updated',
    new.player_id,
    format(
      'profile=%s, team=%s, tournament=%s, check-in=%s',
      new.profile_completed,
      new.team_joined,
      new.tournament_entered,
      new.checked_in
    ),
    'aqua'
  );
  return new;
end;
$$;

drop trigger if exists trg_audit_onboarding_progress on public.onboarding_progress;
create trigger trg_audit_onboarding_progress
  after insert or update of profile_completed, team_joined, tournament_entered, checked_in
  on public.onboarding_progress
  for each row execute function private.write_onboarding_audit();

revoke all on function private.write_onboarding_audit() from public, anon, authenticated;

-- Public reads must hide soft-deleted players. 0001 is never edited in place.
drop policy if exists "Public read players" on public.players;
create policy "Public read players" on public.players for select to anon, authenticated
  using (deleted_at is null);

create or replace function private.anonymise_player_on_delete() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
begin
  if old.deleted_at is null and new.deleted_at is not null then
    new.handle := 'deleted-' || old.id;
    new.bio := '';
    new.social_links := '[]'::jsonb;
    delete from public.player_game_ids where player_id = old.id;
    update public.notifications
       set title = 'Notification removed',
           body = 'This notification was removed after account deletion.',
           read = true
     where player_id = old.id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_anonymise_player_on_delete on public.players;
create trigger trg_anonymise_player_on_delete
  before update of deleted_at on public.players
  for each row execute function private.anonymise_player_on_delete();

revoke all on function private.anonymise_player_on_delete() from public, anon, authenticated;

create or replace function private.write_account_deletion_audit() returns trigger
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
    'Account deleted',
    new.id,
    'Player row anonymised; memberships and registrations removed',
    'ember'
  );
  return new;
end;
$$;

drop trigger if exists trg_audit_account_deletion on public.players;
create trigger trg_audit_account_deletion
  after update of deleted_at on public.players
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function private.write_account_deletion_audit();

revoke all on function private.write_account_deletion_audit() from public, anon, authenticated;
