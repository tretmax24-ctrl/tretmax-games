-- Governance: owner approvals, guarded tournament deletion and dependency cleanup.
--
-- Approval rows are append-mostly: clients may insert pending requests and
-- owners may record a decision, but neither can rewrite the requester, target
-- or creation time. Destructive deletion is a plain DELETE from the client;
-- before-delete triggers enforce the approval and clean non-cascade dependants,
-- and an AFTER DELETE trigger writes the audit from OLD (NEW is null on DELETE).

create table if not exists public.approval_requests (
  id            text primary key,
  action        text not null check (action in ('tournament-deletion', 'role-grant', 'payout-config')),
  target_ref    text not null,
  detail        text not null,
  requested_by  text not null,
  created_at    timestamptz not null default now(),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by    text,
  decided_at    timestamptz,
  decision_note text,
  check ((status = 'pending' and decided_by is null and decided_at is null)
         or status in ('approved', 'rejected'))
);

-- Retrofit the default for databases that applied an earlier revision of 0014.
alter table public.approval_requests alter column status set default 'pending';

create unique index if not exists idx_approval_requests_pending_action_target
  on public.approval_requests (action, target_ref) where status = 'pending';
create index if not exists idx_approval_requests_status_created
  on public.approval_requests (status, created_at);

alter table public.approval_requests enable row level security;

-- Owners decide every request; a requester can follow their own submission.
drop policy if exists "Owners read approval requests" on public.approval_requests;
create policy "Owners read approval requests" on public.approval_requests for select to authenticated
  using (
    (select private.can_manage_staff())
    or requested_by = (select public.current_player_id())::text
    or requested_by = (select auth.uid())::text
  );

drop policy if exists "Authenticated users request approvals" on public.approval_requests;
create policy "Authenticated users request approvals" on public.approval_requests for insert to authenticated
  with check (
    (
      requested_by = (select public.current_player_id())::text
      or requested_by = (select auth.uid())::text
    )
    and status = 'pending'
    and decided_by is null
    and decided_at is null
    and decision_note is null
  );

drop policy if exists "Owners decide approval requests" on public.approval_requests;
create policy "Owners decide approval requests" on public.approval_requests for update to authenticated
  using ((select private.can_manage_staff()) and status = 'pending')
  with check (
    (select private.can_manage_staff())
    and status in ('approved', 'rejected')
    and (
      decided_by = (select public.current_player_id())::text
      or decided_by = (select auth.uid())::text
    )
    and decided_at is not null
  );

-- Column-level grants stop clients changing identity/timestamp fields even if a
-- future policy is broadened; revoke table-wide INSERT first because column
-- privileges are additive on databases that applied an earlier revision.
-- The service role retains full maintenance access.
revoke all on public.approval_requests from anon;
grant select on public.approval_requests to authenticated;
revoke insert on public.approval_requests from authenticated;
grant insert (id, action, target_ref, detail, requested_by) on public.approval_requests to authenticated;
grant update (status, decided_by, decided_at, decision_note) on public.approval_requests to authenticated;
grant all on public.approval_requests to service_role;

-- A request can never arrive pre-approved: every insert starts pending and
-- only the owner UPDATE path may record a decision.
create or replace function private.keep_approval_inserts_pending() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
begin
  new.status := 'pending';
  new.decided_by := null;
  new.decided_at := null;
  new.decision_note := null;
  return new;
end;
$$;

drop trigger if exists trg_keep_approval_inserts_pending on public.approval_requests;
create trigger trg_keep_approval_inserts_pending
  before insert on public.approval_requests
  for each row execute function private.keep_approval_inserts_pending();

revoke all on function private.keep_approval_inserts_pending() from public, anon, authenticated;

create or replace function private.write_approval_audit() returns trigger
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
    case when tg_op = 'INSERT' then 'Approval requested'
         when new.status = 'approved' then 'Approval approved'
         else 'Approval rejected' end,
    new.target_ref,
    new.id || ' - ' || new.action || ' - ' || coalesce(new.decision_note, new.detail),
    case when tg_op = 'INSERT' then 'violet'
         when new.status = 'approved' then 'volt'
         else 'ember' end
  );
  return new;
end;
$$;

drop trigger if exists trg_audit_approval_requests on public.approval_requests;
create trigger trg_audit_approval_requests
  after insert or update of status on public.approval_requests
  for each row execute function private.write_approval_audit();

revoke all on function private.write_approval_audit() from public, anon, authenticated;

-- Owner-only deletion. An explicit grant is required because 0012 revoked DELETE
-- from authenticated; the RLS policy still limits the grant to owners.
drop policy if exists "Owners delete tournaments" on public.tournaments;
create policy "Owners delete tournaments" on public.tournaments for delete to authenticated
  using ((select private.can_manage_staff()));
revoke delete on public.tournaments from anon;
grant delete on public.tournaments to authenticated;

create or replace function private.require_deletion_approval() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
begin
  if not exists (
    select 1 from public.approval_requests ar
     where ar.action = 'tournament-deletion'
       and ar.target_ref = old.id
       and ar.status = 'approved'
  ) then
    raise exception 'An approved tournament-deletion request is required';
  end if;
  return old;
end;
$$;

drop trigger if exists trg_require_deletion_approval on public.tournaments;
create trigger trg_require_deletion_approval
  before delete on public.tournaments
  for each row execute function private.require_deletion_approval();

-- Only tables with a non-cascade FK need manual cleanup. Legacy cascade FKs
-- (registrations, check-ins, bracket matches, standings) and the audit/approval
-- history are deliberately left untouched.
create or replace function private.cleanup_tournament_dependencies() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
begin
  delete from public.result_submissions where tournament_id = old.id;
  delete from public.disputes where tournament_id = old.id;
  delete from public.room_assignments where tournament_id = old.id;
  delete from public.check_in_receipts where tournament_id = old.id;
  delete from public.scheduled_reminders where tournament_id = old.id;
  delete from public.tournament_registration_records where tournament_id = old.id;
  delete from public.standings_snapshots where tournament_id = old.id;
  return old;
end;
$$;

drop trigger if exists trg_cleanup_tournament_dependencies on public.tournaments;
create trigger trg_cleanup_tournament_dependencies
  before delete on public.tournaments
  for each row execute function private.cleanup_tournament_dependencies();

-- 0012's write_audit() is UPDATE-oriented for tournaments. Deletion needs an
-- OLD-based writer so the audit keeps the removed event's id, title and actor.
create or replace function private.write_delete_audit() returns trigger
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
    case tg_table_name when 'tournaments' then 'Tournament deleted' else 'Row deleted' end,
    old.id,
    coalesce(old.title, old.id),
    'ember'
  );
  return old;
end;
$$;

drop trigger if exists trg_audit_tournament_deletion on public.tournaments;
create trigger trg_audit_tournament_deletion
  after delete on public.tournaments
  for each row execute function private.write_delete_audit();

revoke all on function private.require_deletion_approval() from public, anon, authenticated;
revoke all on function private.cleanup_tournament_dependencies() from public, anon, authenticated;
revoke all on function private.write_delete_audit() from public, anon, authenticated;
