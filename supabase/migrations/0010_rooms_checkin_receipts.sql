-- Room/lobby publication and in-person check-in receipts.
--
-- Room visibility is decided in the database by a private SECURITY DEFINER
-- helper; the publishable client can only select rows RLS returns. Receipts
-- have no client INSERT grant: the trusted trigger on the existing
-- tournament_check_ins write binds the recipient from the RLS-protected row
-- and generates the code server-side. No plaintext lobby password is stored.

create table if not exists public.room_assignments (
  id                 text primary key,
  scope              text not null check (scope in ('tournament', 'match')),
  tournament_id      text not null references public.tournaments(id) on delete cascade,
  match_id           text references public.matches(id) on delete cascade,
  room_id            text not null,
  join_link          text,
  lobby_password_ref text,
  opens_at           timestamptz not null,
  closes_at          timestamptz not null,
  created_at         timestamptz not null default now(),
  check (opens_at < closes_at),
  check (scope = 'tournament' or match_id is not null)
);

create table if not exists public.check_in_receipts (
  id            text primary key,
  tournament_id text not null references public.tournaments(id) on delete cascade,
  player_id     text not null references public.players(id) on delete cascade,
  code          text not null,
  issued_at     timestamptz not null default now(),
  expires_at    timestamptz,
  unique (tournament_id, player_id)
);

create index if not exists idx_room_assignments_tournament on public.room_assignments (tournament_id, match_id);
create index if not exists idx_room_assignments_window on public.room_assignments (opens_at, closes_at);
create index if not exists idx_check_in_receipts_player on public.check_in_receipts (player_id, issued_at desc);

-- SECURITY DEFINER avoids RLS recursion. Registered/checked-in players,
-- tournament-scoped staff and admins may see room fields; everyone else may
-- not even select the row. Never grant this helper to anon/authenticated.
create or replace function private.can_view_room_details(
  p_tournament_id text, p_match_id text default null
) returns boolean
language sql security definer set search_path = pg_catalog, private, public as $$
  select
    (select public.is_admin())
    or exists (
      select 1 from public.staff_assignments sa
       where sa.user_id = (select auth.uid())
         and sa.role in ('tournament_manager', 'match_referee')
         and (sa.tournament_id = '*' or sa.tournament_id = p_tournament_id)
    )
    or exists (
      select 1 from public.tournament_registrations tr
       where tr.tournament_id = p_tournament_id
         and tr.player_id = (select public.current_player_id())
    )
    or exists (
      select 1 from public.tournament_check_ins ci
       where ci.tournament_id = p_tournament_id
         and ci.player_id = (select public.current_player_id())
    );
$$;

revoke all on function private.can_view_room_details(text, text) from anon, authenticated;
revoke all on function private.can_view_room_details(text, text) from public;

alter table public.room_assignments enable row level security;
alter table public.check_in_receipts enable row level security;

drop policy if exists "Eligible players read room assignments" on public.room_assignments;
create policy "Eligible players read room assignments" on public.room_assignments for select to authenticated
  using ((select private.can_view_room_details(tournament_id, match_id)));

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

drop policy if exists "Owners and admins read receipts" on public.check_in_receipts;
create policy "Owners and admins read receipts" on public.check_in_receipts for select to authenticated
  using (player_id = (select public.current_player_id()) or (select public.is_admin()));

-- Grants bind with RLS. Receipts are SELECT-only for publishable clients.
revoke all on public.room_assignments from anon, authenticated;
revoke all on public.check_in_receipts from anon, authenticated;
grant select on public.room_assignments to authenticated;
grant insert, update, delete on public.room_assignments to authenticated;
grant select on public.check_in_receipts to authenticated;
revoke insert, update, delete on public.check_in_receipts from authenticated;
grant all on public.room_assignments to service_role;
grant all on public.check_in_receipts to service_role;

-- Trusted issue path. NEW.player_id is already constrained by the 0001
-- check-in policy to the signed-in player or an admin checking in someone
-- else; the extra guard documents that no caller-supplied owner is accepted.
create or replace function private.issue_check_in_receipt() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
declare
  recipient text := new.player_id;
  code_suffix text;
begin
  if recipient is null then
    select player_id into recipient from public.profiles where user_id = (select auth.uid());
  end if;
  if recipient is null then
    return new;
  end if;
  if recipient <> (select public.current_player_id()) and not (select public.is_admin()) then
    return new;
  end if;

  code_suffix := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  insert into public.check_in_receipts (id, tournament_id, player_id, code, issued_at)
  values (
    'rcpt_' || replace(gen_random_uuid()::text, '-', ''),
    new.tournament_id,
    recipient,
    'TMX-' || left(regexp_replace(new.tournament_id, '^[a-z]+_', ''), 12)
      || '-' || left(regexp_replace(recipient, '^[a-z]+_', ''), 12)
      || '-' || code_suffix,
    now()
  )
  on conflict (tournament_id, player_id) do nothing;
  return new;
end;
$$;

revoke all on function private.issue_check_in_receipt() from anon, authenticated;
revoke all on function private.issue_check_in_receipt() from public;

drop trigger if exists trg_issue_check_in_receipt on public.tournament_check_ins;
create trigger trg_issue_check_in_receipt
after insert on public.tournament_check_ins
for each row execute function private.issue_check_in_receipt();

drop trigger if exists trg_audit_room_assignments on public.room_assignments;
create trigger trg_audit_room_assignments
after insert or update or delete on public.room_assignments
for each row execute function private.write_audit();

drop trigger if exists trg_audit_check_in_receipts on public.check_in_receipts;
create trigger trg_audit_check_in_receipts
after insert on public.check_in_receipts
for each row execute function private.write_audit();

comment on table public.room_assignments is
  'Organiser-published room windows. lobby_password_ref is an opaque reference; plaintext passwords are never stored.';
comment on table public.check_in_receipts is
  'Receipts issued once per (tournament, player) by the trusted check-in trigger.';
