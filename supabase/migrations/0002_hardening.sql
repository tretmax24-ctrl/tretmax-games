-- Pin search_path on all functions and cover foreign keys.
-- Applied to Tretmax Dev after 0001; 0001 now includes these changes directly
-- for fresh installs. Kept as a separate migration for existing databases.

alter function public.current_player_id() set search_path = pg_catalog, public;
alter function public.is_admin() set search_path = pg_catalog, public;
alter function public.is_owner() set search_path = pg_catalog, public;
alter function private.enforce_registration() set search_path = pg_catalog, public;
alter function private.enforce_check_in() set search_path = pg_catalog, public;
alter function private.ensure_team_captain() set search_path = pg_catalog, public;
alter function private.enforce_submission_review() set search_path = pg_catalog, public;
alter function private.enforce_dispute_update() set search_path = pg_catalog, public;

-- 0001 now creates these indexes directly for fresh installs. IF NOT EXISTS
-- keeps this migration replayable against a database that already has them.
create index if not exists idx_disputes_tournament on public.disputes (tournament_id);
create index if not exists idx_player_achievements_achievement on public.player_achievements (achievement_id);
create index if not exists idx_player_game_ids_game on public.player_game_ids (game_id);
create index if not exists idx_submissions_tournament on public.result_submissions (tournament_id);
create index if not exists idx_team_members_player on public.team_members (player_id);
create index if not exists idx_teams_captain on public.teams (captain_id);
create index if not exists idx_teams_game on public.teams (game_id);
