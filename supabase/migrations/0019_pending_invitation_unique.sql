-- Task 2.2 - at most one pending invitation per (team, invitee).
--
-- Operator cleanup of duplicate pending rows is required before applying this
-- migration: keep one pending invitation per (team_id, invitee_id) pair. The
-- index never deletes data on its own, and uniqueness is not weakened to
-- accommodate dirty data.

create unique index if not exists idx_team_invitations_pending_team_invitee
  on public.team_invitations (team_id, invitee_id) where status = 'pending';
