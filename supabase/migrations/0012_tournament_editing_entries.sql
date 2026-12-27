-- Task 7: safe tournament editing and authoritative registration records.
-- All tournament columns are additive; the legacy composite-PK registration and
-- check-in tables are deliberately untouched.

do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'tournaments' and column_name = 'version'
  ) then
    alter table public.tournaments add column version integer not null default 1;
  end if;
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'tournaments' and column_name = 'updated_at'
  ) then
    alter table public.tournaments add column updated_at timestamptz not null default now();
  end if;
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'tournaments' and column_name = 'rules'
  ) then
    alter table public.tournaments add column rules text[];
  end if;
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'tournaments' and column_name = 'eligibility'
  ) then
    alter table public.tournaments add column eligibility text[];
  end if;
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'tournaments' and column_name = 'capacity_reduction_reason'
  ) then
    -- Audit-only internal column: never mapped into the Tournament type.
    alter table public.tournaments add column capacity_reduction_reason text;
  end if;
end $$;

create table if not exists public.tournament_registration_records (
  id text primary key,
  tournament_id text not null references public.tournaments(id) on delete cascade,
  player_id text not null references public.players(id) on delete cascade,
  status text not null check (status in ('registered', 'waitlisted', 'withdrawn', 'removed')),
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  promoted_at timestamptz
);

-- Only one active row per player/event; removed and withdrawn entries are kept
-- for history and never block a later registration.
create unique index if not exists idx_tournament_registration_records_active
  on public.tournament_registration_records (tournament_id, player_id)
  where status in ('registered', 'waitlisted');

create index if not exists idx_tournament_registration_records_tournament
  on public.tournament_registration_records (tournament_id, created_at);
create index if not exists idx_tournament_registration_records_player
  on public.tournament_registration_records (player_id);

alter table public.tournament_registration_records enable row level security;

-- Tournament edits are manager-only; the broad admin update policy is replaced.
drop policy if exists "Admins update tournaments" on public.tournaments;
create policy "Managers update tournaments" on public.tournaments for update to authenticated
  using ((select private.is_tournament_manager(id)))
  with check ((select private.is_tournament_manager(id)));

drop policy if exists "Managers read registration records" on public.tournament_registration_records;
create policy "Managers read registration records" on public.tournament_registration_records for select to authenticated
  using ((select private.is_tournament_manager(tournament_id)));

drop policy if exists "Players read own registration records" on public.tournament_registration_records;
create policy "Players read own registration records" on public.tournament_registration_records for select to authenticated
  using (player_id = (select current_player_id()));

drop policy if exists "Managers insert registration records" on public.tournament_registration_records;
create policy "Managers insert registration records" on public.tournament_registration_records for insert to authenticated
  with check ((select private.is_tournament_manager(tournament_id)));

-- A player may only create their own initial registration; status escalation
-- (waitlist promotion, removal, overrides) stays with tournament managers.
drop policy if exists "Players insert own registration" on public.tournament_registration_records;
create policy "Players insert own registration" on public.tournament_registration_records for insert to authenticated
  with check (player_id = (select current_player_id()) and status in ('registered'));

drop policy if exists "Managers update registration records" on public.tournament_registration_records;
create policy "Managers update registration records" on public.tournament_registration_records for update to authenticated
  using ((select private.is_tournament_manager(tournament_id)))
  with check ((select private.is_tournament_manager(tournament_id)));

drop policy if exists "Managers delete registration records" on public.tournament_registration_records;
create policy "Managers delete registration records" on public.tournament_registration_records for delete to authenticated
  using ((select private.is_tournament_manager(tournament_id)));

revoke insert, update, delete on public.tournaments from anon;
revoke delete on public.tournaments from authenticated;
grant select, insert, update on public.tournaments to authenticated;

revoke all on public.tournament_registration_records from anon;
revoke delete on public.tournament_registration_records from authenticated;
grant select, insert, update, delete on public.tournament_registration_records to authenticated;
grant all on public.tournament_registration_records to service_role;

-- The client sends its observed version; the trigger rejects stale edits and
-- owns the increment, so a concurrent write cannot be silently overwritten.
create or replace function private.enforce_tournament_version() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
begin
  if new.version <> old.version then
    raise exception 'Tournament changed while you were editing';
  end if;
  if new.max_participants < old.max_participants
     and nullif(btrim(coalesce(new.capacity_reduction_reason, '')), '') is null then
    raise exception 'A capacity reduction reason is required.';
  end if;
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_tournament_optimistic_lock on public.tournaments;
create trigger trg_tournament_optimistic_lock
  before update on public.tournaments
  for each row execute function private.enforce_tournament_version();

-- Extend the shared audit writer so tournament shrinks record the reason.
-- The rest of the behaviour matches 0007 and keeps the pinned search_path.
create or replace function private.write_audit() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
declare
  payload jsonb;
  actor_name text;
  audit_detail text;
begin
  if tg_op = 'DELETE' then payload := to_jsonb(old); else payload := to_jsonb(new); end if;

  select coalesce(pl.handle, p.display_name, u.email, 'System')
    into actor_name
    from auth.users u
    left join public.profiles p on p.user_id = u.id
    left join public.players pl on pl.id = p.player_id
   where u.id = (select auth.uid());

  audit_detail := coalesce(
    payload ->> 'result_note', payload ->> 'review_note', payload ->> 'resolution_note',
    payload ->> 'status', payload ->> 'role',
    ''
  );
  if tg_table_name = 'tournaments' and tg_op = 'UPDATE'
     and coalesce(new.max_participants, 0) < coalesce(old.max_participants, 0) then
    audit_detail := audit_detail || ' - capacity reduction reason: ' || coalesce(new.capacity_reduction_reason, '');
  end if;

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
      when 'staff_assignments' then case tg_op when 'DELETE' then 'Staff role removed' else 'Staff role changed' end
      when 'team_members' then case tg_op when 'DELETE' then 'Team role removed' else 'Team role changed' end
      when 'tournament_registration_records' then 'Registration changed'
      else tg_op
    end,
    coalesce(payload ->> 'tournament_id', payload ->> 'team_id', payload ->> 'id', '-'),
    audit_detail,
    case tg_table_name
      when 'disputes' then 'ember'
      when 'result_submissions' then 'volt'
      when 'matches' then 'violet'
      when 'staff_assignments' then 'aqua'
      when 'team_members' then 'aqua'
      when 'tournament_registration_records' then 'aqua'
      else 'neutral'
    end
  );
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

-- Replace the earlier generic tournament audit so there is exactly one entry.
drop trigger if exists trg_audit_tournaments on public.tournaments;
drop trigger if exists trg_audit_tournament_edits on public.tournaments;
create trigger trg_audit_tournament_edits
  after update on public.tournaments
  for each row execute function private.write_audit();

drop trigger if exists trg_audit_registration_changes on public.tournament_registration_records;
create trigger trg_audit_registration_changes
  after insert or update or delete on public.tournament_registration_records
  for each row execute function private.write_audit();

-- Promotion is a single manager-gated write: lock the intended waitlisted row,
-- reject every other target, clear any stale removal reason, notify the player
-- and let the audit trigger record the change. No service role is involved.
create or replace function public.promote_registration(p_tournament_id text, p_player_id text)
returns text
language plpgsql security definer set search_path = pg_catalog, private, public as $$
declare
  record_id text;
  tournament_title text;
begin
  if not (select private.is_tournament_manager(p_tournament_id)) then
    raise exception 'Not allowed to manage this tournament';
  end if;

  select id into record_id
    from public.tournament_registration_records
   where tournament_id = p_tournament_id
     and player_id = p_player_id
     and status = 'waitlisted' for update;

  if record_id is null then
    raise exception 'That player is not waitlisted for this tournament';
  end if;

  select title into tournament_title from public.tournaments where id = p_tournament_id;

  update public.tournament_registration_records
     set status = 'registered', promoted_at = now(), updated_at = now(), reason = null
   where id = record_id;

  perform private.notify_player(
    p_player_id,
    'registration',
    'Waitlist promotion',
    'You were promoted from the waitlist for ' || coalesce(tournament_title, p_tournament_id) || '.'
  );

  return record_id;
end;
$$;

revoke all on function public.promote_registration(text, text) from public, anon;
grant execute on function public.promote_registration(text, text) to authenticated;
