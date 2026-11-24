-- Notification delivery to other participants.
--
-- Client INSERTs stay restricted to the signed-in player's own row. A
-- repository caller cannot safely choose an arbitrary recipient through RLS
-- without new context columns describing the related record, so cross-player
-- delivery is performed only by SECURITY DEFINER triggers on trusted domain
-- writes. No service-role key, RLS bypass, or anon write is introduced.

alter table public.notifications add column if not exists player_id text;

update public.notifications n
   set player_id = p.player_id
  from public.profiles p
 where p.user_id = n.user_id
   and n.player_id is null;

alter table public.notifications drop constraint if exists notifications_player_fk;
alter table public.notifications add constraint notifications_player_fk
  foreign key (player_id) references public.players(id) on delete cascade;

-- 0001 predates the invitation/dispute notification types; keep the database
-- check in step with src/types/NotificationType.
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in (
    'tournament', 'registration', 'match', 'checkin', 'bracket',
    'result', 'team', 'invitation', 'dispute', 'announcement'
  ));

create index if not exists idx_notifications_player_created on public.notifications (player_id, created_at desc);

-- Keep the recipient identity and auth user consistent for every insert path.
create or replace function private.sync_notification_recipient() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
begin
  if new.player_id is null and new.user_id is not null then
    select p.player_id into new.player_id from public.profiles p where p.user_id = new.user_id;
  end if;
  if new.user_id is null and new.player_id is not null then
    select p.user_id into new.user_id from public.profiles p where p.player_id = new.player_id;
  end if;

  if new.player_id is null or new.user_id is null then
    raise exception 'Notification recipient must map to a profile';
  end if;
  if not exists (
    select 1 from public.profiles p
     where p.user_id = new.user_id and p.player_id = new.player_id
  ) then
    raise exception 'Notification recipient and user must match';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_notification_recipient on public.notifications;
create trigger trg_sync_notification_recipient
before insert or update of user_id, player_id on public.notifications
for each row execute function private.sync_notification_recipient();

-- Tighten the INSERT policy: the client may only create its own notification.
drop policy if exists "Users create own notifications" on public.notifications;
create policy "Users create own notifications" on public.notifications for insert to authenticated
  with check (player_id = (select current_player_id()) and user_id = (select auth.uid()));

-- Grants are intentionally unchanged: authenticated already has insert/update
-- on notifications from 0001, and anon has no write grant.

-- Append-only audit for notification delivery.
create or replace function private.write_notification_audit() returns trigger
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
    'Notification created',
    coalesce(new.player_id, ''),
    new.title,
    'aqua'
  );
  return new;
end;
$$;

drop trigger if exists trg_audit_notifications on public.notifications;
create trigger trg_audit_notifications
after insert on public.notifications
for each row execute function private.write_notification_audit();

-- Trusted delivery helpers. Both resolve auth users from profiles inside a
-- definer function; callers never supply another player's user id.
create or replace function private.notify_player(
  p_player_id text, p_type text, p_title text, p_body text
) returns void
language plpgsql security definer set search_path = pg_catalog, private, public as $$
begin
  -- Mirror the client's notify() helper: a write never notifies its own actor.
  if p_player_id is null or p_player_id = (select current_player_id()) then
    return;
  end if;

  insert into public.notifications (id, user_id, player_id, type, title, body, created_at, read)
  select 'n_' || replace(gen_random_uuid()::text, '-', ''), pr.user_id, pr.player_id,
         p_type, p_title, p_body, now(), false
    from public.profiles pr
   where pr.player_id = p_player_id;
end;
$$;

create or replace function private.notify_organisers(
  p_actor_player_id text, p_type text, p_title text, p_body text
) returns void
language plpgsql security definer set search_path = pg_catalog, private, public as $$
begin
  insert into public.notifications (id, user_id, player_id, type, title, body, created_at, read)
  select 'n_' || replace(gen_random_uuid()::text, '-', ''), pr.user_id, pr.player_id,
         p_type, p_title, p_body, now(), false
    from public.profiles pr
    join public.user_roles ur on ur.user_id = pr.user_id
   where ur.role in ('admin', 'owner')
     and pr.player_id <> p_actor_player_id;
end;
$$;

-- Registration: notify admins/owners, never the registering player.
create or replace function private.notify_registration_organiser() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
declare
  tournament_title text;
  actor_handle text;
begin
  select title into tournament_title from public.tournaments where id = new.tournament_id;
  select handle into actor_handle from public.players where id = new.player_id;

  perform private.notify_organisers(
    new.player_id,
    'registration',
    'New registration',
    coalesce(actor_handle, new.player_id) || ' registered for '
      || coalesce(tournament_title, new.tournament_id) || '.'
  );
  return new;
end;
$$;

drop trigger if exists trg_notify_registration_organiser on public.tournament_registrations;
create trigger trg_notify_registration_organiser
after insert on public.tournament_registrations
for each row execute function private.notify_registration_organiser();

-- Check-in: a player checks in -> notify organisers; an organiser checks a
-- player in -> notify that player.
create or replace function private.notify_check_in_recipient() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
declare
  tournament_title text;
  actor_handle text;
begin
  select title into tournament_title from public.tournaments where id = new.tournament_id;

  if (select current_player_id()) = new.player_id then
    select handle into actor_handle from public.players where id = new.player_id;
    perform private.notify_organisers(
      new.player_id,
      'checkin',
      'Player checked in',
      coalesce(actor_handle, new.player_id) || ' checked in for '
        || coalesce(tournament_title, new.tournament_id) || '.'
    );
  else
    perform private.notify_player(
      new.player_id,
      'checkin',
      'Organiser check-in recorded',
      'Your spot at ' || coalesce(tournament_title, new.tournament_id)
        || ' was confirmed by an organiser.'
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_check_in_recipient on public.tournament_check_ins;
create trigger trg_notify_check_in_recipient
after insert on public.tournament_check_ins
for each row execute function private.notify_check_in_recipient();

-- Admin result reviews use handle-based submitter labels in result_submissions.
create or replace function private.notify_result_review() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
declare
  submitter_id text;
  tournament_title text;
begin
  if old.status = 'pending' and new.status in ('approved', 'rejected') then
    select p.id into submitter_id from public.players p where p.handle = new.submitted_by;
    select title into tournament_title from public.tournaments where id = new.tournament_id;

    if submitter_id is not null then
      perform private.notify_player(
        submitter_id,
        'result',
        'Result reviewed',
        coalesce(new.submitted_by, 'Your team') || ', your result for '
          || coalesce(tournament_title, new.tournament_id) || ' was ' || new.status || '.'
      );
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_result_review on public.result_submissions;
create trigger trg_notify_result_review
after update of status on public.result_submissions
for each row execute function private.notify_result_review();

-- Match reviews notify the submitter and the referee assigned before review.
-- The repository records the reviewer as the new referee, so trigger delivery
-- must read old.referee_id to reach the previously assigned referee.
create or replace function private.notify_match_review_recipient() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
begin
  if old.status = 'result-submitted' and new.status in ('completed', 'disputed') then
    if new.submitted_by is not null then
      perform private.notify_player(
        new.submitted_by,
        'result',
        'Result reviewed',
        'Your result for ' || coalesce(new.tournament_title, new.tournament_id)
          || ' was ' || case when new.status = 'completed' then 'approved' else 'rejected' end || '.'
      );
    end if;
    if old.referee_id is not null and old.referee_id <> new.submitted_by then
      perform private.notify_player(
        old.referee_id,
        'result',
        'Result review recorded',
        'A result for ' || coalesce(new.tournament_title, new.tournament_id)
          || ' was ' || case when new.status = 'completed' then 'approved' else 'rejected' end || '.'
      );
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_match_review_recipient on public.matches;
create trigger trg_notify_match_review_recipient
after update of status on public.matches
for each row execute function private.notify_match_review_recipient();

-- Dispute outcomes notify the player who opened the dispute.
create or replace function private.notify_dispute_recipient() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
declare
  disputer_id text;
  tournament_title text;
begin
  if old.status is distinct from new.status and new.status in ('resolved', 'dismissed') then
    select p.id into disputer_id from public.players p where p.handle = new.opened_by;
    select title into tournament_title from public.tournaments where id = new.tournament_id;

    if disputer_id is not null then
      perform private.notify_player(
        disputer_id,
        'dispute',
        case when new.status = 'resolved' then 'Dispute resolved' else 'Dispute dismissed' end,
        coalesce(new.opened_by, 'Your team') || ', your dispute for '
          || coalesce(tournament_title, new.tournament_id) || ' was ' || new.status || '.'
      );
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_dispute_recipient on public.disputes;
create trigger trg_notify_dispute_recipient
after update of status on public.disputes
for each row execute function private.notify_dispute_recipient();

-- Team invitation/response/transfer recipients are already delivered by the
-- definer triggers in 0008; this migration intentionally adds no duplicates.
