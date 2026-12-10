-- Team invitations, captain-controlled rosters and their side effects.
-- Additive migration: fresh installs and databases that already applied 0001-0007
-- both end up with the same table, policies, triggers and grants.

create table if not exists public.team_invitations (
  id           text primary key,
  team_id      text not null references public.teams(id) on delete cascade,
  inviter_id   text not null references public.players(id),
  invitee_id   text not null references public.players(id),
  status       text not null default 'pending' check (status in (
                 'pending', 'accepted', 'declined', 'expired', 'revoked')),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  responded_at timestamptz
);

create index if not exists idx_team_invitations_team on public.team_invitations (team_id);
create index if not exists idx_team_invitations_invitee on public.team_invitations (invitee_id);

-- SECURITY DEFINER avoids RLS recursion when a policy calls this helper.
create or replace function private.can_manage_team(p_team_id text) returns boolean
language sql security definer set search_path = pg_catalog, private, public as $$
  select (select private.can_manage_staff()) or exists (
    select 1 from public.teams t
     where t.id = p_team_id and t.captain_id = (select current_player_id())
  );
$$;

alter table public.team_invitations enable row level security;

drop policy if exists "Captains read team invitations" on public.team_invitations;
create policy "Captains read team invitations" on public.team_invitations for select to authenticated
  using ((select private.can_manage_team(team_id)));

drop policy if exists "Invitees read own invitations" on public.team_invitations;
create policy "Invitees read own invitations" on public.team_invitations for select to authenticated
  using (invitee_id = (select current_player_id()));

drop policy if exists "Captains insert team invitations" on public.team_invitations;
create policy "Captains insert team invitations" on public.team_invitations for insert to authenticated
  with check (
    (select private.can_manage_team(team_id)) and inviter_id = (select current_player_id())
  );

drop policy if exists "Captains revoke team invitations" on public.team_invitations;
create policy "Captains revoke team invitations" on public.team_invitations for update to authenticated
  using ((select private.can_manage_team(team_id)))
  with check ((select private.can_manage_team(team_id)));

drop policy if exists "Invitees respond to invitations" on public.team_invitations;
create policy "Invitees respond to invitations" on public.team_invitations for update to authenticated
  using (invitee_id = (select current_player_id()) and status = 'pending')
  with check (invitee_id = (select current_player_id()) and status in ('accepted', 'declined'));

-- Invitations are revoked by a status update; clients never get a delete policy.
revoke all on public.team_invitations from anon;
revoke delete on public.team_invitations from anon, authenticated;
grant select, insert, update on public.team_invitations to authenticated;
grant all on public.team_invitations to service_role;

-- The database is the authorization boundary, so validate every transition too.
create or replace function private.validate_invitation() returns trigger
language plpgsql set search_path = pg_catalog, private, public as $$
begin
  if tg_op = 'INSERT' then
    if exists (
      select 1 from public.team_invitations i
       where i.team_id = new.team_id
         and i.invitee_id = new.invitee_id
         and i.status = 'pending'
         and i.expires_at > now()
    ) then
      raise exception 'That player has already been invited';
    end if;
    if new.inviter_id <> (select current_player_id()) and not (select private.can_manage_staff()) then
      raise exception 'Only the team captain can invite players';
    end if;
    return new;
  end if;

  if new.team_id is distinct from old.team_id
     or new.inviter_id is distinct from old.inviter_id
     or new.invitee_id is distinct from old.invitee_id
     or new.created_at is distinct from old.created_at
     or new.expires_at is distinct from old.expires_at then
    raise exception 'Invitation fields cannot be changed';
  end if;
  if old.status <> 'pending' then
    raise exception 'This invitation has already been responded to';
  end if;

  if new.status = 'revoked' then
    if not (select private.can_manage_team(old.team_id)) then
      raise exception 'Only the team captain can revoke an invitation';
    end if;
  elsif new.status in ('accepted', 'declined') then
    if new.invitee_id <> (select current_player_id()) then
      raise exception 'Only the invitee can respond to this invitation';
    end if;
    if now() > new.expires_at then
      raise exception 'This invitation has expired';
    end if;
    if new.responded_at is null then
      raise exception 'A response needs a timestamp';
    end if;
  elsif new.status = 'expired' then
    if now() <= new.expires_at then
      raise exception 'Only an expired invitation can be marked expired';
    end if;
  else
    raise exception 'Invalid invitation status';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validate_invitation on public.team_invitations;
create trigger trg_validate_invitation
before insert or update on public.team_invitations
for each row execute function private.validate_invitation();

-- Append-only audit trail, following private.write_audit()'s actor resolution.
create or replace function private.write_invitation_audit() returns trigger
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
    case when tg_op = 'INSERT' then 'Team invitation sent' else 'Team invitation ' || new.status end,
    new.team_id,
    coalesce(new.invitee_id, ''),
    'violet'
  );
  return new;
end;
$$;

drop trigger if exists trg_audit_team_invitations on public.team_invitations;
create trigger trg_audit_team_invitations
after insert or update of status on public.team_invitations
for each row execute function private.write_invitation_audit();

-- Notifications target the other party, who cannot insert rows for someone
-- else under the existing notifications RLS policy, so these are definer-run.
create or replace function private.notify_invitation_invitee() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
declare
  team_name text;
begin
  select name into team_name from public.teams where id = new.team_id;
  insert into public.notifications (id, user_id, type, title, body, created_at, read)
  select 'n_' || replace(gen_random_uuid()::text, '-', ''), p.user_id, 'team',
         'Team invitation',
         'You were invited to ' || coalesce(team_name, new.team_id) || '. Respond within seven days.',
         now(), false
    from public.profiles p
   where p.player_id = new.invitee_id;
  return new;
end;
$$;

drop trigger if exists trg_notify_invitation_invitee on public.team_invitations;
create trigger trg_notify_invitation_invitee
after insert on public.team_invitations
for each row execute function private.notify_invitation_invitee();

create or replace function private.notify_invitation_captain() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
declare
  invitee_handle text;
  team_name text;
begin
  if old.status = 'pending' and new.status in ('accepted', 'declined') then
    select handle into invitee_handle from public.players where id = new.invitee_id;
    select name into team_name from public.teams where id = new.team_id;
    insert into public.notifications (id, user_id, type, title, body, created_at, read)
    select 'n_' || replace(gen_random_uuid()::text, '-', ''), p.user_id, 'team',
           'Team invitation',
           coalesce(invitee_handle, new.invitee_id) || ' ' || new.status
             || ' your invitation to ' || coalesce(team_name, new.team_id) || '.',
           now(), false
      from public.profiles p
      join public.teams t on t.captain_id = p.player_id
     where t.id = new.team_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_invitation_captain on public.team_invitations;
create trigger trg_notify_invitation_captain
after update of status on public.team_invitations
for each row execute function private.notify_invitation_captain();

-- The invitee cannot insert a team_members row, so acceptance is applied here.
create or replace function private.add_accepted_team_member() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
begin
  if old.status = 'pending' and new.status = 'accepted' then
    insert into public.team_members (team_id, player_id, role)
    values (new.team_id, new.invitee_id, 'member')
    on conflict (team_id, player_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_add_accepted_member on public.team_invitations;
create trigger trg_add_accepted_member
after update of status on public.team_invitations
for each row execute function private.add_accepted_team_member();

-- Captaincy is a contextual role on the existing teams and team_members tables.
drop policy if exists "Captains transfer captaincy" on public.teams;
create policy "Captains transfer captaincy" on public.teams for update to authenticated
  using ((select private.can_manage_team(id)))
  with check ((select private.can_manage_team(id)));
-- Only the captaincy column is writable; team identity and standings stay protected.
revoke update on public.teams from authenticated;
grant update (captain_id) on public.teams to authenticated;

create or replace function private.validate_captain_transfer() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
begin
  if to_jsonb(new) - 'captain_id' <> to_jsonb(old) - 'captain_id' then
    raise exception 'Only captain_id can be changed on a team';
  end if;

  if new.captain_id is distinct from old.captain_id then
    if not (select private.can_manage_team(old.id)) then
      raise exception 'Only the current captain can transfer captaincy';
    end if;
    if not exists (
      select 1 from public.team_members tm
       where tm.team_id = old.id and tm.player_id = new.captain_id
    ) then
      raise exception 'The new captain must be a member of the team';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validate_captain_transfer on public.teams;
create trigger trg_validate_captain_transfer
before update on public.teams
for each row execute function private.validate_captain_transfer();

create or replace function private.sync_captain_transfer() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
begin
  if new.captain_id is distinct from old.captain_id then
    update public.team_members tm
       set role = case when tm.player_id = new.captain_id then 'captain' else 'member' end
     where tm.team_id = new.id;

    insert into public.team_members (team_id, player_id, role)
    values (new.id, new.captain_id, 'captain')
    on conflict (team_id, player_id) do update set role = 'captain';

    insert into public.notifications (id, user_id, type, title, body, created_at, read)
    select 'n_' || replace(gen_random_uuid()::text, '-', ''), p.user_id, 'team',
           'Captaincy transferred', 'You are now captain of ' || new.name || '.', now(), false
      from public.profiles p
     where p.player_id = new.captain_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_captain_transfer on public.teams;
create trigger trg_sync_captain_transfer
after update on public.teams
for each row execute function private.sync_captain_transfer();

create or replace function private.prevent_captain_removal() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
begin
  if exists (
    select 1 from public.teams t
     where t.id = old.team_id and t.captain_id = old.player_id
  ) then
    raise exception 'The team captain cannot be removed';
  end if;
  return old;
end;
$$;

drop trigger if exists trg_prevent_captain_removal on public.team_members;
create trigger trg_prevent_captain_removal
before delete on public.team_members
for each row execute function private.prevent_captain_removal();
