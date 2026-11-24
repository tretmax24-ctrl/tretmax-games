import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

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
})
