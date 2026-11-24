import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockRepository } from '@/data/mockRepository'
import { createSupabaseRepository, type RepositoryClient } from '@/data/supabaseRepository'
import { ApprovalsScreen } from '@/pages/admin/ApprovalsScreen'
import { useAuth } from '@/store/useAuth'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const migrationsDir = path.join(repoRoot, 'supabase/migrations')
const migrationFiles = readdirSync(migrationsDir).filter((file) => file.endsWith('.sql')).sort()
const readMigration = (file: string) => readFileSync(path.join(migrationsDir, file), 'utf8')
const schema = readMigration('0001_schema.sql')

const auditFunction = schema.slice(
  schema.indexOf('create function private.write_audit'),
  schema.indexOf('create trigger trg_audit_submissions'),
)

describe('Supabase migration chain', () => {
  it('does not create the same index twice without IF NOT EXISTS', () => {
    const unguardedIndexes = new Map<string, string>()
    for (const file of migrationFiles) {
      const sql = readMigration(file)
      for (const match of sql.matchAll(/create\s+index\s+(?!if\s+not\s+exists\s+)([a-z0-9_]+)/gi)) {
        const name = match[1].toLowerCase()
        expect(unguardedIndexes.get(name), `${name} is created in ${file} and ${unguardedIndexes.get(name)}`).toBeUndefined()
        unguardedIndexes.set(name, file)
      }
    }
  })

  it('grants admins tournament writes in a fresh install', () => {
    expect(schema).toContain('grant insert, update on public.tournaments to authenticated;')
    expect(schema).toContain('create policy "Admins create tournaments" on public.tournaments for insert to authenticated')
    expect(schema).toContain('create policy "Admins update tournaments" on public.tournaments for update to authenticated')
    expect(schema).toContain('with check ((select is_admin()));')
  })

  it('lets admins check in another registrant in a fresh install', () => {
    expect(schema).toContain(
      'with check (player_id = (select current_player_id()) or (select is_admin()));',
    )
  })

  it('resolves the audit actor from players.handle, not profiles', () => {
    expect(auditFunction).toContain('left join public.players pl on pl.id = p.player_id')
    expect(auditFunction).toContain('coalesce(pl.handle, p.display_name, u.email, \'System\')')
    expect(auditFunction).not.toContain('p.handle')
  })

  it('ships forward fixes for databases that already applied the earlier migrations', () => {
    expect(migrationFiles).toContain('0005_admin_writes.sql')
    expect(migrationFiles).toContain('0006_audit_actor.sql')
    expect(readMigration('0005_admin_writes.sql')).toContain('drop policy if exists "Admins update tournaments"')
    expect(readMigration('0006_audit_actor.sql')).toContain('create or replace function private.write_audit()')
  })

  it('adds scoped RBAC, match tables and audited writes in 0007', () => {
    expect(migrationFiles).toContain('0007_rbac_matchups.sql')
    const sql = readMigration('0007_rbac_matchups.sql')

    expect(sql).toContain('create table if not exists public.matches')
    expect(sql).toContain('create table if not exists public.staff_assignments')
    expect(sql).toContain("sa.role = 'tournament_manager'")
    expect(sql).toContain("sa.role = 'match_referee'")
    expect(sql).toContain("ur.role in ('admin', 'owner')")
    expect(sql).toContain('alter table public.matches enable row level security')
    expect(sql).toContain('using ((select private.can_manage_staff()))')
    expect(sql).toContain('create trigger trg_audit_matches')
    expect(sql).toContain('create trigger trg_audit_staff_assignments')
    expect(sql).toContain('create trigger trg_audit_staff_removals')
    expect(sql).toContain("if tg_op = 'DELETE' then payload := to_jsonb(old)")
    expect(sql).toContain('create policy "Referees insert bracket matches"')
    expect(sql).toContain('create policy "Referees update bracket matches"')
    expect(sql).toContain('private.is_match_referee(tournament_id)')
    expect(sql).toContain('create or replace function private.validate_match_transition()')
    expect(sql).toContain('create trigger trg_validate_match_transition')
    expect(sql).toContain('revoke select on public.matches from anon, authenticated;')
    expect(sql).toContain('grant select (id, tournament_id')
    for (const status of [
      'scheduled', 'check-in', 'in-progress', 'result-submitted',
      'under-review', 'completed', 'cancelled', 'disputed', 'forfeited',
    ]) {
      expect(sql).toContain(`'${status}'`)
    }
  })

  it('adds invitation RLS, grants, audit and notification side effects in 0008', () => {
    expect(migrationFiles).toContain('0008_team_invitations.sql')
    const sql = readMigration('0008_team_invitations.sql')

    expect(sql).toContain('create table if not exists public.team_invitations')
    expect(sql).toContain('team_id      text not null references public.teams(id)')
    expect(sql).toContain('invitee_id   text not null references public.players(id)')
    expect(sql).toContain("status       text not null default 'pending' check (status in (")
    for (const status of ['pending', 'accepted', 'declined', 'expired', 'revoked']) {
      expect(sql).toContain(`'${status}'`)
    }
    expect(sql).toContain('alter table public.team_invitations enable row level security')
    expect(sql).toContain('create policy "Captains read team invitations"')
    expect(sql).toContain('create policy "Invitees read own invitations"')
    expect(sql).toContain('create policy "Captains insert team invitations"')
    expect(sql).toContain('create policy "Captains revoke team invitations"')
    expect(sql).toContain('create policy "Invitees respond to invitations"')
    expect(sql).not.toContain('for delete')
    expect(sql).toContain('revoke delete on public.team_invitations from anon, authenticated')
    expect(sql).toContain('grant select, insert, update on public.team_invitations to authenticated')
    expect(sql).toContain('grant all on public.team_invitations to service_role')

    expect(sql).toContain('create or replace function private.write_invitation_audit()')
    expect(sql).toContain('create trigger trg_audit_team_invitations')
    expect(sql).toContain('after insert or update of status')
    expect(sql).toContain('create trigger trg_notify_invitation_invitee')
    expect(sql).toContain('create trigger trg_notify_invitation_captain')
    expect(sql).toContain('create trigger trg_add_accepted_member')
    expect(sql).toContain('create trigger trg_prevent_captain_removal')
    expect(sql).toContain('create policy "Captains transfer captaincy"')
  })

  it('grants only captain_id updates on teams in 0008', () => {
    const sql = readMigration('0008_team_invitations.sql')

    expect(sql).toContain('revoke update on public.teams from authenticated;')
    expect(sql).toContain('grant update (captain_id) on public.teams to authenticated;')
    expect(sql).not.toContain('grant update on public.teams to authenticated')
  })

  it('never grants broad team updates to authenticated in the migration chain', () => {
    for (const file of migrationFiles) {
      expect(readMigration(file), file).not.toMatch(/grant\s+update\s+on\s+public\.teams\s+to\s+authenticated/i)
    }
  })

  it('rejects captaincy-transfer updates that touch other team columns in 0008', () => {
    const sql = readMigration('0008_team_invitations.sql')
    const captainTransfer = sql.slice(
      sql.indexOf('create or replace function private.validate_captain_transfer'),
      sql.indexOf('drop trigger if exists trg_validate_captain_transfer'),
    )

    expect(captainTransfer).toContain("to_jsonb(new) - 'captain_id' <> to_jsonb(old) - 'captain_id'")
    expect(captainTransfer).toContain("raise exception 'Only captain_id can be changed on a team'")
    expect(captainTransfer).toContain('Only the current captain can transfer captaincy')
    expect(captainTransfer).toContain('The new captain must be a member of the team')
  })

  it('delivers other-player notifications through trusted paths in 0009', () => {
    expect(migrationFiles).toContain('0009_notification_delivery.sql')
    const sql = readMigration('0009_notification_delivery.sql')

    expect(sql).toContain('alter table public.notifications add column if not exists player_id')
    expect(sql).toContain("'invitation'")
    expect(sql).toContain("'dispute'")
    expect(sql).toContain('create policy "Users create own notifications"')
    expect(sql).toContain('player_id = (select current_player_id())')
    expect(sql).toContain(
      'create index if not exists idx_notifications_player_created on public.notifications (player_id, created_at desc)',
    )
    expect(sql).toContain('create or replace function private.notify_player')
    expect(sql).toContain('create or replace function private.notify_organisers')
    expect(sql).toContain('create trigger trg_notify_registration_organiser')
    expect(sql).toContain('create trigger trg_notify_check_in_recipient')
    expect(sql).toContain('create trigger trg_notify_result_review')
    expect(sql).toContain('create trigger trg_notify_dispute_recipient')
    expect(sql).toContain('create trigger trg_notify_match_review_recipient')
    expect(sql).toContain('create trigger trg_audit_notifications')
    expect(sql).not.toMatch(/grant\s+insert[^\n]*to\s+anon/i)
  })

  it('notifies the previously assigned referee and skips the actor in 0009', () => {
    const sql = readMigration('0009_notification_delivery.sql')
    const bodyBetween = (start: string, end: string) => {
      const from = sql.indexOf(start)
      const to = sql.indexOf(end, from)
      expect(from, start).toBeGreaterThanOrEqual(0)
      expect(to, end).toBeGreaterThan(from)
      return sql.slice(from, to)
    }
    const notifyPlayer = bodyBetween(
      'create or replace function private.notify_player(',
      'create or replace function private.notify_organisers(',
    )
    const matchReview = bodyBetween(
      'create or replace function private.notify_match_review_recipient()',
      'drop trigger if exists trg_notify_match_review_recipient',
    )

    // The repository overwrites referee_id with the reviewer before the status
    // update, so the trigger must read the referee assigned beforehand.
    expect(matchReview).toContain('old.referee_id')
    expect(matchReview).not.toContain('new.referee_id')
    expect(matchReview).toContain('old.referee_id <> new.submitted_by')

    // Mirror the client's notify() actor guard in the trusted DB delivery path.
    expect(notifyPlayer).toContain('p_player_id = (select current_player_id())')
    expect(notifyPlayer).toMatch(
      /if\s+p_player_id is null or p_player_id = \(select current_player_id\(\)\) then\s+return;/,
    )

    // Legitimate submitter and referee delivery remains in place.
    expect(matchReview).toContain("'Result reviewed'")
    expect(matchReview).toContain("'Result review recorded'")
    expect(sql).toContain('drop trigger if exists trg_notify_match_review_recipient')
  })

  it('publishes room details and trusted receipts in 0010', () => {
    expect(migrationFiles).toContain('0010_rooms_checkin_receipts.sql')
    const sql = readMigration('0010_rooms_checkin_receipts.sql')

    expect(sql).toContain('create table if not exists public.room_assignments')
    expect(sql).toContain('create table if not exists public.check_in_receipts')
    expect(sql).toMatch(/scope\s+text\s+not\s+null\s+check\s*\(scope in \('tournament', 'match'\)\)/)
    expect(sql).toContain('check (opens_at < closes_at)')
    expect(sql).toContain('unique (tournament_id, player_id)')
    expect(sql).toContain('alter table public.room_assignments enable row level security')
    expect(sql).toContain('alter table public.check_in_receipts enable row level security')
    expect(sql).toContain('create or replace function private.can_view_room_details')
    expect(sql).toContain('language sql security definer set search_path = pg_catalog, private, public')
    expect(sql).toContain('revoke all on function private.can_view_room_details(text, text) from public;')
    expect(sql).toContain('create policy "Managers insert room assignments"')
    expect(sql).toContain('create policy "Managers update room assignments"')
    expect(sql).toContain('create policy "Managers delete room assignments"')
    expect(sql).toContain('create policy "Eligible players read room assignments"')
    expect(sql).toContain('using ((select private.can_view_room_details(tournament_id, match_id)))')
    expect(sql).toContain('create policy "Owners and admins read receipts"')
    expect(sql).toContain('grant select on public.room_assignments to authenticated;')
    expect(sql).toContain('grant insert, update, delete on public.room_assignments to authenticated;')
    expect(sql).toContain('grant select on public.check_in_receipts to authenticated;')
    expect(sql).toContain('revoke insert, update, delete on public.check_in_receipts from authenticated;')
    expect(sql).toContain('grant all on public.room_assignments to service_role;')
    expect(sql).toContain('grant all on public.check_in_receipts to service_role;')
    expect(sql).not.toMatch(/grant\s+[^\n]*on\s+public\.room_assignments\s+to\s+anon/i)
    expect(sql).not.toMatch(/grant\s+[^\n]*on\s+public\.check_in_receipts\s+to\s+anon/i)
    expect(sql).toContain('create trigger trg_issue_check_in_receipt')
    expect(sql).toContain('revoke all on function private.issue_check_in_receipt() from public;')
    expect(sql).toContain('after insert on public.tournament_check_ins')
    expect(sql).toContain('TMX-\' ||')
    expect(sql).toContain('on conflict (tournament_id, player_id) do nothing')
    expect(sql).toContain('create trigger trg_audit_room_assignments')
    expect(sql).toContain('create trigger trg_audit_check_in_receipts')
    expect(sql).not.toMatch(/grant\s+insert[^\n]*public\.check_in_receipts[^\n]*to\s+authenticated/i)
  })

  it('stores local reminder preferences and due rows in 0011', () => {
    expect(migrationFiles).toContain('0011_reminder_preferences.sql')
    const sql = readMigration('0011_reminder_preferences.sql')

    expect(sql).toContain('create table if not exists public.reminder_preferences')
    expect(sql).toContain('create table if not exists public.scheduled_reminders')
    expect(sql).toContain("check (type in ('checkin-opens', 'checkin-closes', 'match-start', 'registration-deadline'))")
    expect(sql).toContain("check (status in ('pending', 'sent', 'cancelled'))")
    expect(sql).toContain('unique (player_id, type)')
    expect(sql).toContain('unique (type, tournament_id, match_id, player_id, due_at)')
    expect(sql).toContain('on public.scheduled_reminders (type, tournament_id, coalesce(match_id, \'\'), player_id, due_at)')
    expect(sql).not.toContain('on conflict (type, tournament_id, match_id, player_id, due_at) do nothing')
    expect(sql).toContain('on conflict (type, tournament_id, coalesce(match_id, \'\'), player_id, due_at) do nothing')
    expect(sql).toContain('create index if not exists idx_reminder_preferences_player on public.reminder_preferences (player_id)')
    expect(sql).toContain('create index if not exists idx_scheduled_reminders_player_due on public.scheduled_reminders (player_id, due_at)')
    expect(sql).toContain('create index if not exists idx_scheduled_reminders_status_due on public.scheduled_reminders (status, due_at)')
    expect(sql).toContain('alter table public.reminder_preferences enable row level security')
    expect(sql).toContain('alter table public.scheduled_reminders enable row level security')
    expect(sql).toContain('create policy "Players read own reminders"')
    expect(sql).toContain('create policy "Admins read all reminders"')
    expect(sql).toContain('grant select, insert, update on public.reminder_preferences to authenticated;')
    expect(sql).toContain('grant select on public.scheduled_reminders to authenticated;')
    expect(sql).toContain('grant all on public.reminder_preferences to service_role;')
    expect(sql).toContain('grant all on public.scheduled_reminders to service_role;')
    expect(sql).not.toMatch(/grant\s+(insert|update|delete)[^\n]*scheduled_reminders[^\n]*to\s+authenticated/i)
    expect(sql).not.toMatch(/grant\s+[^\n]*reminder_preferences[^\n]*to\s+anon/i)
    expect(sql).not.toMatch(/grant\s+[^\n]*scheduled_reminders[^\n]*to\s+anon/i)
    expect(sql).toContain('create or replace function private.schedule_reminders')
    expect(sql).toContain('create or replace function private.mark_reminder_sent')
    expect(sql).toContain('revoke all on function private.schedule_reminders(text) from anon, authenticated;')
    expect(sql).toContain('revoke all on function private.mark_reminder_sent(text) from anon, authenticated;')
    expect(sql).toContain('revoke all on function private.schedule_reminders(text) from public;')
    expect(sql).toContain('revoke all on function private.mark_reminder_sent(text) from public;')
    expect(sql).toContain('revoke all on function public.schedule_tournament_reminders(text) from public;')
    expect(sql).toContain('revoke all on function public.mark_scheduled_reminder_sent(text) from public;')
    expect(sql).toContain('create or replace function public.schedule_tournament_reminders(p_tournament_id text)')
    expect(sql).toContain('create or replace function public.mark_scheduled_reminder_sent(p_id text)')
    expect(sql).toContain('grant execute on function public.schedule_tournament_reminders(text) to authenticated;')
    expect(sql).toContain('grant execute on function public.mark_scheduled_reminder_sent(text) to authenticated;')
    expect(sql).toContain('create trigger trg_audit_reminder_preferences')
    expect(sql).toContain('create trigger trg_audit_scheduled_reminders')
    expect(sql).toContain('after insert or update on public.reminder_preferences')
    expect(sql).toContain('after update of status on public.scheduled_reminders')
    expect(sql).toMatch(/server-side scheduling \(pg_cron\/Edge Function\) is deferred in this release/i)
    expect(sql).toMatch(/local tab timer/i)
  })

  it('versions tournaments and stores authoritative registration records in 0012', () => {
    expect(migrationFiles).toContain('0012_tournament_editing_entries.sql')
    const sql = readMigration('0012_tournament_editing_entries.sql')

    expect(sql).toContain('information_schema.columns')
    for (const column of ['version', 'updated_at', 'rules', 'eligibility', 'capacity_reduction_reason']) {
      expect(sql, column).toMatch(new RegExp(`column_name\\s*=\\s*'${column}'`))
    }
    expect(sql).toContain('add column version integer not null default 1')
    expect(sql).toContain('add column updated_at timestamptz not null default now()')
    expect(sql).toContain('add column rules text[]')
    expect(sql).toContain('add column eligibility text[]')
    expect(sql).toContain('add column capacity_reduction_reason text')

    expect(sql).toContain('create table if not exists public.tournament_registration_records')
    expect(sql).toContain('id text primary key')
    expect(sql).toContain('tournament_id text not null references public.tournaments(id)')
    expect(sql).toContain('player_id text not null references public.players(id)')
    expect(sql).toContain("status text not null check (status in ('registered', 'waitlisted', 'withdrawn', 'removed'))")
    for (const column of ['reason text', 'created_at timestamptz', 'updated_at timestamptz', 'promoted_at timestamptz']) {
      expect(sql, column).toContain(column)
    }
    expect(sql).toContain('create unique index if not exists idx_tournament_registration_records_active')
    expect(sql).toContain('on public.tournament_registration_records (tournament_id, player_id)')
    expect(sql).toContain("where status in ('registered', 'waitlisted')")

    // The legacy composite key and check-in FK are deliberately left intact.
    expect(sql).not.toContain('alter table public.tournament_registrations')
    expect(sql).not.toContain('alter table public.tournament_check_ins')
    expect(sql).not.toContain('drop table')

    expect(sql).toContain('alter table public.tournament_registration_records enable row level security')
    expect(sql).toContain('drop policy if exists "Admins update tournaments" on public.tournaments;')
    expect(sql).toContain('create policy "Managers update tournaments" on public.tournaments for update to authenticated')
    expect(sql).toContain('private.is_tournament_manager(id)')
    expect(sql).toContain('create policy "Managers read registration records"')
    expect(sql).toContain('create policy "Players read own registration records"')
    expect(sql).toContain('player_id = (select current_player_id())')
    expect(sql).toContain('create trigger trg_tournament_optimistic_lock')
    expect(sql).toContain('before update on public.tournaments')
    expect(sql).toContain("raise exception 'Tournament changed while you were editing'")
    expect(sql).toContain('new.max_participants < old.max_participants')
    expect(sql).toContain("raise exception 'A capacity reduction reason is required.'")
    expect(sql).toContain('new.version := old.version + 1')
    expect(sql).toContain("capacity reduction reason: '")
    expect(sql).toContain('create trigger trg_audit_tournament_edits')
    expect(sql).toContain('create trigger trg_audit_registration_changes')
    expect(sql).toContain('execute function private.write_audit()')
    expect(sql).toContain('set search_path = pg_catalog, private, public')

    expect(sql).toContain('create or replace function public.promote_registration(p_tournament_id text, p_player_id text)')
    expect(sql).toContain('language plpgsql security definer set search_path = pg_catalog, private, public')
    expect(sql).toContain('select private.is_tournament_manager(p_tournament_id)')
    expect(sql).toContain("raise exception 'That player is not waitlisted for this tournament'")
    expect(sql).toContain("status = 'waitlisted' for update")
    expect(sql).toContain("status = 'registered', promoted_at = now(), updated_at = now(), reason = null")
    expect(sql).toContain('perform private.notify_player(')
    expect(sql).toContain('revoke all on function public.promote_registration(text, text) from public, anon;')
    expect(sql).toContain('grant execute on function public.promote_registration(text, text) to authenticated;')

    expect(sql).toContain('grant select, insert, update on public.tournaments to authenticated;')
    expect(sql).toContain('grant select, insert, update, delete on public.tournament_registration_records to authenticated;')
    expect(sql).toContain('grant all on public.tournament_registration_records to service_role;')
    expect(sql).not.toMatch(/grant\s+[^\n]*tournament_registration_records[^\n]*to\s+anon/i)
    expect(sql).toContain('revoke delete on public.tournaments from authenticated;')
  })

  it('publishes immutable standings snapshots through one atomic RPC in 0013', () => {
    expect(migrationFiles).toContain('0013_standings_snapshots.sql')
    const sql = readMigration('0013_standings_snapshots.sql')

    expect(sql).toContain('create table if not exists public.standings_snapshots')
    expect(sql).toContain('id text primary key')
    expect(sql).toContain('tournament_id text not null unique references public.tournaments(id)')
    expect(sql).toContain('published_by text not null')
    expect(sql).toContain('create table if not exists public.standings_snapshot_rows')
    expect(sql).toContain('snapshot_id text not null references public.standings_snapshots(id) on delete cascade')
    expect(sql).toContain('primary key (snapshot_id, rank)')
    expect(sql).toContain('create index if not exists idx_standings_snapshots_tournament on public.standings_snapshots (tournament_id)')
    expect(sql).toContain("comment on table public.standings_snapshots is 'Snapshots are immutable; publish a new version instead'")

    for (const table of ['standings_snapshots', 'standings_snapshot_rows']) {
      expect(sql, table).toContain(`alter table public.${table} enable row level security`)
      expect(sql, table).toContain(`create policy "Public read ${table}"`)
      expect(sql, table).toContain(`grant select on public.${table} to anon, authenticated;`)
      expect(sql, table).toContain(`grant all on public.${table} to service_role;`)
      expect(sql, table).not.toMatch(new RegExp(`grant\\s+(insert|update|delete)[^\\n]*${table}[^\\n]*to\\s+(anon|authenticated)`, 'i'))
      expect(sql, table).not.toMatch(new RegExp(`create policy[^\\n]*${table}[^\\n]*for\\s+(insert|update|delete)`, 'i'))
    }

    expect(sql).toContain('create or replace function public.publish_standings_snapshot(p_tournament_id text, p_standings jsonb)')
    expect(sql).toContain('returns text')
    expect(sql).toContain('language plpgsql security definer set search_path = pg_catalog, private, public')
    expect(sql).toContain('select private.is_tournament_manager(p_tournament_id)')
    expect(sql).toContain("raise exception 'Not allowed to publish standings for this tournament'")
    expect(sql).toContain("raise exception 'Standings already published for this tournament'")
    expect(sql).toContain('from auth.users u')
    expect(sql).toContain('jsonb_array_elements')
    expect(sql).toContain('insert into public.standings_snapshots')
    expect(sql).toContain('insert into public.standings_snapshot_rows')
    expect(sql).toContain('revoke all on function public.publish_standings_snapshot(text, jsonb) from public, anon;')
    expect(sql).toContain('grant execute on function public.publish_standings_snapshot(text, jsonb) to authenticated;')

    expect(sql).toContain('create trigger trg_audit_standings_publication')
    expect(sql).toContain('after insert on public.standings_snapshots')
    expect(sql).toContain('execute function private.write_audit()')
  })

  it('gates tournament deletion behind approvals and cleans dependants in 0014', () => {
    expect(migrationFiles).toContain('0014_governance_approvals.sql')
    const sql = readMigration('0014_governance_approvals.sql')
    const approvals = sql.slice(
      sql.indexOf('create table if not exists public.approval_requests'),
      sql.indexOf('alter table public.approval_requests enable row level security'),
    )

    expect(approvals).toContain('id            text primary key')
    expect(approvals).toMatch(/action\s+text not null check \(action in \('tournament-deletion', 'role-grant', 'payout-config'\)\)/)
    expect(approvals).toMatch(/status\s+text not null default 'pending' check \(status in \('pending', 'approved', 'rejected'\)\)/)
    expect(sql).toContain("alter table public.approval_requests alter column status set default 'pending';")
    expect(approvals).toContain('requested_by  text not null')
    expect(approvals).toContain('decided_by    text')
    expect(sql).toContain('create unique index if not exists idx_approval_requests_pending_action_target')
    expect(sql).toContain("on public.approval_requests (action, target_ref) where status = 'pending'")
    expect(sql).toContain('create index if not exists idx_approval_requests_status_created')
    expect(sql).toContain('alter table public.approval_requests enable row level security')
    expect(sql).toContain('create policy "Owners read approval requests"')
    const readPolicy = sql.slice(
      sql.indexOf('create policy "Owners read approval requests"'),
      sql.indexOf('drop policy if exists "Authenticated users request approvals"'),
    )
    expect(readPolicy).toContain('requested_by = (select public.current_player_id())::text')
    expect(readPolicy).toContain('or requested_by = (select auth.uid())::text')
    expect(sql).toContain('create policy "Authenticated users request approvals"')
    expect(sql).toContain('create policy "Owners decide approval requests"')

    const insertPolicy = sql.slice(
      sql.indexOf('create policy "Authenticated users request approvals"'),
      sql.indexOf('drop policy if exists "Owners decide approval requests"'),
    )
    expect(insertPolicy).toContain("status = 'pending'")
    expect(insertPolicy).toContain('decided_by is null')
    expect(insertPolicy).toContain('decided_at is null')
    expect(insertPolicy).toContain('decision_note is null')

    const decisionPolicy = sql.slice(
      sql.indexOf('create policy "Owners decide approval requests"'),
      sql.indexOf('-- Column-level grants'),
    )
    expect(decisionPolicy).toContain("and status = 'pending'")
    expect(decisionPolicy).toContain("and status in ('approved', 'rejected')")
    expect(decisionPolicy).toContain('decided_by = (select public.current_player_id())::text')
    expect(decisionPolicy).toContain('or decided_by = (select auth.uid())::text')
    expect(decisionPolicy).toContain('decided_at is not null')

    expect(sql).toContain('grant select on public.approval_requests to authenticated;')
    expect(sql).toMatch(/revoke insert on public\.approval_requests from authenticated;\s*grant insert \(id, action, target_ref, detail, requested_by\) on public\.approval_requests to authenticated;/)
    expect(sql).not.toContain('grant select, insert on public.approval_requests to authenticated;')
    expect(sql).toContain('grant update (status, decided_by, decided_at, decision_note) on public.approval_requests to authenticated;')
    expect(sql).not.toMatch(/grant\s+[^\n]*approval_requests[^\n]*to\s+anon/i)
    expect(sql).not.toMatch(/grant\s+update\s+on\s+public\.approval_requests/i)
    expect(sql).toContain('create trigger trg_audit_approval_requests')
    expect(sql).toContain('after insert or update of status on public.approval_requests')

    const insertGuard = sql.slice(
      sql.indexOf('create or replace function private.keep_approval_inserts_pending()'),
      sql.indexOf('revoke all on function private.keep_approval_inserts_pending()'),
    )
    expect(insertGuard).toContain('language plpgsql security definer set search_path = pg_catalog, private, public')
    expect(insertGuard).toContain("new.status := 'pending';")
    expect(insertGuard).toContain('new.decided_by := null;')
    expect(insertGuard).toContain('new.decided_at := null;')
    expect(insertGuard).toContain('new.decision_note := null;')
    expect(insertGuard).toContain('return new;')
    expect(sql).toContain('create trigger trg_keep_approval_inserts_pending')
    expect(sql).toContain('before insert on public.approval_requests')
    expect(sql).toContain('for each row execute function private.keep_approval_inserts_pending()')

    expect(sql).toContain('create policy "Owners delete tournaments" on public.tournaments for delete to authenticated')
    expect(sql).toContain('using ((select private.can_manage_staff()))')
    expect(sql).toContain('grant delete on public.tournaments to authenticated;')
    expect(sql).toContain('revoke delete on public.tournaments from anon;')
    expect(sql).toContain('create trigger trg_require_deletion_approval')
    expect(sql).toContain('before delete on public.tournaments')
    expect(sql).toContain("raise exception 'An approved tournament-deletion request is required'")
    expect(sql).toContain('create trigger trg_cleanup_tournament_dependencies')
    for (const table of [
      'result_submissions', 'disputes', 'room_assignments', 'check_in_receipts',
      'scheduled_reminders', 'tournament_registration_records', 'standings_snapshots',
    ]) {
      expect(sql, table).toContain(`delete from public.${table} where tournament_id = old.id;`)
    }
    expect(sql).not.toContain('delete from public.audit_entries')
    expect(sql).not.toContain('delete from public.approval_requests')
    expect(sql).not.toContain('delete from public.tournament_registrations')
    expect(sql).not.toContain('delete from public.bracket_matches')
    expect(sql).not.toContain('delete from public.standings ')

    const deleteAudit = sql.slice(
      sql.indexOf('create or replace function private.write_delete_audit()'),
      sql.indexOf('drop trigger if exists trg_audit_tournament_deletion'),
    )
    expect(deleteAudit).toContain('language plpgsql security definer set search_path = pg_catalog, private, public')
    expect(deleteAudit).toContain('old.id')
    expect(deleteAudit).toContain('coalesce(old.title, old.id)')
    expect(deleteAudit).toContain("when 'tournaments' then 'Tournament deleted'")
    expect(deleteAudit).toContain('return old;')
    expect(sql).toContain('create trigger trg_audit_tournament_deletion')
    expect(sql).toContain('after delete on public.tournaments')
    for (const fn of [
      'keep_approval_inserts_pending()', 'write_approval_audit()',
      'require_deletion_approval()', 'cleanup_tournament_dependencies()', 'write_delete_audit()',
    ]) {
      expect(sql, fn).toContain(`revoke all on function private.${fn} from public, anon, authenticated;`)
    }
  })

  it('expires scoped roles and guards referee assignments in 0015', () => {
    expect(migrationFiles).toContain('0015_role_expiry_referee_guard.sql')
    const sql = readMigration('0015_role_expiry_referee_guard.sql')

    expect(sql).toContain("where table_schema = 'public' and table_name = 'staff_assignments' and column_name = 'expires_at'")
    expect(sql).toContain('alter table public.staff_assignments add column expires_at timestamptz;')
    expect(sql).toContain('create index if not exists idx_staff_assignments_expires_at')

    const scopedHelpers = sql.slice(
      sql.indexOf('create or replace function private.is_tournament_manager'),
      sql.indexOf('-- 0007 match and bracket policies.'),
    )
    expect(scopedHelpers.match(/\(sa\.expires_at is null or sa\.expires_at > now\(\)\)/g)).toHaveLength(2)
    expect(scopedHelpers).toContain("sa.role = 'tournament_manager'")
    expect(scopedHelpers).toContain("sa.role = 'match_referee'")
    expect(scopedHelpers).not.toContain('create or replace function private.can_manage_staff')
    expect(scopedHelpers).toContain('(select private.can_manage_staff())')
    expect(sql).not.toMatch(/create or replace function private\.can_manage_staff/)

    for (const policy of [
      'Managers create matches', 'Staff update matches', 'Managers delete matches',
      'Managers insert bracket matches', 'Managers update bracket matches',
      'Managers delete bracket matches', 'Referees insert bracket matches',
      'Referees update bracket matches', 'Staff read assignments',
      'Owners insert staff assignments', 'Owners update staff assignments',
      'Owners delete staff assignments', 'Managers update tournaments',
      'Managers read registration records', 'Managers insert registration records',
      'Managers update registration records', 'Managers delete registration records',
      'Managers insert room assignments', 'Managers update room assignments',
      'Managers delete room assignments', 'Owners delete tournaments',
    ]) {
      expect(sql, policy).toContain(`drop policy if exists "${policy}"`)
      expect(sql, policy).toContain(`create policy "${policy}"`)
    }

    expect(sql).toContain('create or replace function private.write_staff_expiry_audit(p_row public.staff_assignments)')
    expect(sql).toContain("'Staff role expired'")
    expect(sql).toContain('create or replace function private.revoke_expired_staff(p_now timestamptz default now())')
    expect(sql).toContain('expires_at <= p_now')
    expect(sql).toContain('create or replace function public.revoke_expired_staff_assignments(p_now timestamptz default now())')
    const revokeRpc = sql.slice(
      sql.indexOf('create or replace function public.revoke_expired_staff_assignments'),
      sql.indexOf('-- Server-side conflict guard.'),
    )
    expect(revokeRpc).toContain('language plpgsql security definer set search_path = pg_catalog, private, public')
    expect(revokeRpc).toContain('(select private.can_manage_staff()) or (select private.is_tournament_manager())')
    expect(revokeRpc).toContain('return query select * from private.revoke_expired_staff(p_now);')
    expect(revokeRpc).toContain('revoke all on function public.revoke_expired_staff_assignments(timestamptz) from public, anon;')
    expect(revokeRpc).toContain('grant execute on function public.revoke_expired_staff_assignments(timestamptz) to authenticated;')
    expect(sql).toContain('revoke all on function private.revoke_expired_staff(timestamptz) from public, anon, authenticated;')

    const refereeGuard = sql.slice(sql.indexOf('create or replace function private.validate_referee_assignment()'))
    expect(refereeGuard).toContain('language plpgsql security definer set search_path = pg_catalog, private, public')
    expect(refereeGuard).toContain("raise exception 'Referee is a participant in this match'")
    expect(refereeGuard).toContain("raise exception 'Referee is a member of a competing team'")
    expect(refereeGuard).toContain("raise exception 'Referee is a participant in this tournament'")
    expect(refereeGuard).toContain('create trigger trg_validate_referee_assignment')
    expect(refereeGuard).toContain('before insert or update of referee_id on public.matches')
    expect(refereeGuard).toContain('revoke all on function private.validate_referee_assignment() from public, anon, authenticated;')
    expect(sql).not.toMatch(/grant\s+[^\n]*to\s+anon/i)
  })
})

describe('Task 8 review regressions', () => {
  it('keeps a single live message region on the approvals screen', async () => {
    localStorage.clear()
    const auth = { playerId: 'p_owner', role: 'owner', handle: 'Owner' }
    localStorage.setItem('tretmax:auth:v1', JSON.stringify(auth))
    useAuth.setState({
      playerId: 'p_owner', email: 'owner@tretmax.local', role: 'owner', handle: 'Owner',
    })
    const request = await mockRepository.createApprovalRequest({
      action: 'role-grant', targetRef: 'p_temp', detail: 'Grant referee', requestedBy: 'p_you',
    })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    render(createElement(
      QueryClientProvider,
      { client },
      createElement(ApprovalsScreen),
    ))

    const row = await waitFor(() => {
      const cell = screen.getByText(new RegExp(request.id))
      return cell.closest('tr') as HTMLTableRowElement
    })
    fireEvent.click(within(row).getByRole('button', { name: 'Approve' }))

    await waitFor(() => expect(screen.getByTestId('approval-status')).toHaveTextContent(`${request.id} approved.`))
    expect(screen.getAllByText(`${request.id} approved.`)).toHaveLength(1)
    expect(screen.getByTestId('approval-status')).toHaveClass('text-volt')
    expect(screen.getAllByRole('status')).toHaveLength(1)
  })

  it('uses an ember tone for approval errors without adding a live region', async () => {
    localStorage.clear()
    const auth = { playerId: 'p_owner', role: 'owner', handle: 'Owner' }
    localStorage.setItem('tretmax:auth:v1', JSON.stringify(auth))
    useAuth.setState({
      playerId: 'p_owner', email: 'owner@tretmax.local', role: 'owner', handle: 'Owner',
    })
    const request = await mockRepository.createApprovalRequest({
      action: 'role-grant', targetRef: 'p_temp', detail: 'Grant referee', requestedBy: 'p_you',
    })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    render(createElement(
      QueryClientProvider,
      { client },
      createElement(ApprovalsScreen),
    ))

    const row = await waitFor(() => {
      const cell = screen.getByText(new RegExp(request.id))
      return cell.closest('tr') as HTMLTableRowElement
    })
    fireEvent.click(within(row).getByRole('button', { name: 'Reject' }))

    await waitFor(() => expect(screen.getByTestId('approval-status'))
      .toHaveTextContent('Add a decision note before rejecting'))
    expect(screen.getByTestId('approval-status')).toHaveClass('text-ember')
    expect(screen.getAllByRole('status')).toHaveLength(1)
  })

  it('inserts Supabase approval requests without privileged decision or timestamp columns', async () => {
    const inserts: Array<{ table: string; values: Record<string, unknown> }> = []
    const client = {
      from: (table: string) => ({
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
        }),
        insert: (values: Record<string, unknown>) => {
          inserts.push({ table, values })
          return {
            select: async () => ({
              data: [{ ...values, created_at: '2026-11-24T10:00:00Z' }],
              error: null,
            }),
          }
        },
      }),
      auth: { getUser: async () => ({ data: { id: 'user-1' }, error: null }) },
    } as unknown as RepositoryClient
    const repository = createSupabaseRepository(client)

    const request = await repository.createApprovalRequest({
      action: 'tournament-deletion', targetRef: 't_kraken', detail: 'Kraken', requestedBy: 'p_you',
    })

    expect(inserts).toHaveLength(1)
    expect(inserts[0].table).toBe('approval_requests')
    expect(inserts[0].values).toEqual({
      id: expect.stringMatching(/^apr_/),
      action: 'tournament-deletion',
      target_ref: 't_kraken',
      detail: 'Kraken',
      requested_by: 'user-1',
    })
    expect(request.createdAt).toBe('2026-11-24T10:00:00Z')
  })

  it('returns a pending approval when an auth-only requester cannot read back the insert', async () => {
    const inserts: Array<{ table: string; values: Record<string, unknown> }> = []
    const client = {
      from: (table: string) => ({
        insert: (values: Record<string, unknown>) => {
          inserts.push({ table, values })
          return {
            select: async () => ({ data: [], error: null }),
          }
        },
      }),
      auth: { getUser: async () => ({ data: { id: 'user-1' }, error: null }) },
    } as unknown as RepositoryClient
    const repository = createSupabaseRepository(client)

    const request = await repository.createApprovalRequest({
      action: 'tournament-deletion', targetRef: 't_kraken', detail: 'Kraken', requestedBy: 'p_you',
    })

    expect(inserts).toHaveLength(1)
    expect(request).toMatchObject({
      action: 'tournament-deletion',
      targetRef: 't_kraken',
      requestedBy: 'user-1',
      status: 'pending',
      createdAt: expect.any(String),
    })
  })

  it('rejects a non-finite expiry clock with a descriptive error', async () => {
    localStorage.clear()

    await expect(mockRepository.revokeExpiredStaffAssignments('not-a-date'))
      .rejects.toThrow('Invalid expiry clock: not-a-date')
  })
})

describe('Task 9 account migrations', () => {
  const sql16 = readMigration('0016_account_privacy_verification.sql')
  const sql17 = readMigration('0017_data_rights_onboarding.sql')

  it('adds guarded privacy columns and a case-insensitive unique handle index in 0016', () => {
    expect(migrationFiles).toContain('0016_account_privacy_verification.sql')
    expect(sql16).toContain("profile_visibility text not null default 'public'")
    expect(sql16).toContain("check (profile_visibility in ('public', 'friends', 'private'))")
    expect(sql16).toContain('hide_stats boolean not null default false')
    expect(sql16).toContain('hide_from_search boolean not null default false')
    expect(sql16).toContain("social_links jsonb not null default '[]'::jsonb")
    expect(sql16).toContain('create unique index if not exists idx_players_lower_handle')
    expect(sql16).toContain('on public.players (lower(handle))')
    expect(sql16).toMatch(/cleanup[^\n]*duplicate seed rows/i)
    expect(sql16).toContain("'verification'")
  })

  it('gates verification requests with RLS, grants and audit in 0016', () => {
    expect(sql16).toContain('create table if not exists public.verification_requests')
    expect(sql16).toContain("status text not null default 'pending'")
    expect(sql16).toContain("status in ('pending', 'approved', 'rejected')")
    expect(sql16).toContain('create unique index if not exists idx_verification_requests_one_pending')
    expect(sql16).toContain("where status = 'pending'")
    expect(sql16).toContain('create index if not exists idx_verification_requests_status_submitted')
    expect(sql16).toContain('alter table public.verification_requests enable row level security')
    expect(sql16).toContain('create policy "Players read own verification requests"')
    expect(sql16).toContain('create policy "Players submit own verification requests"')
    expect(sql16).toContain('create policy "Owners read verification requests"')
    expect(sql16).toContain('create policy "Owners review verification requests"')
    expect(sql16).toContain('private.can_manage_staff()')
    const verificationSql = sql16.slice(
      sql16.indexOf('create table if not exists public.verification_requests'),
      sql16.indexOf('create or replace function private.guard_verification_review()'),
    )
    expect(verificationSql).not.toContain('for delete')
    expect(sql16).toContain('revoke delete on public.verification_requests from anon, authenticated')
    expect(sql16).toContain('grant select, insert on public.verification_requests to authenticated')
    expect(sql16).toContain('grant all on public.verification_requests to service_role')
    expect(sql16).not.toMatch(/grant\s+[^\n]*to\s+anon/i)
    expect(sql16).toContain('create trigger trg_audit_verification_requests')
    expect(sql16).toContain('create or replace function private.guard_verification_review()')
    expect(sql16).toContain('private.mark_player_verified_on_approval()')
    expect(sql16).toContain('create trigger trg_verification_approval')
    expect(sql16).toContain('private.notify_verification_player()')
  })

  it('adds soft-delete columns, onboarding grants and audit in 0017', () => {
    expect(migrationFiles).toContain('0017_data_rights_onboarding.sql')
    expect(sql17).toContain('alter table public.players add column deleted_at timestamptz')
    expect(sql17).toContain('alter table public.profiles add column deleted_at timestamptz')
    expect(sql17).toContain('create table if not exists public.onboarding_progress')
    expect(sql17).toContain('player_id text primary key references public.players(id)')
    for (const column of ['profile_completed', 'team_joined', 'tournament_entered', 'checked_in']) {
      expect(sql17).toContain(`${column} boolean not null default false`)
    }
    expect(sql17).toContain('alter table public.onboarding_progress enable row level security')
    expect(sql17).toContain('create policy "Players read own progress"')
    expect(sql17).toContain('create policy "Players write own progress"')
    expect(sql17).toContain('create policy "Owners read progress"')
    expect(sql17).toContain('grant select, insert, update on public.onboarding_progress to authenticated')
    expect(sql17).toContain('grant all on public.onboarding_progress to service_role')
    expect(sql17).not.toMatch(/grant\s+[^\n]*on\s+public\.onboarding_progress[^\n]*to\s+anon/i)
    expect(sql17).toContain('create trigger trg_audit_onboarding_progress')
  })

  it('filters deleted players from public reads and anonymises without an avatar column', () => {
    expect(sql17).toContain('drop policy if exists "Public read players" on public.players')
    expect(sql17).toContain('create policy "Public read players" on public.players for select')
    expect(sql17).toContain('deleted_at is null')
    expect(sql17).toContain('create or replace function private.anonymise_player_on_delete()')
    expect(sql17).toContain('before update of deleted_at on public.players')
    expect(sql17).toContain('delete from public.player_game_ids where player_id = old.id')
    expect(sql17).toContain("'deleted-' || old.id")
    expect(sql17).toContain('create trigger trg_anonymise_player_on_delete')
    expect(sql17).toContain('create trigger trg_audit_account_deletion')
    expect(sql17).not.toContain('avatar_url')
    expect(sql17).toMatch(/auth user row is deliberately retained/i)
    expect(sql17).toMatch(/no service-role key/i)
    const touchesProfiles = sql17.includes("create policy \"Users update own profile\" on public.profiles")
    if (touchesProfiles) {
      expect(sql17).toContain('grant update on public.profiles to authenticated')
    } else {
      expect(sql17).toMatch(/profile rows are not touched/i)
    }
  })

  it('writes onboarding audits with the player as target in 0017', () => {
    expect(sql17).toContain('create or replace function private.write_onboarding_audit()')
    expect(sql17).toContain('for each row execute function private.write_onboarding_audit()')
    expect(sql17).toContain('new.player_id')
    expect(sql17).toContain("'Onboarding progress updated'")
  })
})

describe('Task 2.2 check-in and invitation migrations', () => {
  it('ships forward SQL files 0018 and 0019', () => {
    expect(migrationFiles).toContain('0018_check_in_registration_guard.sql')
    expect(migrationFiles).toContain('0019_pending_invitation_unique.sql')
  })

  it('replaces the check-in function with an active-registration guard in 0018', () => {
    const sql = readMigration('0018_check_in_registration_guard.sql')
    const from = sql.indexOf('create or replace function private.enforce_check_in()')
    expect(from, 'enforce_check_in replacement').toBeGreaterThanOrEqual(0)
    const fn = sql.slice(from, sql.indexOf('$$;', from))

    // The original tournament / window conditions remain intact.
    expect(fn).toContain("raise exception 'Tournament % does not exist', new.tournament_id")
    expect(fn).toContain('if not t.check_in_required then')
    expect(fn).toContain("raise exception 'This tournament does not require check-in'")
    expect(fn).toContain("t.status not in ('check-in', 'upcoming')")
    expect(fn).toContain("raise exception 'Check-in is not open for this tournament'")
    expect(fn).toContain('return new;')

    // A player may check in only with an active registration from either source.
    expect(fn).toContain('public.tournament_registrations')
    expect(fn).toContain('public.tournament_registration_records')
    expect(fn).toMatch(/status\s+in\s*\('registered',\s*'waitlisted'\)/)
    expect(fn).toMatch(/raise exception '[^']*(registration|registered)[^']*'/i)

    // The 0001 trigger stays bound to the replaced function; do not recreate it.
    expect(sql).not.toContain('create trigger')
  })

  it('adds a guarded partial unique index for pending invitations in 0019', () => {
    const sql = readMigration('0019_pending_invitation_unique.sql')
    expect(sql).toMatch(/create\s+unique\s+index\s+if\s+not\s+exists\s+[a-z0-9_]+/i)
    expect(sql).toMatch(/on\s+public\.team_invitations\s*\(\s*team_id\s*,\s*invitee_id\s*\)/i)
    expect(sql).toContain("where status = 'pending'")

    // Dirty data must be cleaned up by an operator, never deleted silently.
    expect(sql).toMatch(/cleanup[^\n]*duplicate/i)
    expect(sql).not.toMatch(/delete\s+from\s+public\.team_invitations/i)
  })
})
