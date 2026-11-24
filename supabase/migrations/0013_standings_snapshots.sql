-- Task 7: immutable, publicly readable standings snapshots.
-- Clients can read and export snapshots but cannot write them directly; the
-- single manager-gated SECURITY DEFINER function publishes atomically.

create table if not exists public.standings_snapshots (
  id text primary key,
  tournament_id text not null unique references public.tournaments(id) on delete cascade,
  title text not null,
  published_at timestamptz not null default now(),
  published_by text not null
);

create table if not exists public.standings_snapshot_rows (
  snapshot_id text not null references public.standings_snapshots(id) on delete cascade,
  rank integer not null check (rank > 0),
  participant_id text not null,
  label text not null,
  points integer not null default 0,
  wins integer not null default 0,
  losses integer not null default 0,
  prize text,
  primary key (snapshot_id, rank)
);

create index if not exists idx_standings_snapshots_tournament on public.standings_snapshots (tournament_id);
create index if not exists idx_standings_snapshot_rows_snapshot
  on public.standings_snapshot_rows (snapshot_id, rank);

comment on table public.standings_snapshots is 'Snapshots are immutable; publish a new version instead';
comment on table public.standings_snapshot_rows is 'Snapshots are immutable; publish a new version instead';

alter table public.standings_snapshots enable row level security;
alter table public.standings_snapshot_rows enable row level security;

drop policy if exists "Public read standings_snapshots" on public.standings_snapshots;
create policy "Public read standings_snapshots" on public.standings_snapshots for select to anon, authenticated
  using (true);

drop policy if exists "Public read standings_snapshot_rows" on public.standings_snapshot_rows;
create policy "Public read standings_snapshot_rows" on public.standings_snapshot_rows for select to anon, authenticated
  using (true);

revoke all on public.standings_snapshots from public, anon, authenticated;
revoke all on public.standings_snapshot_rows from public, anon, authenticated;
grant select on public.standings_snapshots to anon, authenticated;
grant select on public.standings_snapshot_rows to anon, authenticated;
grant all on public.standings_snapshots to service_role;
grant all on public.standings_snapshot_rows to service_role;

-- One call inserts the header and every row. Any row failure rolls the whole
-- publication back, so a partial snapshot can never become publicly visible.
create or replace function public.publish_standings_snapshot(p_tournament_id text, p_standings jsonb)
returns text
language plpgsql security definer set search_path = pg_catalog, private, public as $$
declare
  snapshot_id text;
  tournament_title text;
  actor_name text;
  entry jsonb;
begin
  if not (select private.is_tournament_manager(p_tournament_id)) then
    raise exception 'Not allowed to publish standings for this tournament';
  end if;

  select title into tournament_title from public.tournaments where id = p_tournament_id;
  if tournament_title is null then
    raise exception 'Tournament not found';
  end if;
  if exists (select 1 from public.standings_snapshots where tournament_id = p_tournament_id) then
    raise exception 'Standings already published for this tournament';
  end if;

  -- Trusted auth/player context only; callers cannot choose the actor label.
  select coalesce(pl.handle, p.display_name, u.email, 'Operations Admin')
    into actor_name
    from auth.users u
    left join public.profiles p on p.user_id = u.id
    left join public.players pl on pl.id = p.player_id
   where u.id = (select auth.uid());

  snapshot_id := 'snap_' || replace(gen_random_uuid()::text, '-', '');

  insert into public.standings_snapshots (id, tournament_id, title, published_at, published_by)
  values (
    snapshot_id,
    p_tournament_id,
    tournament_title,
    now(),
    coalesce(actor_name, 'Operations Admin')
  );

  for entry in select value from jsonb_array_elements(coalesce(p_standings, '[]'::jsonb))
  loop
    insert into public.standings_snapshot_rows
      (snapshot_id, rank, participant_id, label, points, wins, losses, prize)
    values (
      snapshot_id,
      (entry ->> 'rank')::integer,
      entry ->> 'participantId',
      entry ->> 'label',
      coalesce((entry ->> 'points')::integer, 0),
      coalesce((entry ->> 'wins')::integer, 0),
      coalesce((entry ->> 'losses')::integer, 0),
      nullif(entry ->> 'prize', '')
    );
  end loop;

  return snapshot_id;
end;
$$;

revoke all on function public.publish_standings_snapshot(text, jsonb) from public, anon;
grant execute on function public.publish_standings_snapshot(text, jsonb) to authenticated;

drop trigger if exists trg_audit_standings_publication on public.standings_snapshots;
create trigger trg_audit_standings_publication
  after insert on public.standings_snapshots
  for each row execute function private.write_audit();
