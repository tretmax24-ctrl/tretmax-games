-- Reminder preferences and due rows for the local tab ticker.
--
-- Server-side scheduling (pg_cron/Edge Function) is deferred in this release.
-- This migration only stores preferences and due rows; reminders fire from a
-- 60-second local tab timer in the open app. Publishable clients can read
-- their own rows and change their own preferences, but cannot directly insert
-- or update reminders. Trusted, permission-gated functions own that path.

create table if not exists public.reminder_preferences (
  id         text primary key,
  player_id  text not null references public.players(id) on delete cascade,
  type       text not null check (type in ('checkin-opens', 'checkin-closes', 'match-start', 'registration-deadline')),
  enabled    boolean not null default true,
  created_at timestamptz not null default now(),
  unique (player_id, type)
);

create table if not exists public.scheduled_reminders (
  id            text primary key,
  type          text not null check (type in ('checkin-opens', 'checkin-closes', 'match-start', 'registration-deadline')),
  tournament_id text not null references public.tournaments(id) on delete cascade,
  match_id      text references public.matches(id) on delete cascade,
  player_id     text not null references public.players(id) on delete cascade,
  due_at        timestamptz not null,
  status        text not null default 'pending' check (status in ('pending', 'sent', 'cancelled')),
  created_at    timestamptz not null default now(),
  unique (type, tournament_id, match_id, player_id, due_at)
);

-- NULL match_id is distinct in a plain UNIQUE constraint; this functional key
-- enforces the documented dedupe tuple for tournament-wide reminders too.
create unique index if not exists uq_scheduled_reminders_dedupe
  on public.scheduled_reminders (type, tournament_id, coalesce(match_id, ''), player_id, due_at);
create index if not exists idx_reminder_preferences_player on public.reminder_preferences (player_id);
create index if not exists idx_scheduled_reminders_player_due on public.scheduled_reminders (player_id, due_at);
create index if not exists idx_scheduled_reminders_status_due on public.scheduled_reminders (status, due_at);

alter table public.reminder_preferences enable row level security;
alter table public.scheduled_reminders enable row level security;

drop policy if exists "Players read own reminder preferences" on public.reminder_preferences;
create policy "Players read own reminder preferences" on public.reminder_preferences for select to authenticated
  using (player_id = (select public.current_player_id()) or (select public.is_admin()));

drop policy if exists "Players insert own reminder preferences" on public.reminder_preferences;
create policy "Players insert own reminder preferences" on public.reminder_preferences for insert to authenticated
  with check (player_id = (select public.current_player_id()));

drop policy if exists "Players update own reminder preferences" on public.reminder_preferences;
create policy "Players update own reminder preferences" on public.reminder_preferences for update to authenticated
  using (player_id = (select public.current_player_id()))
  with check (player_id = (select public.current_player_id()));

drop policy if exists "Players read own reminders" on public.scheduled_reminders;
create policy "Players read own reminders" on public.scheduled_reminders for select to authenticated
  using (player_id = (select public.current_player_id()));

drop policy if exists "Admins read all reminders" on public.scheduled_reminders;
create policy "Admins read all reminders" on public.scheduled_reminders for select to authenticated
  using ((select public.is_admin()));

revoke all on public.reminder_preferences from anon, authenticated;
revoke all on public.scheduled_reminders from anon, authenticated;
grant select, insert, update on public.reminder_preferences to authenticated;
grant select on public.scheduled_reminders to authenticated;
grant all on public.reminder_preferences to service_role;
grant all on public.scheduled_reminders to service_role;

-- Core scheduling is private and definer-rights so a player cannot insert due
-- rows directly. The public wrapper is gated by the tournament manager check.
create or replace function private.schedule_reminders(p_tournament_id text)
returns setof public.scheduled_reminders
language plpgsql security definer set search_path = pg_catalog, private, public as $$
declare
  event record;
  participant record;
  fixture record;
  wanted text;
  enabled boolean;
begin
  if not (select private.is_tournament_manager(p_tournament_id)) then
    raise exception 'Only an organiser can schedule reminders';
  end if;
  select * into event from public.tournaments where id = p_tournament_id;
  if not found then
    raise exception 'Tournament not found';
  end if;

  for participant in
    select distinct tr.player_id from public.tournament_registrations tr
     where tr.tournament_id = p_tournament_id
  loop
    foreach wanted in array array[
      'registration-deadline', 'checkin-opens', 'checkin-closes', 'match-start'
    ] loop
      select coalesce(rp.enabled, true) into enabled
        from public.reminder_preferences rp
       where rp.player_id = participant.player_id and rp.type = wanted;
      enabled := coalesce(enabled, true);
      if enabled then
        if wanted in ('registration-deadline', 'checkin-opens') then
          insert into public.scheduled_reminders
            (id, type, tournament_id, player_id, due_at, status)
          values
            ('rem_' || replace(gen_random_uuid()::text, '-', ''), wanted, p_tournament_id,
             participant.player_id, event.registration_deadline, 'pending')
          on conflict (type, tournament_id, coalesce(match_id, ''), player_id, due_at) do nothing;
        elsif wanted = 'checkin-closes' then
          insert into public.scheduled_reminders
            (id, type, tournament_id, player_id, due_at, status)
          values
            ('rem_' || replace(gen_random_uuid()::text, '-', ''), wanted, p_tournament_id,
             participant.player_id, event.start_date, 'pending')
          on conflict (type, tournament_id, coalesce(match_id, ''), player_id, due_at) do nothing;
        else
          for fixture in
            select m.id, m.scheduled_at from public.matches m where m.tournament_id = p_tournament_id
          loop
            insert into public.scheduled_reminders
              (id, type, tournament_id, match_id, player_id, due_at, status)
            values
              ('rem_' || replace(gen_random_uuid()::text, '-', ''), wanted, p_tournament_id,
               fixture.id, participant.player_id, fixture.scheduled_at, 'pending')
            on conflict (type, tournament_id, coalesce(match_id, ''), player_id, due_at) do nothing;
          end loop;
        end if;
      end if;
    end loop;
  end loop;

  return query select * from public.scheduled_reminders sr where sr.tournament_id = p_tournament_id;
end;
$$;

create or replace function private.mark_reminder_sent(p_id text)
returns public.scheduled_reminders
language plpgsql security definer set search_path = pg_catalog, private, public as $$
declare
  result public.scheduled_reminders;
begin
  if not exists (
    select 1 from public.scheduled_reminders sr
     where sr.id = p_id
       and (sr.player_id = (select public.current_player_id()) or (select public.is_admin()))
  ) then
    raise exception 'Reminder is not available';
  end if;
  update public.scheduled_reminders sr set status = 'sent'
   where sr.id = p_id and sr.status = 'pending'
  returning sr.* into result;
  if not found then
    select sr.* into result from public.scheduled_reminders sr where sr.id = p_id;
  end if;
  return result;
end;
$$;

revoke all on function private.schedule_reminders(text) from anon, authenticated;
revoke all on function private.mark_reminder_sent(text) from anon, authenticated;
revoke all on function private.schedule_reminders(text) from public;
revoke all on function private.mark_reminder_sent(text) from public;

create or replace function public.schedule_tournament_reminders(p_tournament_id text)
returns setof public.scheduled_reminders
language sql security definer set search_path = pg_catalog, private, public as $$
  select * from private.schedule_reminders(p_tournament_id);
$$;

create or replace function public.mark_scheduled_reminder_sent(p_id text)
returns public.scheduled_reminders
language sql security definer set search_path = pg_catalog, private, public as $$
  select * from private.mark_reminder_sent(p_id);
$$;

revoke all on function public.schedule_tournament_reminders(text) from anon, authenticated;
revoke all on function public.mark_scheduled_reminder_sent(text) from anon, authenticated;
revoke all on function public.schedule_tournament_reminders(text) from public;
revoke all on function public.mark_scheduled_reminder_sent(text) from public;
grant execute on function public.schedule_tournament_reminders(text) to authenticated;
grant execute on function public.mark_scheduled_reminder_sent(text) to authenticated;

drop trigger if exists trg_audit_reminder_preferences on public.reminder_preferences;
create trigger trg_audit_reminder_preferences
after insert or update on public.reminder_preferences
for each row execute function private.write_audit();

drop trigger if exists trg_audit_scheduled_reminders on public.scheduled_reminders;
create trigger trg_audit_scheduled_reminders
after update of status on public.scheduled_reminders
for each row execute function private.write_audit();

comment on table public.reminder_preferences is
  'Player-owned reminder opt-ins. Defaults to enabled for all four types when no row exists.';
comment on table public.scheduled_reminders is
  'Due rows for the local tab timer. Server-side scheduling (pg_cron/Edge Function) is deferred in this release.';
