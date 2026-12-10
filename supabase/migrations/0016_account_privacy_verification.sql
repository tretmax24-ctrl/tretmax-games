-- Task 9 - account privacy and verification requests.
--
-- Privacy columns are additive and default to the existing public behaviour.
-- Handle uniqueness is case-insensitive: cleanup duplicate seed rows first
-- (one player per lower(handle)) before this migration is applied;
-- uniqueness is never weakened to accommodate dirty data.
--
-- Verification proof is a text reference only. No Storage bucket is created,
-- no identity document is uploaded, and no service-role key is introduced.

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'players' and column_name = 'profile_visibility'
  ) then
    alter table public.players add column profile_visibility text not null default 'public' check (profile_visibility in ('public', 'friends', 'private'));
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'players' and column_name = 'hide_stats'
  ) then
    alter table public.players add column hide_stats boolean not null default false;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'players' and column_name = 'hide_from_search'
  ) then
    alter table public.players add column hide_from_search boolean not null default false;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'players' and column_name = 'social_links'
  ) then
    alter table public.players add column social_links jsonb not null default '[]'::jsonb;
  end if;
end $$;

create unique index if not exists idx_players_lower_handle on public.players (lower(handle));
create index if not exists idx_players_visibility on public.players (profile_visibility, hide_from_search);

-- Keep the notification check in step with src/types/NotificationType.
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in (
    'tournament', 'registration', 'match', 'checkin', 'bracket', 'result',
    'team', 'invitation', 'dispute', 'announcement', 'reminder', 'verification'
  ));

create table if not exists public.verification_requests (
  id          text primary key,
  player_id   text not null references public.players(id),
  proof_note  text not null check (btrim(proof_note) <> ''),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  review_note text,
  reviewer_id text,
  check (
    (status = 'pending' and reviewed_at is null and review_note is null and reviewer_id is null)
    or status in ('approved', 'rejected')
  )
);

create unique index if not exists idx_verification_requests_one_pending
  on public.verification_requests (player_id) where status = 'pending';
create index if not exists idx_verification_requests_status_submitted
  on public.verification_requests (status, submitted_at);

alter table public.verification_requests enable row level security;

drop policy if exists "Players read own verification requests" on public.verification_requests;
create policy "Players read own verification requests" on public.verification_requests for select to authenticated
  using (player_id = (select public.current_player_id()));

drop policy if exists "Players submit own verification requests" on public.verification_requests;
create policy "Players submit own verification requests" on public.verification_requests for insert to authenticated
  with check (
    player_id = (select public.current_player_id())
    and status = 'pending'
    and reviewed_at is null
    and review_note is null
    and reviewer_id is null
  );

drop policy if exists "Owners read verification requests" on public.verification_requests;
create policy "Owners read verification requests" on public.verification_requests for select to authenticated
  using ((select private.can_manage_staff()));

drop policy if exists "Owners review verification requests" on public.verification_requests;
create policy "Owners review verification requests" on public.verification_requests for update to authenticated
  using ((select private.can_manage_staff()) and status = 'pending')
  with check (
    (select private.can_manage_staff())
    and status in ('approved', 'rejected')
    and review_note is not null
    and btrim(review_note) <> ''
    and reviewed_at is not null
    and reviewer_id = (select public.current_player_id())::text
  );

-- No delete policy is provided: decisions are retained with the request.
revoke all on public.verification_requests from anon;
revoke delete on public.verification_requests from anon, authenticated;
grant select, insert on public.verification_requests to authenticated;
grant update (status, reviewed_at, review_note, reviewer_id) on public.verification_requests to authenticated;
grant all on public.verification_requests to service_role;

create or replace function private.guard_verification_review() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
begin
  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.reviewed_at := null;
    new.review_note := null;
    new.reviewer_id := null;
    return new;
  end if;

  if old.status <> 'pending' then
    raise exception 'Only pending requests can be reviewed';
  end if;
  if new.player_id <> old.player_id
     or new.proof_note <> old.proof_note
     or new.submitted_at <> old.submitted_at then
    raise exception 'Verification request fields are immutable';
  end if;
  if new.status not in ('approved', 'rejected') then
    raise exception 'Invalid review decision';
  end if;
  if new.review_note is null or btrim(new.review_note) = '' then
    raise exception 'A review note is required';
  end if;
  if not (select private.can_manage_staff()) then
    raise exception 'Only an organiser can review verification requests';
  end if;
  if new.reviewed_at is null then new.reviewed_at := now(); end if;
  if new.reviewer_id is null then new.reviewer_id := (select public.current_player_id()); end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_verification_review on public.verification_requests;
create trigger trg_guard_verification_review
  before insert or update of status, reviewed_at, review_note, reviewer_id
  on public.verification_requests
  for each row execute function private.guard_verification_review();

revoke all on function private.guard_verification_review() from public, anon, authenticated;

create or replace function private.write_verification_audit() returns trigger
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
    case when tg_op = 'INSERT' then 'Verification requested'
         when new.status = 'approved' then 'Verification approved'
         else 'Verification rejected' end,
    new.player_id,
    new.id || ' · ' || new.proof_note || coalesce(' · ' || new.review_note, ''),
    case when tg_op = 'INSERT' then 'violet'
         when new.status = 'approved' then 'volt'
         else 'ember' end
  );
  return new;
end;
$$;

drop trigger if exists trg_audit_verification_requests on public.verification_requests;
create trigger trg_audit_verification_requests
  after insert or update of status on public.verification_requests
  for each row execute function private.write_verification_audit();

revoke all on function private.write_verification_audit() from public, anon, authenticated;

create or replace function private.mark_player_verified_on_approval() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
begin
  if new.status = 'approved' and old.status <> 'approved' then
    update public.players set verified = true where id = new.player_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_verification_approval on public.verification_requests;
create trigger trg_verification_approval
  after update of status on public.verification_requests
  for each row execute function private.mark_player_verified_on_approval();

revoke all on function private.mark_player_verified_on_approval() from public, anon, authenticated;

create or replace function private.notify_verification_player() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
declare
  recipient uuid;
  headline text;
  message text;
begin
  select user_id into recipient from public.profiles where player_id = new.player_id;
  if recipient is null then return new; end if;

  if tg_op = 'INSERT' then
    headline := 'Verification request received';
    message := 'Request ' || new.id || ' is pending review.';
  elsif new.status = 'approved' then
    headline := 'Verification approved';
    message := 'Request ' || new.id || ' was approved. ' || coalesce(new.review_note, '');
  else
    headline := 'Verification rejected';
    message := 'Request ' || new.id || ' was rejected. ' || coalesce(new.review_note, '');
  end if;

  insert into public.notifications (id, user_id, player_id, type, title, body, created_at, read)
  values ('n_' || replace(gen_random_uuid()::text, '-', ''), recipient, new.player_id,
          'verification', headline, message, now(), false);
  return new;
end;
$$;

drop trigger if exists trg_notify_verification_player on public.verification_requests;
create trigger trg_notify_verification_player
  after insert or update of status on public.verification_requests
  for each row execute function private.notify_verification_player();

revoke all on function private.notify_verification_player() from public, anon, authenticated;

-- Game identifiers remain editable by their owner through updatePlayer; only
-- the narrow writes below are granted alongside the public SELECT policy.
drop policy if exists "Players insert own game ids" on public.player_game_ids;
create policy "Players insert own game ids" on public.player_game_ids for insert to authenticated
  with check (player_id = (select public.current_player_id()));
drop policy if exists "Players update own game ids" on public.player_game_ids;
create policy "Players update own game ids" on public.player_game_ids for update to authenticated
  using (player_id = (select public.current_player_id()))
  with check (player_id = (select public.current_player_id()));
drop policy if exists "Players delete own game ids" on public.player_game_ids;
create policy "Players delete own game ids" on public.player_game_ids for delete to authenticated
  using (player_id = (select public.current_player_id()));
grant insert, update, delete on public.player_game_ids to authenticated;
