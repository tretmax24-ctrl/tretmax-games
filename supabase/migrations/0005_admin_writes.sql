-- Restore admin organiser writes that 0001 omitted.
-- 0001 now includes these grants/policies for fresh installs; this migration
-- brings databases that already applied 0001 up to the same state. All
-- statements are idempotent so the chain can be replayed safely.

grant insert, update on public.tournaments to authenticated;

drop policy if exists "Players check themselves in" on public.tournament_check_ins;
create policy "Players check themselves in" on public.tournament_check_ins for insert to authenticated
  with check (player_id = (select current_player_id()) or (select is_admin()));

drop policy if exists "Admins create tournaments" on public.tournaments;
create policy "Admins create tournaments" on public.tournaments for insert to authenticated
  with check ((select is_admin()));

drop policy if exists "Admins update tournaments" on public.tournaments;
create policy "Admins update tournaments" on public.tournaments for update to authenticated
  using ((select is_admin()))
  with check ((select is_admin()));
