/**
 * Regenerates supabase/migrations/0003_seed_sample_data.sql from the app fixtures.
 * Run from the repo root: node supabase/seed/generate-seed.mjs
 *
 * The fixtures are bundled with esbuild (already a Vite dependency) so the
 * `@/` path aliases resolve exactly as they do in the app.
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import fs from 'node:fs/promises'
import os from 'node:os'

const require = createRequire(path.join(process.cwd(), 'package.json'))
const esbuild = require('esbuild')

const root = process.cwd()
const tmp = path.join(os.tmpdir(), `tretmax-fixtures-${process.pid}.mjs`)
const outfile = path.join(root, 'supabase', 'migrations', '0003_seed_sample_data.sql')

const entry = `
import { games } from '@/data/fixtures/games'
import { players, achievements } from '@/data/fixtures/players'
import { teams } from '@/data/fixtures/teams'
import { tournaments } from '@/data/fixtures/tournaments'
import { notifications, activity } from '@/data/fixtures/notifications'
import { resultSubmissions, disputes, auditLog } from '@/data/fixtures/admin'
export const fixtures = { games, players, achievements, teams, tournaments, notifications, activity, resultSubmissions, disputes, auditLog }
`

await esbuild.build({
  stdin: { contents: entry, resolveDir: root, sourcefile: 'fixture-entry.ts', loader: 'ts' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: tmp,
  alias: { '@': path.join(root, 'src') },
  logLevel: 'warning',
})

const { fixtures } = await import('file:///' + tmp.replace(/\\/g, '/'))
await fs.unlink(tmp)

const DEMO_USER = '11111111-1111-4111-8111-111111111111'
const str = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`)
const num = (v) => (v == null ? 'null' : String(v))
const arr = (v) => `array[${(v ?? []).map(str).join(',')}]::text[]`
const bool = (v) => (v ? 'true' : 'false')

function insert(table, columns, rows) {
  if (!rows.length) return ''
  return `insert into ${table} (${columns.join(', ')}) values\n${rows.map((r) => `  (${r.join(', ')})`).join(',\n')};\n`
}

const out = []
out.push(`-- TRETMAX GAMES - sample data (0003)`)
out.push(`-- Generated from src/data/fixtures by supabase/seed/generate-seed.mjs.`)
out.push(`-- This is DEMO SAMPLE DATA, not real player or financial data.`)
out.push('')

// Demo auth user (idempotent)
out.push(`-- Demo-only Auth user. Credentials are documented in docs/setup.md.`)
out.push(`insert into auth.users (`)
out.push(`  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,`)
out.push(`  created_at, updated_at, raw_app_meta_data, raw_user_meta_data,`)
out.push(`  confirmation_token, recovery_token, email_change_token_new, email_change`)
out.push(`) values (`)
out.push(`  '00000000-0000-0000-0000-000000000000', '${DEMO_USER}', 'authenticated', 'authenticated',`)
out.push(`  'demo@tretmax.local', extensions.crypt('DemoPass123!', extensions.gen_salt('bf')), now(),`)
out.push(`  now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, '', '', '', ''`)
out.push(`) on conflict (id) do nothing;`)
out.push('')
out.push(`insert into auth.identities (`)
out.push(`  id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at`)
out.push(`) values (`)
out.push(`  gen_random_uuid(), '${DEMO_USER}', '${DEMO_USER}',`)
out.push(`  '{"sub":"${DEMO_USER}","email":"demo@tretmax.local","email_verified":true}'::jsonb,`)
out.push(`  'email', now(), now(), now()`)
out.push(`) on conflict (provider_id, provider) do nothing;`)
out.push('')

out.push(insert('public.games',
  ['id', 'name', 'short_name', 'tagline', 'description', 'genre', 'scope', 'platforms', 'player_id_label', 'icon', 'formats', 'gradient', 'accent', 'accent_soft', 'rules', 'stat_labels'],
  fixtures.games.map((g) => [str(g.id), str(g.name), str(g.shortName), str(g.tagline), str(g.description), str(g.genre), str(g.scope), arr(g.platforms), str(g.playerIdLabel), str(g.icon), arr(g.formats), str(g.gradient), str(g.accent), str(g.accentSoft), arr(g.rules), arr(g.statLabels)])
))

out.push(insert('public.achievements',
  ['id', 'title', 'description', 'icon', 'rarity'],
  fixtures.achievements.map((a) => [str(a.id), str(a.title), str(a.description), str(a.icon), str(a.rarity)])
))

out.push(insert('public.players',
  ['id', 'handle', 'display_name', 'avatar_gradient', 'country', 'city', 'joined_at', 'bio', 'verified', 'main_game'],
  fixtures.players.map((p) => [str(p.id), str(p.handle), str(p.displayName), str(p.avatarGradient), str(p.country), str(p.city), str(p.joinedAt), str(p.bio), bool(p.verified), str(p.mainGame)])
))

out.push(insert('public.player_stats',
  ['player_id', 'wins', 'losses', 'tournaments', 'earnings', 'rank_points'],
  fixtures.players.map((p) => [str(p.id), num(p.stats.wins), num(p.stats.losses), num(p.stats.tournaments), num(p.stats.earnings), num(p.stats.rankPoints)])
))

const gameIdRows = []
const achievementRows = []
for (const p of fixtures.players) {
  for (const g of p.gameIds ?? []) gameIdRows.push([str(p.id), str(g.gameId), str(g.identifier)])
  for (const a of p.achievements ?? []) achievementRows.push([str(p.id), str(a.id), str(a.unlockedAt)])
}
out.push(insert('public.player_game_ids', ['player_id', 'game_id', 'identifier'], gameIdRows))
out.push(insert('public.player_achievements', ['player_id', 'achievement_id', 'unlocked_at'], achievementRows))

out.push(insert('public.teams',
  ['id', 'name', 'tag', 'game_id', 'captain_id', 'region', 'created_at', 'rank_points', 'wins', 'losses', 'gradient'],
  fixtures.teams.map((t) => [str(t.id), str(t.name), str(t.tag), str(t.gameId), str(t.captainId), str(t.region), str(t.createdAt), num(t.rankPoints), num(t.wins), num(t.losses), str(t.gradient)])
))

const memberRows = []
for (const t of fixtures.teams) {
  for (const id of t.memberIds ?? []) {
    // trg_ensure_team_captain inserts the captain row when the team is created.
    // Seeding it again would violate team_members_pkey.
    if (id === t.captainId) continue
    memberRows.push([str(t.id), str(id)])
  }
}
out.push(insert('public.team_members', ['team_id', 'player_id'], memberRows))

out.push(insert('public.tournaments',
  ['id', 'game_id', 'title', 'description', 'format', 'scope', 'entry_type', 'entry_fee', 'prize_pool', 'currency', 'region', 'max_participants', 'registration_deadline', 'start_date', 'end_date', 'status', 'check_in_required', 'featured', 'rules', 'eligibility', 'gradient', 'cover_pattern'],
  fixtures.tournaments.map((t) => [
    str(t.id), str(t.gameId), str(t.title), str(t.description), str(t.format), str(t.scope),
    str(t.entryType), num(t.entryFee), num(t.prizePool), str(t.currency), str(t.region), num(t.maxParticipants),
    str(t.registrationDeadline), str(t.startDate), str(t.endDate), str(t.status), bool(t.checkInRequired),
    bool(t.featured), arr(t.rules), arr(t.eligibility), str(t.gradient), str(t.coverPattern),
  ])
))

const registrationRows = []
const checkInRows = []
for (const t of fixtures.tournaments) {
  for (const id of t.registeredPlayerIds ?? []) registrationRows.push([str(t.id), str(id)])
  for (const id of t.checkedInPlayerIds ?? []) checkInRows.push([str(t.id), str(id)])
}
// Historical sample rows can reflect tournament states that are no longer
// open (for example, a registration made before check-in started). Suspend
// the live-enrollment triggers only for this bulk load, then restore them.
out.push('-- Historical sample rows reflect states that are no longer open.')
out.push('-- Suspend live enrollment triggers for this bulk load only.')
out.push('alter table public.tournament_registrations disable trigger trg_enforce_registration;')
out.push('alter table public.tournament_check_ins disable trigger trg_enforce_check_in;')
out.push('')

out.push(insert('public.tournament_registrations', ['tournament_id', 'player_id'], registrationRows))
out.push(insert('public.tournament_check_ins', ['tournament_id', 'player_id'], checkInRows))

out.push('alter table public.tournament_registrations enable trigger trg_enforce_registration;')
out.push('alter table public.tournament_check_ins enable trigger trg_enforce_check_in;')
out.push('')

const bracketRows = []
for (const t of fixtures.tournaments) {
  for (const m of t.bracket ?? []) {
    bracketRows.push([
      str(m.id), str(t.id), num(m.round), num(m.position),
      str(m.a?.id), str(m.a?.label), num(m.a?.seed), num(m.a?.score),
      str(m.b?.id), str(m.b?.label), num(m.b?.seed), num(m.b?.score),
      str(m.status), str(m.scheduledAt),
    ])
  }
}
out.push(insert('public.bracket_matches',
  ['id', 'tournament_id', 'round', 'position', 'a_id', 'a_label', 'a_seed', 'a_score', 'b_id', 'b_label', 'b_seed', 'b_score', 'status', 'scheduled_at'],
  bracketRows
))

const standingRows = []
for (const t of fixtures.tournaments) {
  for (const s of t.standings ?? []) {
    const match = typeof s.prize === 'string' ? s.prize.match(/^([A-Z]{3})\s+([\d,]+)$/) : null
    standingRows.push([
      str(t.id), num(s.rank), str(s.participantId), str(s.label), num(s.points), num(s.wins), num(s.losses),
      match ? num(match[2].replace(/,/g, '')) : 'null',
      match ? str(match[1]) : 'null',
    ])
  }
}
out.push(insert('public.standings',
  ['tournament_id', 'rank', 'participant_id', 'label', 'points', 'wins', 'losses', 'prize_amount', 'prize_currency'],
  standingRows
))

out.push(insert('public.profiles',
  ['user_id', 'player_id', 'display_name', 'email'],
  [[` '${DEMO_USER}'`.trim(), str('p_you'), str('Demo Admin'), str('demo@tretmax.local')]]
))

out.push(insert('public.user_roles', ['user_id', 'role'], [[`'${DEMO_USER}'`, str('admin')]]))

out.push(insert('public.notifications',
  ['id', 'user_id', 'type', 'title', 'body', 'created_at', 'read'],
  fixtures.notifications.map((n) => [str(n.id), `'${DEMO_USER}'`, str(n.type), str(n.title), str(n.body), str(n.createdAt), bool(n.read)])
))

out.push(insert('public.activity_items',
  ['id', 'type', 'title', 'detail', 'at'],
  fixtures.activity.map((a) => [str(a.id), str(a.type), str(a.title), str(a.detail), str(a.at)])
))

out.push(insert('public.result_submissions',
  ['id', 'tournament_id', 'match_label', 'submitted_by', 'opponent', 'submitted_score', 'evidence_note', 'submitted_at', 'status', 'reviewed_at', 'review_note'],
  fixtures.resultSubmissions.map((r) => [
    str(r.id), str(r.tournamentId), str(r.matchLabel), str(r.submittedBy), str(r.opponent),
    str(r.submittedScore), str(r.evidenceNote ?? ''), str(r.submittedAt), str(r.status),
    str(r.reviewedAt), str(r.reviewNote),
  ])
))

out.push(insert('public.disputes',
  ['id', 'tournament_id', 'opened_by', 'against', 'reason', 'detail', 'status', 'created_at', 'updated_at', 'resolution_note'],
  fixtures.disputes.map((d) => [
    str(d.id), str(d.tournamentId), str(d.openedBy), str(d.against), str(d.reason), str(d.detail),
    str(d.status), str(d.createdAt), str(d.updatedAt), str(d.resolutionNote),
  ])
))

out.push(insert('public.audit_entries',
  ['id', 'at', 'actor', 'action', 'target', 'detail', 'tone'],
  fixtures.auditLog.map((a) => [str(a.id), str(a.at), str(a.actor), str(a.action), str(a.target), str(a.detail), str(a.tone)])
))

await fs.writeFile(outfile, out.join('\n'))
console.log(`wrote ${outfile}`)
