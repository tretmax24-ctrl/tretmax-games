-- Task 2.2 - server-side check-in registration invariant.
--
-- Forward fix for databases that already applied 0001: replace the check-in
-- function in place so the existing trg_enforce_check_in trigger keeps calling
-- it. The tournament existence, check-in-required and check-in-window checks
-- are preserved verbatim; a player may now check in only while holding an
-- active registration for the tournament, from either the legacy
-- tournament_registrations rows or the authoritative registration records
-- introduced in 0012. No trigger is recreated and no data is modified.

create or replace function private.enforce_check_in() returns trigger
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

  -- Legacy registrations are active by their existence: withdrawals delete the
  -- row. Records from 0012 carry an explicit active-status set.
  if not exists (
    select 1 from public.tournament_registrations
     where tournament_id = new.tournament_id and player_id = new.player_id
  ) and not exists (
    select 1 from public.tournament_registration_records
     where tournament_id = new.tournament_id and player_id = new.player_id
       and status in ('registered', 'waitlisted')
  ) then
    raise exception 'Player % is not registered for tournament %', new.player_id, new.tournament_id;
  end if;

  return new;
end;
$$;
