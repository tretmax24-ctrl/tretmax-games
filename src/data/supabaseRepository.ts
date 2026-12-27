import type { Repository } from './repository'
import { supabase } from '@/lib/supabase'
import { isValidHandle, normaliseHandle, ownDataCsv, validateSocialLinks } from '@/lib/accountSettings'
import { auditToCsv, auditToJson, filterAudit } from '@/lib/auditExport'
import { findRefereeConflicts as checkRefereeConflicts } from '@/lib/conflicts'
import { getLocalAvatar, setLocalAvatar } from '@/lib/localAvatar'
import { advanceWinners, canTransition, generateSingleElimination, toBracketMatch } from '@/lib/matchup'
import {
  findParticipantConflicts,
  findTournamentConflicts,
  REGISTRATION_CSV_HEADERS,
  STANDINGS_CSV_HEADERS,
  toCsv,
} from '@/lib/scheduling'
import { uid } from '@/lib/utils'
import type {
  ActivityItem,
  Achievement,
  AdminMetrics,
  AdminTrendPoint,
  AppNotification,
  ApprovalRequest,
  ApprovalStatus,
  AuditEntry,
  AuditFilter,
  BracketMatch,
  CheckInReceipt,
  CreateTournamentInput,
  Dispute,
  DisputeStatus,
  Game,
  JoinDetails,
  LeaderboardEntry,
  Match,
  MatchParticipant,
  MatchStatus,
  OnboardingProgress,
  Player,
  PlayerStats,
  RefereeConflict,
  RegistrationRecord,
  ReminderPreference,
  ReminderType,
  ResultSubmission,
  RoomAssignment,
  SchedulingConflict,
  ScheduledReminder,
  StaffAssignment,
  Standing,
  StandingSnapshot,
  SubmitMatchResultInput,
  Team,
  TeamInvitation,
  TeamMembership,
  TeamStats,
  Tournament,
  TournamentFilters,
  TournamentStatus,
  UpdateTournamentInput,
  VerificationRequest,
} from '@/types'

type Row = Record<string, any>

interface QueryError {
  message: string
  code?: string
}

interface QueryResult<T> {
  data: T
  error: QueryError | null
}

interface SelectBuilder<T> extends PromiseLike<QueryResult<T[]>> {
  select(columns?: string): SelectBuilder<T>
  eq(column: string, value: unknown): SelectBuilder<T>
  gte(column: string, value: unknown): SelectBuilder<T>
  order(column: string, options?: { ascending?: boolean }): SelectBuilder<T>
  maybeSingle(): PromiseLike<QueryResult<T | null>>
  insert(values: Row | Row[]): WriteBuilder<T>
  upsert(values: Row | Row[]): WriteBuilder<T>
  update(values: Row): UpdateBuilder<T>
  delete(): DeleteBuilder<T>
}

interface WriteBuilder<T> extends PromiseLike<QueryResult<null>> {
  select(columns?: string): SelectBuilder<T>
}

interface UpdateBuilder<T> extends WriteBuilder<T> {
  eq(column: string, value: unknown): UpdateBuilder<T>
}

interface DeleteBuilder<T> extends PromiseLike<QueryResult<null>> {
  eq(column: string, value: unknown): DeleteBuilder<T>
  select(columns?: string): SelectBuilder<T>
}

export interface RepositoryClient {
  from(table: string): SelectBuilder<any>
  auth: {
    getUser(): PromiseLike<QueryResult<{ id: string; email?: string } | null>>
  }
  /** Trusted, permission-gated functions used where direct client writes are unsafe. */
  rpc?<T>(name: string, args?: Row): PromiseLike<QueryResult<T>>
}

const unconfiguredClient = {
  from: () => {
    throw new Error('Supabase client is not configured')
  },
  auth: {
    getUser: async () => ({ data: null, error: { message: 'Supabase client is not configured' } }),
  },
} as unknown as RepositoryClient

/** Adapt supabase-js's `{ data: { user } }` auth response to the repository contract. */
export const asClient = (client: typeof supabase): RepositoryClient => {
  if (!client) return unconfiguredClient
  return {
    from: (table: string) => client.from(table) as unknown as SelectBuilder<any>,
    auth: {
      getUser: async () => {
        const { data, error } = await client.auth.getUser()
        const user = data.user
        return {
          data: user ? { id: user.id, ...(user.email ? { email: user.email } : {}) } : null,
          error: error ? { message: error.message, code: (error as { code?: string }).code } : null,
        }
      },
    },
    rpc: async <T,>(name: string, args?: Row): Promise<QueryResult<T>> => {
      const { data, error } = await client.rpc(name, args ?? {})
      return { data: data as T, error: error ? { message: error.message } : null }
    },
  }
}

const throwIfError = (error: QueryError | null) => {
  if (error) throw new Error(error.message)
}

const requireRows = <T,>(result: QueryResult<T[] | null>): T[] => {
  throwIfError(result.error)
  return result.data ?? []
}

const requireOne = <T,>(result: QueryResult<T | null>): T | undefined => {
  throwIfError(result.error)
  return result.data ?? undefined
}

const requireMutation = (result: QueryResult<null>) => throwIfError(result.error)

/** RLS can silently filter every row out of a write; the empty result is the denial. */
const requireAffectedRows = <T,>(result: QueryResult<T[] | null>, denialMessage: string): void => {
  throwIfError(result.error)
  if (!result.data?.length) throw new Error(denialMessage)
}

const array = (value: unknown): string[] => (Array.isArray(value) ? (value as string[]) : [])

const number = (value: unknown): number => {
  const parsed = Number(value ?? 0)
  return Number.isFinite(parsed) ? parsed : 0
}

const group = <T,>(rows: T[], key: (row: T) => string): Map<string, T[]> => {
  const result = new Map<string, T[]>()
  for (const row of rows) {
    const id = key(row)
    const list = result.get(id) ?? []
    list.push(row)
    result.set(id, list)
  }
  return result
}

const sortedBy = <T,>(rows: T[], compare: (a: T, b: T) => number) => [...rows].sort(compare)

const timestamp = (value: unknown): number => new Date(String(value ?? '')).getTime() || 0

const INVITATION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000

const dayKey = (value: string | number | Date): string => new Date(value).toISOString().slice(0, 10)

const startOfTodayIso = (): string => `${dayKey(new Date())}T00:00:00.000Z`

const formatPrize = (amount: unknown, currency: unknown): string | undefined => {
  const value = number(amount)
  if (!value) return undefined
  return `${String(currency ?? 'UGX')} ${new Intl.NumberFormat('en-UG').format(value)}`
}

export const mapGame = (row: Row): Game => ({
  id: row.id,
  name: row.name,
  shortName: row.short_name,
  tagline: row.tagline,
  description: row.description,
  genre: row.genre,
  scope: row.scope,
  platforms: array(row.platforms),
  playerIdLabel: row.player_id_label,
  icon: row.icon,
  formats: array(row.formats) as Game['formats'],
  gradient: row.gradient,
  accent: row.accent,
  accentSoft: row.accent_soft,
  activeTournaments: number(row.active_tournaments),
  totalPlayers: number(row.total_players),
  rules: array(row.rules),
  statLabels: array(row.stat_labels) as [string, string, string],
})

export const mapAchievement = (row: Row): Achievement => ({
  id: row.id,
  title: row.title,
  description: row.description,
  icon: row.icon,
  rarity: row.rarity,
  ...(row.unlocked_at ? { unlockedAt: row.unlocked_at } : {}),
})

export const mapBracketMatch = (row: Row): BracketMatch => ({
  id: row.id,
  round: number(row.round),
  position: number(row.position),
  a: {
    id: row.a_id ?? row.a_label,
    label: row.a_label,
    seed: number(row.a_seed),
    ...(row.a_score == null ? {} : { score: number(row.a_score) }),
  },
  b: {
    id: row.b_id ?? row.b_label,
    label: row.b_label,
    seed: number(row.b_seed),
    ...(row.b_score == null ? {} : { score: number(row.b_score) }),
  },
  status: row.status,
  scheduledAt: row.scheduled_at,
})

export const mapMatch = (row: Row): Match => ({
  id: row.id,
  tournamentId: row.tournament_id,
  tournamentTitle: row.tournament_title ?? row.tournament_id,
  gameId: row.game_id,
  round: number(row.round),
  position: number(row.position),
  a: row.a_id ? { id: row.a_id, label: row.a_label, seed: number(row.a_seed), isTeam: Boolean(row.a_is_team) } : null,
  b: row.b_id ? { id: row.b_id, label: row.b_label, seed: number(row.b_seed), isTeam: Boolean(row.b_is_team) } : null,
  matchType: row.match_type === 'team' ? 'team' : 'solo',
  scheduledAt: row.scheduled_at,
  status: row.status,
  ...(row.score_a == null ? {} : { scoreA: number(row.score_a), scoreB: number(row.score_b) }),
  ...(row.winner_id ? { winnerId: row.winner_id } : {}),
  ...(row.referee_id ? { refereeId: row.referee_id } : {}),
  ...(row.result_evidence ? { resultEvidence: row.result_evidence } : {}),
  ...(row.result_note ? { resultNote: row.result_note } : {}),
  ...(row.verified_at ? { verifiedAt: row.verified_at } : {}),
  ...(row.checked_in_a ? { checkedInA: true } : {}),
  ...(row.checked_in_b ? { checkedInB: true } : {}),
  ...(row.submitted_by ? { submittedBy: row.submitted_by } : {}),
  ...(row.updated_at ? { updatedAt: row.updated_at } : {}),
})

const matchRow = (match: Match): Row => ({
  id: match.id,
  tournament_id: match.tournamentId,
  tournament_title: match.tournamentTitle,
  game_id: match.gameId,
  round: match.round,
  position: match.position,
  a_id: match.a?.id ?? null,
  a_label: match.a?.label ?? 'TBD',
  a_seed: match.a?.seed ?? null,
  a_is_team: Boolean(match.a?.isTeam),
  b_id: match.b?.id ?? null,
  b_label: match.b?.label ?? 'TBD',
  b_seed: match.b?.seed ?? null,
  b_is_team: Boolean(match.b?.isTeam),
  match_type: match.matchType,
  scheduled_at: match.scheduledAt,
  status: match.status,
  score_a: match.scoreA ?? null,
  score_b: match.scoreB ?? null,
  winner_id: match.winnerId ?? null,
  referee_id: match.refereeId ?? null,
  result_evidence: match.resultEvidence ?? null,
  result_note: match.resultNote ?? null,
  verified_at: match.verifiedAt ?? null,
  checked_in_a: Boolean(match.checkedInA),
  checked_in_b: Boolean(match.checkedInB),
  submitted_by: match.submittedBy ?? null,
  updated_at: match.updatedAt ?? new Date().toISOString(),
})

const bracketRow = (match: Match): Row => {
  const bracket = toBracketMatch(match)
  return {
    id: match.id,
    tournament_id: match.tournamentId,
    round: match.round,
    position: match.position,
    a_id: bracket.a.id === 'tbd' ? null : bracket.a.id,
    a_label: bracket.a.label,
    a_seed: bracket.a.seed,
    a_score: bracket.a.score ?? null,
    b_id: bracket.b.id === 'tbd' ? null : bracket.b.id,
    b_label: bracket.b.label,
    b_seed: bracket.b.seed,
    b_score: bracket.b.score ?? null,
    status: bracket.status,
    scheduled_at: match.scheduledAt,
  }
}

/** Columns an anonymous visitor may read before a result is verified. */
const PUBLIC_MATCH_COLUMNS = [
  'id', 'tournament_id', 'tournament_title', 'game_id', 'round', 'position',
  'a_id', 'a_label', 'a_seed', 'a_is_team', 'b_id', 'b_label', 'b_seed', 'b_is_team',
  'match_type', 'scheduled_at', 'status', 'updated_at',
].join(',')

export const mapStaffAssignment = (row: Row): StaffAssignment => ({
  userId: row.user_id,
  role: row.role,
  ...(row.tournament_id && row.tournament_id !== '*' ? { tournamentId: row.tournament_id } : {}),
  ...(row.expires_at ? { expiresAt: row.expires_at } : {}),
  createdAt: row.created_at,
})

export const mapApprovalRequest = (row: Row): ApprovalRequest => ({
  id: row.id,
  action: row.action,
  targetRef: row.target_ref,
  detail: row.detail,
  requestedBy: row.requested_by,
  createdAt: row.created_at,
  status: row.status,
  ...(row.decided_by ? { decidedBy: row.decided_by } : {}),
  ...(row.decided_at ? { decidedAt: row.decided_at } : {}),
  ...(row.decision_note ? { decisionNote: row.decision_note } : {}),
})

export const mapRefereeConflict = (row: Row): RefereeConflict => ({
  matchId: row.match_id,
  refereeId: row.referee_id,
  reason: row.reason,
})

export const mapRoomAssignment = (row: Row): RoomAssignment => ({
  id: row.id,
  scope: row.scope,
  tournamentId: row.tournament_id,
  ...(row.match_id ? { matchId: row.match_id } : {}),
  roomId: row.room_id,
  ...(row.join_link ? { joinLink: row.join_link } : {}),
  ...(row.lobby_password_ref ? { lobbyPasswordRef: row.lobby_password_ref } : {}),
  opensAt: row.opens_at,
  closesAt: row.closes_at,
  createdAt: row.created_at,
})

/** RLS returns only rows the caller may see; hidden rows become empty fields. */
export const mapJoinDetails = (row: Row | undefined): JoinDetails => row
  ? {
      roomId: row.room_id,
      joinLink: row.join_link ?? '',
      opensAt: row.opens_at,
      closesAt: row.closes_at,
      available: true,
    }
  : {
      roomId: '',
      joinLink: '',
      opensAt: '',
      closesAt: '',
      available: false,
      unavailableReason: 'not-assigned',
    }

export const mapCheckInReceipt = (row: Row): CheckInReceipt => ({
  id: row.id,
  tournamentId: row.tournament_id,
  playerId: row.player_id,
  code: row.code,
  issuedAt: row.issued_at,
  ...(row.expires_at ? { expiresAt: row.expires_at } : {}),
})

export const mapReminderPreference = (row: Row): ReminderPreference => ({
  playerId: row.player_id,
  type: row.type,
  enabled: Boolean(row.enabled),
})

export const mapScheduledReminder = (row: Row): ScheduledReminder => ({
  id: row.id,
  type: row.type,
  tournamentId: row.tournament_id,
  ...(row.match_id ? { matchId: row.match_id } : {}),
  playerId: row.player_id,
  dueAt: row.due_at,
  status: row.status,
  createdAt: row.created_at,
})

export const mapStanding = (row: Row): Standing => {
  const formattedPrize = formatPrize(row.prize_amount, row.prize_currency)
  const prize = typeof row.prize === 'string' && row.prize.trim() ? row.prize : formattedPrize
  return {
    rank: number(row.rank),
    participantId: row.participant_id,
    label: row.label,
    points: number(row.points),
    wins: number(row.wins),
    losses: number(row.losses),
    ...(prize ? { prize } : {}),
  }
}

interface PlayerContext {
  stats: Map<string, Row>
  gameIds: Map<string, Row[]>
  achievementLinks: Map<string, Row[]>
  achievements: Map<string, Row>
  teams: Map<string, Row[]>
}

export const mapPlayer = (row: Row, context: PlayerContext): Player => {
  const stats = context.stats.get(row.id) ?? {}
  const playerStats: PlayerStats = {
    wins: number(stats.wins),
    losses: number(stats.losses),
    tournaments: number(stats.tournaments),
    earnings: number(stats.earnings),
    rankPoints: number(stats.rank_points),
    winRate: number(stats.win_rate),
  }

  const localAvatar = getLocalAvatar(row.id)
  return {
    id: row.id,
    handle: row.handle,
    displayName: row.display_name,
    avatarGradient: row.avatar_gradient,
    ...(localAvatar ? { avatarUrl: localAvatar } : {}),
    country: row.country,
    city: row.city,
    joinedAt: row.joined_at,
    bio: row.bio,
    verified: Boolean(row.verified),
    mainGame: row.main_game,
    gameIds: (context.gameIds.get(row.id) ?? []).map((item) => ({
      gameId: item.game_id,
      identifier: item.identifier,
    })),
    stats: playerStats,
    achievements: (context.achievementLinks.get(row.id) ?? [])
      .map((link) => {
        const achievement = context.achievements.get(link.achievement_id)
        return achievement ? mapAchievement({ ...achievement, unlocked_at: link.unlocked_at }) : undefined
      })
      .filter((item): item is Achievement => Boolean(item)),
    teamIds: (context.teams.get(row.id) ?? []).map((item) => item.team_id),
    privacy: {
      profileVisibility: row.profile_visibility ?? 'public',
      hideStats: Boolean(row.hide_stats),
      hideFromSearch: Boolean(row.hide_from_search),
    },
    socialLinks: Array.isArray(row.social_links) ? validateSocialLinks(row.social_links) : [],
    ...(row.deleted_at ? { deletedAt: row.deleted_at } : {}),
  }
}

export const mapNotification = (row: Row): AppNotification => ({
  id: row.id,
  type: row.type,
  title: row.title,
  body: row.body,
  createdAt: row.created_at,
  read: Boolean(row.read),
  ...(row.invitation_id ? { invitationId: row.invitation_id } : {}),
})

export const mapVerificationRequest = (row: Row): VerificationRequest => ({
  id: row.id,
  playerId: row.player_id,
  proofNote: row.proof_note,
  status: row.status,
  submittedAt: row.submitted_at,
  ...(row.reviewed_at ? { reviewedAt: row.reviewed_at } : {}),
  ...(row.review_note ? { reviewNote: row.review_note } : {}),
  ...(row.reviewer_id ? { reviewerId: row.reviewer_id } : {}),
})

export const mapOnboardingProgress = (row: Row): OnboardingProgress => ({
  playerId: row.player_id,
  profileCompleted: Boolean(row.profile_completed),
  teamJoined: Boolean(row.team_joined),
  tournamentEntered: Boolean(row.tournament_entered),
  checkedIn: Boolean(row.checked_in),
  updatedAt: row.updated_at,
})

export const mapTeamInvitation = (row: Row): TeamInvitation => ({
  id: row.id,
  teamId: row.team_id,
  inviterId: row.inviter_id,
  inviteeId: row.invitee_id,
  status: row.status,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
  ...(row.responded_at ? { respondedAt: row.responded_at } : {}),
})

export const mapTeam = (row: Row, members: Row[]): Team => ({
  id: row.id,
  name: row.name,
  tag: row.tag,
  gameId: row.game_id,
  captainId: row.captain_id,
  memberIds: members.map((item) => item.player_id),
  region: row.region,
  createdAt: row.created_at,
  rankPoints: number(row.rank_points),
  wins: number(row.wins),
  losses: number(row.losses),
  gradient: row.gradient,
})

interface TournamentContext {
  registrations: Map<string, Row[]>
  checkIns: Map<string, Row[]>
  brackets: Map<string, Row[]>
  standings: Map<string, Row[]>
}

export const mapTournament = (row: Row, context: TournamentContext): Tournament => {
  const registrations = sortedBy(context.registrations.get(row.id) ?? [], (a, b) =>
    timestamp(a.registered_at) - timestamp(b.registered_at),
  )
  const checkIns = sortedBy(context.checkIns.get(row.id) ?? [], (a, b) =>
    timestamp(a.checked_in_at) - timestamp(b.checked_in_at),
  )
  const brackets = sortedBy(
    context.brackets.get(row.id) ?? [],
    (a, b) => number(a.round) - number(b.round) || number(a.position) - number(b.position),
  )
  const standings = sortedBy(context.standings.get(row.id) ?? [], (a, b) => number(a.rank) - number(b.rank))

  return {
    id: row.id,
    gameId: row.game_id,
    title: row.title,
    description: row.description,
    format: row.format,
    scope: row.scope,
    entryType: row.entry_type,
    entryFee: number(row.entry_fee),
    prizePool: number(row.prize_pool),
    currency: row.currency,
    region: row.region,
    maxParticipants: number(row.max_participants),
    currentParticipants: registrations.length,
    registrationDeadline: row.registration_deadline,
    startDate: row.start_date,
    endDate: row.end_date,
    status: row.status,
    checkInRequired: Boolean(row.check_in_required),
    featured: Boolean(row.featured),
    rules: array(row.rules),
    eligibility: array(row.eligibility),
    gradient: row.gradient,
    coverPattern: row.cover_pattern,
    registeredPlayerIds: registrations.map((item) => item.player_id),
    checkedInPlayerIds: checkIns.map((item) => item.player_id),
    bracket: brackets.map(mapBracketMatch),
    standings: standings.map(mapStanding),
    version: number(row.version) || 1,
    updatedAt: String(row.updated_at ?? row.start_date ?? new Date(0).toISOString()),
  }
}

/** Registration status lives in the new 0012 table, never the legacy composite-PK table. */
export const mapRegistrationRecord = (row: Row): RegistrationRecord => ({
  id: row.id,
  tournamentId: row.tournament_id,
  playerId: row.player_id,
  status: row.status,
  ...(row.reason ? { reason: row.reason } : {}),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  ...(row.promoted_at ? { promotedAt: row.promoted_at } : {}),
})

/** Synthesise a RegistrationRecord for a self-registration in the legacy table. */
const mapLegacyRegistration = (row: Row): RegistrationRecord => ({
  id: `legacy:${row.tournament_id}:${row.player_id}`,
  tournamentId: row.tournament_id,
  playerId: row.player_id,
  status: 'registered',
  createdAt: row.registered_at,
  updatedAt: row.registered_at,
})

export const mapSchedulingConflict = (row: Row): SchedulingConflict => ({
  id: row.id,
  kind: row.kind === 'match' ? 'match' : 'tournament',
  aRef: row.a_ref,
  bRef: row.b_ref,
  label: row.label,
  startsAt: row.starts_at,
  endsAt: row.ends_at,
})

/** Snapshot rows are published by construction; clients never mutate them. */
export const mapStandingSnapshot = (row: Row, rows: Row[] = []): StandingSnapshot => ({
  id: row.id,
  tournamentId: row.tournament_id,
  title: row.title,
  publishedAt: row.published_at,
  publishedBy: row.published_by,
  standings: sortedBy(rows, (a, b) => number(a.rank) - number(b.rank)).map(mapStanding),
  immutable: true,
})

export function createSupabaseRepository(client: RepositoryClient): Repository {
  const loadPlayerContext = async (): Promise<PlayerContext> => {
    const [stats, gameIds, achievementLinks, achievements, teams] = await Promise.all([
      client.from('player_stats').select('*'),
      client.from('player_game_ids').select('*'),
      client.from('player_achievements').select('*'),
      client.from('achievements').select('*'),
      client.from('team_members').select('*'),
    ])

    const statRows = requireRows(stats)
    return {
      stats: new Map(statRows.map((row) => [row.player_id as string, row])),
      gameIds: group(requireRows(gameIds), (row) => row.player_id),
      achievementLinks: group(requireRows(achievementLinks), (row) => row.player_id),
      achievements: new Map(requireRows(achievements).map((row) => [row.id as string, row])),
      teams: group(requireRows(teams), (row) => row.player_id),
    }
  }

  const loadTournamentContext = async (): Promise<TournamentContext> => {
    const viewer = await client.auth.getUser()
    const recordsQuery = viewer.data
      ? client.from('tournament_registration_records').select('*')
      : Promise.resolve({ data: [], error: null })
    const [registrations, records, checkIns, brackets, standings] = await Promise.all([
      client.from('tournament_registrations').select('*'),
      recordsQuery,
      client.from('tournament_check_ins').select('*'),
      client.from('bracket_matches').select('*'),
      client.from('standings').select('*'),
    ])
    const legacyRows = requireRows(registrations)
    const statusRows = requireRows(records)
    const waitlisted = new Set(statusRows
      .filter((row) => row.status === 'waitlisted')
      .map((row) => String(row.player_id)))
    const registered = statusRows.filter((row) => row.status === 'registered')
    const merged = legacyRows.filter((row) => !waitlisted.has(String(row.player_id)))
    for (const row of registered) {
      if (!merged.some((item) => String(item.player_id) === String(row.player_id))) {
        merged.push({ player_id: row.player_id, registered_at: row.created_at, tournament_id: row.tournament_id })
      }
    }

    return {
      registrations: group(merged, (row) => row.tournament_id),
      checkIns: group(requireRows(checkIns), (row) => row.tournament_id),
      brackets: group(requireRows(brackets), (row) => row.tournament_id),
      standings: group(requireRows(standings), (row) => row.tournament_id),
    }
  }

  const loadTournamentRows = async (): Promise<Row[]> => requireRows(await client.from('tournaments').select('*'))

  const hydratedTournament = async (id: string): Promise<Tournament> => {
    const [rows, context] = await Promise.all([loadTournamentRows(), loadTournamentContext()])
    const row = rows.find((item) => item.id === id)
    if (!row) throw new Error('Tournament not found')
    return mapTournament(row, context)
  }

  const loadTournamentTitles = async (): Promise<Map<string, Row>> => {
    const rows = await loadTournamentRows()
    return new Map(rows.map((row) => [row.id as string, row]))
  }

  const actingPlayerId = async (): Promise<string> => {
    const user = requireOne(await client.auth.getUser())
    if (!user) throw new Error('Sign in to continue')
    const profile = requireOne(
      await client.from('profiles').select('player_id').eq('user_id', user.id).maybeSingle(),
    )
    if (!profile?.player_id) throw new Error('Sign in to continue')
    return String(profile.player_id)
  }

  /** Insert through RLS: only the signed-in player's own profile is visible. */
  const insertNotification = async (input: {
    playerId: string
    type: AppNotification['type']
    title: string
    body: string
  }): Promise<AppNotification> => {
    const profile = requireOne(
      await client.from('profiles').select('user_id').eq('player_id', input.playerId).maybeSingle(),
    )
    if (!profile?.user_id) throw new Error('Notification recipient is not available')
    const id = uid('n')
    requireMutation(await client.from('notifications').insert({
      id,
      user_id: profile.user_id,
      player_id: input.playerId,
      type: input.type,
      title: input.title,
      body: input.body,
      created_at: new Date().toISOString(),
      read: false,
    }))
    const row = requireOne(await client.from('notifications').select('*').eq('id', id).maybeSingle())
    if (!row) throw new Error('Notification not found')
    return mapNotification(row)
  }

  const currentPlayerIdOrUndefined = async (): Promise<string | undefined> => {
    try {
      return await actingPlayerId()
    } catch {
      return undefined
    }
  }

  const authUserId = async (): Promise<string> => {
    const user = requireOne(await client.auth.getUser())
    if (!user) throw new Error('Sign in to continue')
    return String(user.id)
  }

  const requireRoomManager = async (tournamentId: string): Promise<void> => {
    const userId = await authUserId()
    const roles = requireRows(await client.from('user_roles').select('role').eq('user_id', userId))
    if (roles.some((row) => ['admin', 'owner'].includes(String(row.role)))) return
    const staff = requireRows(await client.from('staff_assignments').select('role,tournament_id').eq('user_id', userId))
    if (staff.some((row) =>
      row.role === 'tournament_manager' &&
      (row.tournament_id === '*' || row.tournament_id === tournamentId),
    )) return
    throw new Error('Only an organiser can manage room details')
  }

  /** All inputs come from trusted session/RLS context, never an isAdmin hint. */
  const roomAccessFacts = async (tournamentId: string) => {
    const playerId = await currentPlayerIdOrUndefined()
    if (!playerId) return { admin: false, privileged: false, participant: false }
    const userId = await authUserId()
    const [roles, staff, registrations, checkIns] = await Promise.all([
      client.from('user_roles').select('role').eq('user_id', userId),
      client.from('staff_assignments').select('role,tournament_id').eq('user_id', userId),
      client.from('tournament_registrations').select('player_id')
        .eq('tournament_id', tournamentId).eq('player_id', playerId),
      client.from('tournament_check_ins').select('player_id')
        .eq('tournament_id', tournamentId).eq('player_id', playerId),
    ])
    const roleRows = requireRows(roles)
    const staffRows = requireRows(staff)
    const admin = roleRows.some((row) => ['admin', 'owner'].includes(String(row.role)))
    const privileged = admin || staffRows.some((row) =>
      ['tournament_manager', 'match_referee'].includes(String(row.role)) &&
      (row.tournament_id === '*' || row.tournament_id === tournamentId),
    )
    const participant = requireRows(registrations).length > 0 || requireRows(checkIns).length > 0
    return { admin, privileged, participant }
  }

  const reminderKey = (row: Row) =>
    `${row.type}|${row.tournament_id}|${row.match_id ?? ''}|${row.player_id}|${row.due_at}`

  /** Derive the full due set; persistence is done by the trusted RPC when available. */
  const buildReminderRows = async (tournamentId: string): Promise<Row[]> => {
    const [row, registrations, matches, preferences] = await Promise.all([
      client.from('tournaments').select('*').eq('id', tournamentId).maybeSingle(),
      client.from('tournament_registrations').select('player_id').eq('tournament_id', tournamentId),
      client.from('matches').select('id,scheduled_at').eq('tournament_id', tournamentId),
      client.from('reminder_preferences').select('*'),
    ])
    const tournament = requireOne(row)
    if (!tournament) throw new Error('Tournament not found')
    const preferenceMap = new Map(requireRows(preferences).map((item) =>
      [`${item.player_id}|${item.type}`, Boolean(item.enabled)],
    ))
    const players = [...new Set(requireRows(registrations).map((item) => String(item.player_id)))]
    const due: Row[] = []
    const createdAt = new Date().toISOString()
    const add = (type: ReminderType, playerId: string, dueAt: unknown, matchId?: string) => {
      if (!dueAt || !Number.isFinite(Date.parse(String(dueAt)))) return
      const candidate: Row = {
        id: uid('rem'),
        type,
        tournament_id: tournamentId,
        ...(matchId ? { match_id: matchId } : {}),
        player_id: playerId,
        due_at: new Date(String(dueAt)).toISOString(),
        status: 'pending',
        created_at: createdAt,
      }
      const key = reminderKey(candidate)
      if (!due.some((item) => reminderKey(item) === key)) due.push(candidate)
    }
    for (const playerId of players) {
      const enabled = (type: ReminderType) => preferenceMap.get(`${playerId}|${type}`) ?? true
      if (enabled('registration-deadline')) add('registration-deadline', playerId, tournament.registration_deadline)
      if (enabled('checkin-opens')) add('checkin-opens', playerId, tournament.registration_deadline)
      if (enabled('checkin-closes')) add('checkin-closes', playerId, tournament.start_date)
      if (enabled('match-start')) {
        for (const match of requireRows(matches)) {
          add('match-start', playerId, match.scheduled_at, String(match.id))
        }
      }
    }
    return due
  }

  /**
   * Best-effort recipient delivery. Cross-player rows are rejected by RLS;
   * trusted database triggers in 0009 remain the authoritative delivery path.
   */
  const notify = async (input: {
    playerId: string
    type: AppNotification['type']
    title: string
    body: string
  }) => {
    try {
      if (await currentPlayerIdOrUndefined() === input.playerId) return
      await insertNotification(input)
    } catch {
      // RLS denial is expected for other players; never weaken the policy.
    }
  }

  const notifyHandle = async (
    handle: string | undefined,
    input: Omit<Parameters<typeof notify>[0], 'playerId'>,
  ) => {
    if (!handle) return
    try {
      const player = requireOne(
        await client.from('players').select('id').eq('handle', handle).maybeSingle(),
      )
      if (player?.id) await notify({ ...input, playerId: String(player.id) })
    } catch {
      // A handle without a linked profile has no in-app recipient.
    }
  }

  const loadTeam = async (id: string): Promise<Team> => {
    const [teams, members] = await Promise.all([
      client.from('teams').select('*').eq('id', id).maybeSingle(),
      client.from('team_members').select('*').eq('team_id', id),
    ])
    const row = requireOne(teams)
    if (!row) throw new Error('Team not found')
    return mapTeam(row, requireRows(members))
  }

  /** Notifications are best-effort; missing team context must not fail the mutation. */
  const loadTeamForNotification = async (id: string): Promise<Team | undefined> => {
    try {
      return await loadTeam(id)
    } catch {
      return undefined
    }
  }

  const loadInvitation = async (id: string): Promise<Row> => {
    const row = requireOne(
      await client.from('team_invitations').select('*').eq('id', id).maybeSingle(),
    )
    if (!row) throw new Error('Invitation not found')
    return row
  }

  const isAuthenticated = async () => {
    const { data } = await client.auth.getUser()
    return Boolean(data)
  }

  const loadMatches = async (tournamentId?: string, columns = '*'): Promise<Match[]> => {
    let query = client.from('matches').select(columns)
    if (tournamentId) query = query.eq('tournament_id', tournamentId)
    return requireRows(await query).map(mapMatch)
  }

  const writeMatch = async (match: Match) => {
    requireMutation(await client.from('matches').update(matchRow(match)).eq('id', match.id))
    return match
  }

  /** Upsert keeps unrelated bracket cards intact on routine status changes. */
  const syncBrackets = async (matches: Match[]) => {
    if (!matches.length) return
    requireMutation(await client.from('bracket_matches').upsert(matches.map(bracketRow)))
  }

  const mapSubmission = (row: Row, tournaments: Map<string, Row>): ResultSubmission => {
    const tournament = tournaments.get(row.tournament_id)
    return {
      id: row.id,
      tournamentId: row.tournament_id,
      tournamentTitle: tournament?.title ?? row.tournament_id,
      gameId: tournament?.game_id,
      matchLabel: row.match_label,
      submittedBy: row.submitted_by,
      opponent: row.opponent,
      submittedScore: row.submitted_score,
      submittedAt: row.submitted_at,
      status: row.status,
      evidenceNote: row.evidence_note ?? '',
      ...(row.reviewed_at ? { reviewedAt: row.reviewed_at } : {}),
      ...(row.review_note ? { reviewNote: row.review_note } : {}),
    }
  }

  const mapDispute = (row: Row, tournaments: Map<string, Row>): Dispute => {
    const tournament = tournaments.get(row.tournament_id)
    return {
      id: row.id,
      tournamentId: row.tournament_id,
      tournamentTitle: tournament?.title ?? row.tournament_id,
      openedBy: row.opened_by,
      against: row.against,
      reason: row.reason,
      detail: row.detail,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      ...(row.resolution_note ? { resolutionNote: row.resolution_note } : {}),
    }
  }

  return {
    async getGames() {
      return requireRows(await client.from('game_summaries').select('*')).map(mapGame)
    },

    async getGame(id) {
      const row = requireOne(await client.from('game_summaries').select('*').eq('id', id).maybeSingle())
      return row ? mapGame(row) : undefined
    },

    async getTournaments(filters?: TournamentFilters) {
      const [rows, context] = await Promise.all([loadTournamentRows(), loadTournamentContext()])
      let result = rows.map((row) => mapTournament(row, context))
      if (filters?.gameId) result = result.filter((item) => item.gameId === filters.gameId)
      if (filters?.format) result = result.filter((item) => item.format === filters.format)
      if (filters?.status) result = result.filter((item) => item.status === filters.status)
      if (filters?.entryType) result = result.filter((item) => item.entryType === filters.entryType)
      if (filters?.search) {
        const query = filters.search.toLowerCase()
        result = result.filter(
          (item) => item.title.toLowerCase().includes(query) || item.description.toLowerCase().includes(query),
        )
      }
      return result
    },

    async getTournament(id) {
      const [rows, context] = await Promise.all([loadTournamentRows(), loadTournamentContext()])
      const row = rows.find((item) => item.id === id)
      return row ? mapTournament(row, context) : undefined
    },

    async registerForTournament(id, playerId) {
      requireMutation(
        await client.from('tournament_registrations').insert({ tournament_id: id, player_id: playerId }),
      )
      return hydratedTournament(id)
    },

    async checkIn(id, playerId) {
      requireMutation(await client.from('tournament_check_ins').insert({ tournament_id: id, player_id: playerId }))
      return hydratedTournament(id)
    },

    async getPlayers() {
      const [rows, context] = await Promise.all([client.from('players').select('*'), loadPlayerContext()])
      return requireRows(rows).map((row) => mapPlayer(row, context))
    },

    async getPlayer(id) {
      const [row, context] = await Promise.all([
        client.from('players').select('*').eq('id', id).maybeSingle(),
        loadPlayerContext(),
      ])
      const found = requireOne(row)
      return found ? mapPlayer(found, context) : undefined
    },

    async updatePlayer(id, patch) {
      const columns: Record<string, unknown> = {}
      if (patch.handle !== undefined) {
        if (!(await this.isHandleAvailable(patch.handle, id))) throw new Error('That handle is already taken.')
        columns.handle = patch.handle
      }
      if (patch.displayName !== undefined) columns.display_name = patch.displayName
      if (patch.bio !== undefined) columns.bio = patch.bio
      if (patch.city !== undefined) columns.city = patch.city
      if (patch.country !== undefined) columns.country = patch.country
      if (patch.avatarGradient !== undefined) columns.avatar_gradient = patch.avatarGradient
      // No Storage bucket or picture column exists in this release; the
      // picture is a validated data URL kept on this device only.
      if (patch.avatarUrl !== undefined) setLocalAvatar(id, patch.avatarUrl)
      if (patch.mainGame !== undefined) columns.main_game = patch.mainGame
      if (patch.verified !== undefined) columns.verified = patch.verified
      if (patch.privacy !== undefined) {
        columns.profile_visibility = patch.privacy.profileVisibility
        columns.hide_stats = patch.privacy.hideStats
        columns.hide_from_search = patch.privacy.hideFromSearch
      }
      if (patch.socialLinks !== undefined) columns.social_links = validateSocialLinks(patch.socialLinks)

      if (Object.keys(columns).length > 0) {
        try {
          requireMutation(await client.from('players').update(columns).eq('id', id))
        } catch (error) {
          if (columns.handle !== undefined && (error as { message?: string }).message?.includes('duplicate key')) {
            throw new Error('That handle is already taken.')
          }
          throw error
        }
      }
      if (patch.gameIds !== undefined) {
        requireMutation(await client.from('player_game_ids').delete().eq('player_id', id))
        if (patch.gameIds.length > 0) {
          requireMutation(await client.from('player_game_ids').insert(patch.gameIds.map((item) => ({
            player_id: id,
            game_id: item.gameId,
            identifier: item.identifier,
          }))))
        }
      }
      const updated = await this.getPlayer(id)
      if (!updated) throw new Error('Player not found')
      return updated
    },

    async getTeams() {
      const [teams, members] = await Promise.all([
        client.from('teams').select('*'),
        client.from('team_members').select('*'),
      ])
      const teamMembers = group(requireRows(members), (row) => row.team_id)
      return requireRows(teams).map((row) => mapTeam(row, teamMembers.get(row.id) ?? []))
    },

    async createTeam(input) {
      const id = uid('t')
      requireMutation(
        await client.from('teams').insert({
          id,
          name: input.name,
          tag: input.tag,
          game_id: input.gameId,
          captain_id: input.captainId,
          region: input.region,
          created_at: dayKey(new Date()),
          rank_points: 0,
          wins: 0,
          losses: 0,
          gradient: 'linear-gradient(135deg, #C6FF4A, #35E0FF)',
        }),
      )
      const created = (await this.getTeams()).find((team) => team.id === id)
      if (!created) throw new Error('Team not found')
      await notify({
        playerId: input.captainId,
        type: 'team',
        title: 'Team created for you',
        body: `You are the captain of ${created.name}.`,
      })
      return created
    },

    async getTeamInvitations(teamId) {
      let query = client.from('team_invitations').select('*')
      if (teamId) query = query.eq('team_id', teamId)
      return requireRows(await query).map(mapTeamInvitation)
    },

    async createTeamInvitation(teamId, inviteeId) {
      const inviterId = await actingPlayerId()
      const id = uid('inv')
      const createdAt = new Date().toISOString()
      requireMutation(await client.from('team_invitations').insert({
        id,
        team_id: teamId,
        inviter_id: inviterId,
        invitee_id: inviteeId,
        status: 'pending',
        created_at: createdAt,
        expires_at: new Date(new Date(createdAt).getTime() + INVITATION_LIFETIME_MS).toISOString(),
        responded_at: null,
      }))
      const invitation = mapTeamInvitation(await loadInvitation(id))
      const team = await loadTeamForNotification(teamId)
      if (team) {
        await notify({
          playerId: inviteeId,
          type: 'team',
          title: 'Team invitation for you',
          body: `You were invited to ${team.name}. Respond within seven days.`,
        })
      }
      return invitation
    },

    async respondToInvitation(id, accept) {
      const invitation = mapTeamInvitation(await loadInvitation(id))
      if (invitation.status !== 'pending') throw new Error('This invitation has already been responded to')
      if (new Date(invitation.expiresAt).getTime() <= Date.now()) throw new Error('This invitation has expired')
      requireAffectedRows(await client.from('team_invitations').update({
        status: accept ? 'accepted' : 'declined',
        responded_at: new Date().toISOString(),
      }).eq('id', id).select('id'), 'You cannot respond to this invitation')
      const responded = mapTeamInvitation(await loadInvitation(id))
      const team = await loadTeamForNotification(responded.teamId)
      if (team) {
        await notify({
          playerId: team.captainId,
          type: 'team',
          title: 'Invitation response',
          body: `Your invitation to ${team.name} was ${accept ? 'accepted' : 'declined'}.`,
        })
      }
      return responded
    },

    async revokeInvitation(id) {
      const invitation = mapTeamInvitation(await loadInvitation(id))
      if (invitation.status !== 'pending') throw new Error('Only a pending invitation can be revoked')
      requireAffectedRows(
        await client.from('team_invitations').update({ status: 'revoked' }).eq('id', id).select('id'),
        'You cannot revoke this invitation',
      )
      return mapTeamInvitation(await loadInvitation(id))
    },

    async addTeamMember(teamId, playerId) {
      requireMutation(await client.from('team_members').insert({
        team_id: teamId,
        player_id: playerId,
        role: 'member',
      }))
      return loadTeam(teamId)
    },

    async removeTeamMember(teamId, playerId) {
      requireAffectedRows(
        await client.from('team_members').delete().eq('team_id', teamId).eq('player_id', playerId).select('player_id'),
        'You cannot remove this team member',
      )
      return loadTeam(teamId)
    },

    async transferCaptaincy(teamId, newCaptainId) {
      requireAffectedRows(
        await client.from('teams').update({ captain_id: newCaptainId }).eq('id', teamId).select('id'),
        'You cannot transfer this team',
      )
      const team = await loadTeam(teamId)
      await notify({
        playerId: newCaptainId,
        type: 'team',
        title: 'Captaincy transferred to you',
        body: `You are now captain of ${team.name}.`,
      })
      return team
    },

    async getTeamStats(teamId): Promise<TeamStats> {
      const [teams, matches, tournaments, registrations] = await Promise.all([
        client.from('teams').select('id,captain_id').eq('id', teamId).maybeSingle(),
        client.from('matches').select('*'),
        client.from('tournaments').select('id,scope'),
        client.from('tournament_registrations').select('tournament_id,player_id'),
      ])
      const team = requireOne(teams)
      if (!team) throw new Error('Team not found')
      const matchRows = requireRows(matches)
      const completed = matchRows.filter((row) =>
        row.match_type === 'team' && row.status === 'completed' &&
        (row.a_id === teamId || row.b_id === teamId),
      )
      const tournamentIds = new Set(completed.map((row) => String(row.tournament_id)))
      const captain = String(team.captain_id)
      const teamScopes = new Set(
        requireRows(tournaments).filter((row) => row.scope === 'team').map((row) => String(row.id)),
      )
      for (const row of requireRows(registrations)) {
        if (row.player_id === captain && teamScopes.has(String(row.tournament_id))) {
          tournamentIds.add(String(row.tournament_id))
        }
      }
      return {
        teamId,
        matchesPlayed: completed.length,
        wins: completed.filter((row) => row.winner_id === teamId).length,
        losses: completed.filter((row) => row.winner_id && row.winner_id !== teamId).length,
        tournamentsEntered: tournamentIds.size,
      }
    },

    async getLeaderboards(gameId?: string) {
      let query = client.from('leaderboard_entries').select('*')
      if (gameId) query = query.eq('game_id', gameId)
      const rows = requireRows(await query)
      return rows.map(
        (row): LeaderboardEntry => ({
          rank: number(row.rank),
          playerId: row.player_id,
          gameId: row.game_id,
          rankPoints: number(row.rank_points),
          wins: number(row.wins),
          losses: number(row.losses),
          winRate: number(row.win_rate),
          trend: number(row.trend),
        }),
      )
    },

    async getNotifications() {
      const rows = requireRows(
        await client.from('notifications').select('*').order('created_at', { ascending: false }),
      )
      return rows.map(mapNotification)
    },

    async createNotification(input) {
      return insertNotification(input)
    },

    async markNotificationRead(id) {
      requireMutation(await client.from('notifications').update({ read: true }).eq('id', id))
    },

    async markAllNotificationsRead() {
      const user = requireOne(await client.auth.getUser())
      if (!user) throw new Error('Sign in to update notifications')
      requireMutation(await client.from('notifications').update({ read: true }).eq('user_id', user.id))
    },

    async getActivity() {
      const rows = requireRows(await client.from('activity_items').select('*').order('at', { ascending: false }))
      return rows.map(
        (row): ActivityItem => ({
          id: row.id,
          type: row.type,
          title: row.title,
          detail: row.detail,
          at: row.at,
        }),
      )
    },

    async getAdminMetrics(): Promise<AdminMetrics> {
      const today = startOfTodayIso()
      const [players, tournaments, submissions, disputes, registrations, checkIns] = await Promise.all([
        client.from('players').select('id'),
        client.from('tournaments').select('id,status'),
        client.from('result_submissions').select('*'),
        client.from('disputes').select('*'),
        client.from('tournament_registrations').select('registered_at').gte('registered_at', today),
        client.from('tournament_check_ins').select('checked_in_at').gte('checked_in_at', today),
      ])

      const submissionRows = requireRows(submissions)
      const disputeRows = requireRows(disputes)
      const reviewed = submissionRows.filter((row) => row.reviewed_at)
      const totalReviewMinutes = reviewed.reduce(
        (sum, row) => sum + Math.max(0, (timestamp(row.reviewed_at) - timestamp(row.submitted_at)) / 60_000),
        0,
      )
      const resolved = disputeRows.filter((row) => row.status === 'resolved' || row.status === 'dismissed').length

      return {
        totalPlayers: requireRows(players).length,
        activeTournaments: requireRows(tournaments).filter((row) => row.status !== 'completed').length,
        pendingResults: submissionRows.filter((row) => row.status === 'pending').length,
        openDisputes: disputeRows.filter((row) => row.status === 'open' || row.status === 'in-review').length,
        registrationsToday: requireRows(registrations).length,
        checkedInToday: requireRows(checkIns).length,
        resolutionRate: disputeRows.length ? Math.round((resolved / disputeRows.length) * 100) : 0,
        avgReviewMinutes: reviewed.length ? Math.round(totalReviewMinutes / reviewed.length) : 0,
      }
    },

    async getAdminTrend(): Promise<AdminTrendPoint[]> {
      const since = new Date(Date.now() - 6 * 86_400_000).toISOString()
      const [registrations, submissions, disputes] = await Promise.all([
        client.from('tournament_registrations').select('registered_at').gte('registered_at', since),
        client.from('result_submissions').select('submitted_at').gte('submitted_at', since),
        client.from('disputes').select('created_at').gte('created_at', since),
      ])

      const days = Array.from({ length: 7 }, (_, index) => dayKey(Date.now() - (6 - index) * 86_400_000))
      return days.map((day) => ({
        day,
        registrations: requireRows(registrations).filter((row) => dayKey(row.registered_at) === day).length,
        submissions: requireRows(submissions).filter((row) => dayKey(row.submitted_at) === day).length,
        disputes: requireRows(disputes).filter((row) => dayKey(row.created_at) === day).length,
      }))
    },

    async getAdminAudit() {
      const rows = requireRows(await client.from('audit_entries').select('*').order('at', { ascending: false }))
      return rows.map(
        (row): AuditEntry => ({
          id: row.id,
          at: row.at,
          actor: row.actor,
          action: row.action,
          target: row.target,
          detail: row.detail,
          tone: row.tone,
        }),
      )
    },

    async getAuditExport(filter: AuditFilter, format: 'csv' | 'json') {
      const rows = filterAudit(await this.getAdminAudit(), filter)
      return format === 'csv' ? auditToCsv(rows) : auditToJson(rows)
    },

    async getApprovalRequests(status?: ApprovalStatus) {
      let query = client.from('approval_requests').select('*')
      if (status) query = query.eq('status', status)
      const rows = requireRows(await query.order('created_at', { ascending: false }))
      return rows.map(mapApprovalRequest)
    },

    async createApprovalRequest(input) {
      // The requester comes from the session, never from caller-supplied input.
      let requestedBy: string
      try {
        requestedBy = await actingPlayerId()
      } catch {
        requestedBy = await authUserId()
      }
      const request: Row = {
        id: uid('apr'),
        action: input.action,
        target_ref: input.targetRef,
        detail: input.detail,
        requested_by: requestedBy,
      }
      const inserted = requireRows(await client.from('approval_requests').insert(request).select('*'))
      // The insert already succeeded; an empty SELECT result means the requester
      // cannot read the row back. Retrying would hit the pending unique index.
      const row = inserted[0] ?? {
        ...request,
        created_at: new Date().toISOString(),
        status: 'pending',
      }
      return mapApprovalRequest(row)
    },

    async decideApprovalRequest(id, decision, note, ownerId) {
      if (decision === 'rejected' && !note.trim()) throw new Error('Add a decision note before rejecting')
      requireAffectedRows(await client.from('approval_requests').update({
        status: decision,
        decided_by: ownerId,
        decided_at: new Date().toISOString(),
        decision_note: note.trim(),
      }).eq('id', id).eq('status', 'pending').select('id'), 'Approval request not found or already decided')
      const row = requireOne(
        await client.from('approval_requests').select('*').eq('id', id).maybeSingle(),
      )
      if (!row) throw new Error('Approval request not found')
      return mapApprovalRequest(row)
    },

    /** The 0014 before-delete trigger enforces the approval; its error is surfaced verbatim. */
    async deleteTournamentAsOwner(tournamentId, approvalId) {
      void approvalId
      requireMutation(await client.from('tournaments').delete().eq('id', tournamentId))
    },

    async revokeExpiredStaffAssignments(nowIso) {
      if (!client.rpc) throw new Error('Trusted revoke RPC is unavailable')
      const result = await client.rpc<Row[] | null>('revoke_expired_staff_assignments', {
        p_now: nowIso ?? new Date().toISOString(),
      })
      throwIfError(result.error)
      return (result.data ?? []).map(mapStaffAssignment)
    },

    async findRefereeConflicts(matchId, refereeId) {
      const match = await this.getMatch(matchId)
      if (!match) throw new Error('Match not found')
      const [matches, teams, memberships] = await Promise.all([
        this.getMatches(),
        client.from('teams').select('*'),
        client.from('team_members').select('*'),
      ])
      const teamMembers = group(requireRows(memberships), (row) => String(row.team_id))
      return checkRefereeConflicts({
        match,
        refereeId,
        matches,
        teams: requireRows(teams).map((row) => mapTeam(row, teamMembers.get(String(row.id)) ?? [])),
        teamMemberships: requireRows(memberships).map((row) => ({
          teamId: String(row.team_id),
          playerId: String(row.player_id),
          role: 'member' as const,
        })),
      })
    },

    async getResultSubmissions() {
      const [rows, tournaments] = await Promise.all([
        client.from('result_submissions').select('*').order('submitted_at', { ascending: false }),
        loadTournamentTitles(),
      ])
      return requireRows(rows).map((row) => mapSubmission(row, tournaments))
    },

    async reviewResultSubmission(id, decision, reviewNote) {
      requireMutation(
        await client
          .from('result_submissions')
          .update({ status: decision, review_note: reviewNote })
          .eq('id', id),
      )
      const [row, tournaments] = await Promise.all([
        client.from('result_submissions').select('*').eq('id', id).maybeSingle(),
        loadTournamentTitles(),
      ])
      const found = requireOne(row)
      if (!found) throw new Error('Result submission not found')
      await notifyHandle(found.submitted_by, {
        type: 'result',
        title: 'Result reviewed',
        body: `Your result for ${tournaments.get(String(found.tournament_id))?.title ?? found.tournament_id} was ${decision}.`,
      })
      return mapSubmission(found, tournaments)
    },

    async getDisputes() {
      const [rows, tournaments] = await Promise.all([
        client.from('disputes').select('*').order('created_at', { ascending: false }),
        loadTournamentTitles(),
      ])
      return requireRows(rows).map((row) => mapDispute(row, tournaments))
    },

    async updateDisputeStatus(id: string, status: DisputeStatus, resolutionNote?: string) {
      requireMutation(
        await client
          .from('disputes')
          .update({ status, ...(resolutionNote ? { resolution_note: resolutionNote } : {}) })
          .eq('id', id),
      )
      const [row, tournaments] = await Promise.all([
        client.from('disputes').select('*').eq('id', id).maybeSingle(),
        loadTournamentTitles(),
      ])
      const found = requireOne(row)
      if (!found) throw new Error('Dispute not found')
      if (status === 'resolved' || status === 'dismissed') {
        await notifyHandle(found.opened_by, {
          type: 'dispute',
          title: status === 'resolved' ? 'Dispute resolved' : 'Dispute dismissed',
          body: `Your dispute for ${tournaments.get(String(found.tournament_id))?.title ?? found.tournament_id} was ${status}.`,
        })
      }
      return mapDispute(found, tournaments)
    },

    async createTournamentAsAdmin(input: CreateTournamentInput) {
      const id = uid('t')
      requireMutation(
        await client.from('tournaments').insert({
          id,
          game_id: input.gameId,
          title: input.title,
          description: input.description,
          format: input.format,
          scope: input.scope,
          entry_type: input.entryType,
          entry_fee: input.entryFee,
          prize_pool: input.prizePool,
          currency: 'UGX',
          region: input.region,
          max_participants: input.maxParticipants,
          registration_deadline: input.registrationDeadline,
          start_date: input.startDate,
          end_date: input.endDate,
          status: 'registering',
          check_in_required: input.checkInRequired,
          featured: false,
          rules: [],
          eligibility: [],
          gradient: 'linear-gradient(135deg, #C6FF4A, #35E0FF)',
          cover_pattern: 'grid',
        }),
      )
      const created = await hydratedTournament(id)
      await this.scheduleReminders(id)
      return created
    },

    async updateTournamentStatus(id: string, status: TournamentStatus) {
      requireMutation(await client.from('tournaments').update({ status }).eq('id', id))
      return hydratedTournament(id)
    },

    /**
     * The 0012 trigger compares the client's `version` to the stored version:
     * equal means no intervening edit, and the trigger increments it. Any
     * mismatch raises the exact stale-edit error, which `requireMutation`
     * surfaces verbatim. No RLS bypass or service-role client is involved.
     */
    async updateTournamentAsAdmin(id: string, input: UpdateTournamentInput) {
      const update: Row = { version: input.expectedVersion }
      const fields: Record<string, keyof UpdateTournamentInput> = {
        title: 'title', description: 'description', game_id: 'gameId', format: 'format',
        scope: 'scope', entry_type: 'entryType', entry_fee: 'entryFee', prize_pool: 'prizePool',
        max_participants: 'maxParticipants', region: 'region',
        registration_deadline: 'registrationDeadline', start_date: 'startDate', end_date: 'endDate',
        check_in_required: 'checkInRequired', rules: 'rules', eligibility: 'eligibility',
        featured: 'featured',
      }
      for (const [column, key] of Object.entries(fields)) {
        const value = input[key]
        if (value !== undefined) update[column] = value
      }
      if (input.capacityReductionReason?.trim()) {
        update.capacity_reduction_reason = input.capacityReductionReason.trim()
      }
      requireMutation(await client.from('tournaments').update(update).eq('id', id))
      return hydratedTournament(id)
    },

    async getRegistrations(tournamentId: string) {
      const [rows, legacyRows] = await Promise.all([
        requireRows(await client
          .from('tournament_registration_records')
          .select('*')
          .eq('tournament_id', tournamentId)
          .order('created_at', { ascending: true })),
        requireRows(await client
          .from('tournament_registrations')
          .select('*')
          .eq('tournament_id', tournamentId)),
      ])
      const records = rows.map(mapRegistrationRecord)
      const playersWithRecord = new Set(records.map((row) => String(row.playerId)))
      const legacyRecords = legacyRows
        .filter((row) => !playersWithRecord.has(String(row.player_id)))
        .map(mapLegacyRegistration)
      return sortedBy([...records, ...legacyRecords], (a, b) => a.createdAt.localeCompare(b.createdAt))
    },

    async adminAddRegistration(tournamentId: string, playerId: string, options) {
      const [tournament, records] = await Promise.all([
        hydratedTournament(tournamentId),
        this.getRegistrations(tournamentId),
      ])
      const active = records.filter((row) => ['registered', 'waitlisted'].includes(row.status))
      if (active.some((row) => row.playerId === playerId)) {
        throw new Error('That player is already registered or waitlisted')
      }
      const registeredCount = records.filter((row) => row.status === 'registered').length
      const atCapacity = registeredCount >= tournament.maxParticipants
      const override = Boolean(options?.overrideCapacity && atCapacity)
      if (override) {
        requireMutation(await client.from('tournaments').update({
          max_participants: registeredCount + 1,
        }).eq('id', tournamentId))
      }
      const now = new Date().toISOString()
      const status = atCapacity && !override ? 'waitlisted' : 'registered'
      requireMutation(await client.from('tournament_registration_records').insert({
        id: uid('rr'),
        tournament_id: tournamentId,
        player_id: playerId,
        status,
        created_at: now,
        updated_at: now,
      }))
      // Converge a lingering self-registration into the authoritative table.
      requireMutation(await client.from('tournament_registrations')
        .delete().eq('tournament_id', tournamentId).eq('player_id', playerId))
      await notify({
        playerId,
        type: 'registration',
        title: 'Registration updated by organiser',
        body: `You are ${status} for ${tournament.title}.`,
      })
      return hydratedTournament(tournamentId)
    },

    async adminRemoveRegistration(tournamentId: string, playerId: string, reason: string) {
      if (!reason?.trim()) throw new Error('A removal reason is required.')
      const [tournament, records] = await Promise.all([
        hydratedTournament(tournamentId),
        this.getRegistrations(tournamentId),
      ])
      const record = records.find((row) =>
        row.playerId === playerId && ['registered', 'waitlisted'].includes(row.status))
      if (!record) throw new Error('That player is not actively registered for this tournament')
      const now = new Date().toISOString()
      requireMutation(await client.from('tournament_registration_records').update({
        status: 'removed', reason: reason.trim(), updated_at: now,
      }).eq('id', record.id))
      requireMutation(await client.from('tournament_check_ins')
        .delete().eq('tournament_id', tournamentId).eq('player_id', playerId))
      requireMutation(await client.from('tournament_registrations')
        .delete().eq('tournament_id', tournamentId).eq('player_id', playerId))
      const registeredCount = records.filter((row) => row.status === 'registered').length
      const promoted = registeredCount - 1 < tournament.maxParticipants
        ? records
            .filter((row) => row.status === 'waitlisted')
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]
        : undefined
      if (promoted) {
        requireMutation(await client.from('tournament_registration_records').update({
          status: 'registered', promoted_at: now, updated_at: now,
        }).eq('id', promoted.id))
      }
      await notify({
        playerId,
        type: 'registration',
        title: 'Registration removed',
        body: `Your spot at ${tournament.title} was removed. Reason: ${reason.trim()}`,
      })
      if (promoted) {
        await notify({
          playerId: promoted.playerId,
          type: 'registration',
          title: 'Waitlist promotion',
          body: `You were promoted from the waitlist for ${tournament.title}.`,
        })
      }
      return hydratedTournament(tournamentId)
    },

    /**
     * Promotion is one manager-gated RPC: the server locks the target record,
     * rejects non-waitlisted players and writes the status, timestamp, reason
     * clearance and trusted notification atomically. The publishable-key client
     * never needs a service-role key or an RLS bypass.
     */
    async promoteRegistration(tournamentId: string, playerId: string) {
      if (!client.rpc) throw new Error('Waitlist promotion is not available for this client')
      const result = await client.rpc<string>('promote_registration', {
        p_tournament_id: tournamentId,
        p_player_id: playerId,
      })
      throwIfError(result.error)
      const tournament = await hydratedTournament(tournamentId)
      await notify({
        playerId,
        type: 'registration',
        title: 'Waitlist promotion',
        body: `You were promoted from the waitlist for ${tournament.title}.`,
      })
      return tournament
    },

    async bulkCheckIn(tournamentId: string, playerIds: string[]) {
      const [tournament, registered] = await Promise.all([
        hydratedTournament(tournamentId),
        client.from('tournament_registration_records')
          .select('player_id,status').eq('tournament_id', tournamentId),
      ])
      const existing = new Set(requireRows(registered)
        .filter((row) => row.status === 'registered')
        .map((row) => String(row.player_id)))
      const unique = [...new Set(playerIds)]
      for (const playerId of unique) {
        if (!tournament.registeredPlayerIds.includes(playerId)) {
          throw new Error('Only registered players can be checked in')
        }
        if (existing.has(playerId)) continue
        requireMutation(await client.from('tournament_check_ins').insert({
          tournament_id: tournamentId, player_id: playerId,
        }))
      }
      await this.scheduleReminders(tournamentId)
      return hydratedTournament(tournamentId)
    },

    async exportRegistrationsCsv(tournamentId: string) {
      const [records, checkIns, players] = await Promise.all([
        this.getRegistrations(tournamentId),
        client.from('tournament_check_ins').select('player_id').eq('tournament_id', tournamentId),
        client.from('players').select('id, handle'),
      ])
      const checkedIn = new Set(requireRows(checkIns).map((row) => String(row.player_id)))
      const handles = new Map(requireRows(players).map((row) => [String(row.id), String(row.handle)]))
      return toCsv(records.map((row) => ({
        playerId: row.playerId,
        handle: handles.get(row.playerId) ?? row.playerId,
        status: row.status,
        registeredAt: row.createdAt,
        checkedIn: checkedIn.has(row.playerId) ? 'yes' : 'no',
        reason: row.reason ?? '',
      })), REGISTRATION_CSV_HEADERS)
    },

    async findSchedulingConflicts(input) {
      const tournaments = await loadTournamentRows()
      return findTournamentConflicts(tournaments.map((row) => ({
        ...mapTournament(row, {
          registrations: new Map(), checkIns: new Map(), brackets: new Map(), standings: new Map(),
        }),
      })), input)
    },

    async findMatchConflicts(input) {
      return findParticipantConflicts(await loadMatches(), input)
    },

    async scheduleMatch(matchId: string, scheduledAt: string) {
      if (!Number.isFinite(Date.parse(scheduledAt))) throw new Error('Enter a valid schedule date')
      const match = requireOne(await client.from('matches').select('*').eq('id', matchId).maybeSingle())
      if (!match) throw new Error('Match not found')
      const updatedAt = new Date().toISOString()
      requireMutation(await client.from('matches').update({
        scheduled_at: scheduledAt, updated_at: updatedAt,
      }).eq('id', matchId))
      const updated = mapMatch({ ...match, scheduled_at: scheduledAt, updated_at: updatedAt })
      await syncBrackets([updated])
      await this.scheduleReminders(String(match.tournament_id))
      return updated
    },

    async publishStandings(tournamentId: string, publishedBy: string) {
      const standingsRows = requireRows(await client
        .from('standings').select('*').eq('tournament_id', tournamentId).order('rank', { ascending: true }))
      let standings = sortedBy(standingsRows, (a, b) => number(a.rank) - number(b.rank)).map(mapStanding)
      if (!standings.length) {
        // Mirror the local fallback: a finished event can still publish from
        // completed matches when no stored table was supplied.
        const matches = await loadMatches(tournamentId)
        const tally = new Map<string, { label: string; wins: number; losses: number }>()
        for (const match of matches.filter((item) => item.status === 'completed')) {
          for (const side of [match.a, match.b]) {
            if (!side) continue
            const entry = tally.get(side.id) ?? { label: side.label, wins: 0, losses: 0 }
            entry[match.winnerId === side.id ? 'wins' : 'losses'] += 1
            tally.set(side.id, entry)
          }
        }
        standings = [...tally.entries()]
          .map(([participantId, entry]) => ({ participantId, ...entry, points: entry.wins * 3 }))
          .sort((a, b) => b.wins - a.wins || b.points - a.points)
          .map((entry, index) => ({ ...entry, rank: index + 1 })) as Standing[]
      }
      if (!client.rpc) throw new Error('Standings publication is not available for this client')
      const result = await client.rpc<string>('publish_standings_snapshot', {
        p_tournament_id: tournamentId,
        p_standings: standings,
      })
      throwIfError(result.error)
      const id = String(result.data)
      const stored = await this.getStandingSnapshot(id)
      if (stored) return stored
      return {
        id,
        tournamentId,
        title: (await hydratedTournament(tournamentId)).title,
        publishedAt: new Date().toISOString(),
        publishedBy,
        standings,
        immutable: true,
      }
    },

    async getStandingSnapshot(id: string) {
      const row = requireOne(await client.from('standings_snapshots').select('*').eq('id', id).maybeSingle())
      if (!row) return undefined
      const rows = requireRows(await client.from('standings_snapshot_rows')
        .select('*').eq('snapshot_id', id).order('rank', { ascending: true }))
      return mapStandingSnapshot(row, rows)
    },

    async getStandingSnapshots(tournamentId?: string) {
      let query = client.from('standings_snapshots').select('*')
      if (tournamentId) query = query.eq('tournament_id', tournamentId)
      const rows = requireRows(await query.order('published_at', { ascending: false }))
      return Promise.all(rows.map(async (row) => {
        const snapshotRows = requireRows(await client.from('standings_snapshot_rows')
          .select('*').eq('snapshot_id', String(row.id)).order('rank', { ascending: true }))
        return mapStandingSnapshot(row, snapshotRows)
      }))
    },

    async exportStandingsCsv(snapshotId: string) {
      const snapshot = await this.getStandingSnapshot(snapshotId)
      if (!snapshot) throw new Error('Snapshot not found')
      return toCsv(snapshot.standings.map((row) => ({
        rank: row.rank,
        participantId: row.participantId,
        label: row.label,
        points: row.points,
        wins: row.wins,
        losses: row.losses,
        prize: row.prize ?? '',
      })), STANDINGS_CSV_HEADERS)
    },

    async adminCheckIn(tournamentId: string, playerId: string) {
      requireMutation(
        await client
          .from('tournament_check_ins')
          .insert({ tournament_id: tournamentId, player_id: playerId }),
      )
      const tournament = await hydratedTournament(tournamentId)
      await notify({
        playerId,
        type: 'checkin',
        title: 'Organiser check-in recorded',
        body: `Your spot at ${tournament.title} was confirmed by an organiser.`,
      })
      await this.scheduleReminders(tournamentId)
      return tournament
    },

    /* Matchups and contextual roles. Row-level policies in 0007 are the real
       authorization boundary; these guards keep client mistakes readable. */

    async getMatches(tournamentId) {
      const columns = await isAuthenticated() ? '*' : PUBLIC_MATCH_COLUMNS
      return loadMatches(tournamentId, columns)
    },

    async getMatch(id) {
      const row = requireOne(await client.from('matches').select('*').eq('id', id).maybeSingle())
      return row ? mapMatch(row) : undefined
    },

    async generateMatches(tournamentId) {
      const [tournament, playerRows, teamRows] = await Promise.all([
        hydratedTournament(tournamentId),
        client.from('players').select('*'),
        client.from('teams').select('*'),
      ])
      if (tournament.format !== 'single-elimination') {
        throw new Error('Only single-elimination brackets can be generated')
      }
      const players = requireRows(playerRows)
      const teams = requireRows(teamRows)
      const participants: MatchParticipant[] = tournament.registeredPlayerIds.map((playerId, index) => {
        const player = players.find((item) => item.id === playerId)
        const team = teams.find((item) => item.captain_id === playerId)
        return {
          id: playerId,
          label: tournament.scope === 'team' ? (team?.name ?? player?.handle ?? playerId) : (player?.handle ?? playerId),
          seed: index + 1,
          isTeam: tournament.scope === 'team',
        }
      })
      const matches = advanceWinners(generateSingleElimination({
        tournamentId,
        tournamentTitle: tournament.title,
        gameId: tournament.gameId,
        participants,
        scheduledAt: tournament.startDate,
        matchType: tournament.scope === 'team' ? 'team' : 'solo',
      }))
      requireMutation(await client.from('matches').delete().eq('tournament_id', tournamentId))
      requireMutation(await client.from('bracket_matches').delete().eq('tournament_id', tournamentId))
      requireMutation(await client.from('matches').insert(matches.map(matchRow)))
      await syncBrackets(matches)
      return matches
    },

    async checkInMatch(matchId, participantId) {
      const match = await this.getMatch(matchId)
      if (!match) throw new Error('Match not found')
      if (!canTransition(match, { type: 'check-in', participantId })) {
        throw new Error('Check-in is not available for this participant or match status')
      }
      if (match.a?.id === participantId) match.checkedInA = true
      else match.checkedInB = true
      match.status = 'check-in'
      return writeMatch(match)
    },

    async startMatch(matchId) {
      const match = await this.getMatch(matchId)
      if (!match) throw new Error('Match not found')
      if (!canTransition(match, { type: 'start' })) {
        throw new Error('Both participants must complete check-in before a match can start')
      }
      match.status = 'in-progress'
      return writeMatch(match)
    },

    async submitMatchResult(matchId, input: SubmitMatchResultInput) {
      const match = await this.getMatch(matchId)
      if (!match) throw new Error('Match not found')
      if (!canTransition(match, { type: 'submit-result' })) {
        throw new Error('Results can only be submitted while a match is in progress')
      }
      if (!input.evidence.trim()) throw new Error('Result evidence is required')
      if (!input.submittedBy?.trim()) throw new Error('A signed-in submitter is required')
      if (!Number.isInteger(input.scoreA) || !Number.isInteger(input.scoreB) || input.scoreA < 0 || input.scoreB < 0) {
        throw new Error('Scores must be non-negative whole numbers')
      }
      if (input.scoreA === input.scoreB) throw new Error('A tied result cannot be submitted; resolve the draw first')
      match.scoreA = input.scoreA
      match.scoreB = input.scoreB
      match.resultEvidence = input.evidence.trim()
      match.submittedBy = input.submittedBy
      match.status = 'result-submitted'
      return writeMatch(match)
    },

    async reviewMatchResult(matchId, decision, note, reviewerId) {
      const match = await this.getMatch(matchId)
      if (!match) throw new Error('Match not found')
      const tournamentMatches = await loadMatches(match.tournamentId)
      if (!canTransition(match, { type: 'review' })) throw new Error('Only submitted results can be reviewed')
      if (!note.trim()) throw new Error('Add a review note before deciding')
      if (decision === 'approved' && match.scoreA === match.scoreB) {
        throw new Error('A tied result cannot be approved; escalate it instead')
      }

      const submittedBy = match.submittedBy
      const assignedReferee = match.refereeId ?? reviewerId
      match.refereeId = reviewerId
      match.resultNote = note.trim()
      if (decision === 'rejected') {
        match.status = 'disputed'
        match.winnerId = undefined
      } else {
        match.status = 'completed'
        match.winnerId = (match.scoreA ?? 0) > (match.scoreB ?? 0) ? match.a?.id : match.b?.id
        match.verifiedAt = new Date().toISOString()
      }
      const updated = tournamentMatches.map((item) => (item.id === matchId ? match : item))
      const nextMatches = decision === 'approved' ? advanceWinners(updated) : updated
      for (const item of nextMatches) {
        const before = tournamentMatches.find((candidate) => candidate.id === item.id)
        if (JSON.stringify(before) !== JSON.stringify(item)) await writeMatch(item)
      }
      await syncBrackets(nextMatches)
      if (submittedBy) {
        await notify({
          playerId: submittedBy,
          type: 'result',
          title: 'Result reviewed',
          body: `Your result for ${match.tournamentTitle} was ${decision}.`,
        })
      }
      if (assignedReferee && assignedReferee !== submittedBy) {
        await notify({
          playerId: assignedReferee,
          type: 'result',
          title: 'Result review recorded',
          body: `A result for ${match.tournamentTitle} was ${decision}.`,
        })
      }
      return match
    },

    async assignReferee(matchId, refereeId) {
      const match = await this.getMatch(matchId)
      if (!match) throw new Error('Match not found')
      if (!refereeId.trim()) throw new Error('Select a referee before assigning')
      const conflicts = await this.findRefereeConflicts(matchId, refereeId)
      const reason = conflicts[0]?.reason
      if (reason === 'same-participant') throw new Error('Referee is a participant in this match')
      if (reason === 'same-team') throw new Error('Referee is a member of a competing team')
      if (reason === 'same-tournament-participant') throw new Error('Referee is a participant in this tournament')
      match.refereeId = refereeId
      return writeMatch(match)
    },

    async setMatchStatus(matchId, status: MatchStatus) {
      const match = await this.getMatch(matchId)
      if (!match) throw new Error('Match not found')
      match.status = status
      if (status === 'forfeited' || status === 'cancelled' || status === 'disputed') match.winnerId = undefined
      const updated = await writeMatch(match)
      await syncBrackets([updated])
      return updated
    },

    async getStaffAssignments() {
      if (client.rpc) {
        try {
          const revoked = await client.rpc<Row[] | null>('revoke_expired_staff_assignments', {
            p_now: new Date().toISOString(),
          })
          throwIfError(revoked.error)
        } catch {
          // Best effort only: RBAC filters expired assignments client-side.
        }
      }
      return requireRows(await client.from('staff_assignments').select('*')).map(mapStaffAssignment)
    },

    async setStaffAssignment(input) {
      const tournamentId = input.tournamentId?.trim() || '*'
      const existing = requireRows(
        await client.from('staff_assignments').select('*').eq('user_id', input.userId),
      ).filter((row) => row.role === input.role && (row.tournament_id ?? '*') === tournamentId)
      const assignment: StaffAssignment = {
        ...input,
        ...(tournamentId === '*' ? {} : { tournamentId }),
        createdAt: new Date().toISOString(),
      }
      if (existing.length === 1) {
        requireMutation(await client.from('staff_assignments').update({
          created_at: assignment.createdAt,
          expires_at: assignment.expiresAt ?? null,
        }).eq('id', existing[0].id))
        return assignment
      }
      // Insert before deleting so a rejected insert cannot revoke access.
      requireMutation(await client.from('staff_assignments').insert({
        id: uid('sa'),
        user_id: assignment.userId,
        role: assignment.role,
        tournament_id: tournamentId,
        created_at: assignment.createdAt,
        expires_at: assignment.expiresAt ?? null,
      }))
      for (const row of existing) {
        requireMutation(await client.from('staff_assignments').delete().eq('id', row.id))
      }
      return assignment
    },

    async removeStaffAssignment(userId, role, tournamentId) {
      const rows = requireRows(
        await client.from('staff_assignments').select('*').eq('user_id', userId),
      ).filter((row) => row.role === role && (row.tournament_id ?? '*') === (tournamentId?.trim() || '*'))
      for (const row of rows) {
        requireMutation(await client.from('staff_assignments').delete().eq('id', row.id))
      }
    },

    async getTeamMemberships(): Promise<TeamMembership[]> {
      const [rows, teams] = await Promise.all([
        client.from('team_members').select('*'),
        client.from('teams').select('*'),
      ])
      const captains = new Set(requireRows(teams).map((team) => `${team.id}:${team.captain_id}`))
      return requireRows(rows).map((row) => ({
        teamId: row.team_id,
        playerId: row.player_id,
        role: row.role === 'captain' || captains.has(`${row.team_id}:${row.player_id}`) ? 'captain' : 'member',
      }))
    },

    /* ---------------- Rooms, receipts and reminders ---------------- */

    async getRoomAssignments(scope) {
      let query = client.from('room_assignments').select('*')
      if (scope?.tournamentId) query = query.eq('tournament_id', scope.tournamentId)
      if (scope?.matchId) query = query.eq('match_id', scope.matchId)
      return requireRows(await query).map(mapRoomAssignment)
    },

    async setRoomAssignment(input) {
      await requireRoomManager(input.tournamentId)
      const tournament = requireOne(
        await client.from('tournaments').select('*').eq('id', input.tournamentId).maybeSingle(),
      )
      if (!tournament) throw new Error('Tournament not found')
      if (input.scope === 'match') {
        if (!input.matchId) throw new Error('Select a match for a match-scoped room')
        const match = requireOne(await client.from('matches').select('*').eq('id', input.matchId).maybeSingle())
        if (!match || match.tournament_id !== input.tournamentId) throw new Error('Match not found for this tournament')
      }
      if (Date.parse(input.opensAt) >= Date.parse(input.closesAt)) {
        throw new Error('Room must open before it closes')
      }
      const duplicates = requireRows(await client.from('room_assignments').select('id')
        .eq('tournament_id', input.tournamentId).eq('room_id', input.roomId))
      if (duplicates.some((row) => (row.match_id ?? '') === (input.matchId ?? ''))) {
        throw new Error('That room is already assigned for this scope')
      }
      const id = uid('room')
      const createdAt = new Date().toISOString()
      requireMutation(await client.from('room_assignments').insert({
        id,
        scope: input.scope,
        tournament_id: input.tournamentId,
        ...(input.matchId ? { match_id: input.matchId } : {}),
        room_id: input.roomId,
        ...(input.joinLink ? { join_link: input.joinLink } : {}),
        ...(input.lobbyPasswordRef ? { lobby_password_ref: input.lobbyPasswordRef } : {}),
        opens_at: input.opensAt,
        closes_at: input.closesAt,
        created_at: createdAt,
      }))
      return { ...input, id, createdAt }
    },

    async bulkAssignRooms(input) {
      await requireRoomManager(input.tournamentId)
      const tournament = requireOne(
        await client.from('tournaments').select('*').eq('id', input.tournamentId).maybeSingle(),
      )
      if (!tournament) throw new Error('Tournament not found')
      const matchIds = [...new Set(input.matchIds)]
      if (!matchIds.length) throw new Error('Select at least one match')
      const matches = requireRows(await client.from('matches').select('*').eq('tournament_id', input.tournamentId))
      if (matchIds.some((id) => !matches.some((match) => match.id === id))) {
        throw new Error('Match not found for this tournament')
      }
      if (Date.parse(input.opensAt) >= Date.parse(input.closesAt)) {
        throw new Error('Room must open before it closes')
      }
      const existingRows = requireRows(
        await client.from('room_assignments').select('*').eq('tournament_id', input.tournamentId),
      )
      const desired = matchIds.map((matchId, index) => {
        const roomId = `${input.roomPrefix.trim()}-${index + 1}`
        return {
          scope: 'match' as const,
          tournamentId: input.tournamentId,
          matchId,
          roomId,
          joinLink: input.joinLinkBase ? `${input.joinLinkBase}${roomId}` : undefined,
          opensAt: input.opensAt,
          closesAt: input.closesAt,
        }
      })
      const unchanged = desired.every((item) => existingRows.some((row) =>
        row.scope === 'match' && row.match_id === item.matchId && row.room_id === item.roomId &&
        (row.join_link ?? '') === (item.joinLink ?? '') &&
        row.opens_at === item.opensAt && row.closes_at === item.closesAt,
      ))
      if (unchanged) {
        return desired.map((item) => mapRoomAssignment(existingRows.find((row) =>
          row.scope === 'match' && row.match_id === item.matchId && row.room_id === item.roomId,
        )!))
      }
      const result: RoomAssignment[] = []
      for (const item of desired) {
        const existing = existingRows.find((row) => row.scope === 'match' && row.match_id === item.matchId)
        const columns = {
          room_id: item.roomId,
          join_link: item.joinLink ?? null,
          opens_at: item.opensAt,
          closes_at: item.closesAt,
        }
        if (existing) {
          requireMutation(await client.from('room_assignments').update(columns).eq('id', existing.id))
          result.push({ ...mapRoomAssignment({ ...existing, ...columns }), ...item })
        } else {
          const createdAt = new Date().toISOString()
          const id = uid('room')
          requireMutation(await client.from('room_assignments').insert({
            id,
            ...columns,
            scope: 'match',
            tournament_id: input.tournamentId,
            match_id: item.matchId,
            created_at: createdAt,
          }))
          result.push({ ...item, id, createdAt })
        }
      }
      return result
    },

    async getJoinDetails(input) {
      // RLS and private.can_view_room_details are authoritative. The client
      // hint is never consulted; participant facts come from the session.
      void input.isAdmin
      const [facts, rooms] = await Promise.all([
        roomAccessFacts(input.tournamentId),
        client.from('room_assignments').select('*').eq('tournament_id', input.tournamentId),
      ])
      const visible = requireRows(rooms)
      const room = input.matchId
        ? visible.find((item) => item.scope === 'match' && item.match_id === input.matchId)
          ?? visible.find((item) => item.scope === 'tournament')
        : visible.find((item) => item.scope === 'tournament')
      const hide = (reason: NonNullable<JoinDetails['unavailableReason']>): JoinDetails => ({
        roomId: '',
        joinLink: '',
        opensAt: room?.opens_at ?? '',
        closesAt: room?.closes_at ?? '',
        available: false,
        unavailableReason: reason,
      })
      if (!facts.privileged && !facts.participant) return hide('not-eligible')
      if (!room) return hide('not-assigned')
      const now = Date.now()
      if (now < Date.parse(room.opens_at) || now > Date.parse(room.closes_at)) return hide('outside-window')
      return mapJoinDetails(room)
    },

    async getCheckInReceipt(tournamentId, playerId) {
      const row = requireOne(await client.from('check_in_receipts').select('*')
        .eq('tournament_id', tournamentId).eq('player_id', playerId).maybeSingle())
      return row ? mapCheckInReceipt(row) : undefined
    },

    async getReminderPreferences(playerId) {
      const rows = requireRows(await client.from('reminder_preferences').select('*').eq('player_id', playerId))
      const enabled = new Map(rows.map(mapReminderPreference).map((row) => [row.type, row.enabled]))
      const defaults: ReminderType[] = ['checkin-opens', 'checkin-closes', 'match-start', 'registration-deadline']
      return defaults.map((type) => ({
        playerId,
        type,
        enabled: enabled.get(type) ?? true,
      }))
    },

    async setReminderPreference(playerId, type, enabled) {
      const actor = await actingPlayerId()
      if (actor !== playerId) throw new Error('Preferences can only be changed for the signed-in player')
      const existing = requireRows(
        await client.from('reminder_preferences').select('*').eq('player_id', playerId).eq('type', type),
      )
      if (existing[0]) {
        requireMutation(await client.from('reminder_preferences').update({ enabled }).eq('id', existing[0].id))
      } else {
        requireMutation(await client.from('reminder_preferences').insert({
          id: uid('pref'),
          player_id: playerId,
          type,
          enabled,
          created_at: new Date().toISOString(),
        }))
      }
      return { playerId, type, enabled }
    },

    async scheduleReminders(tournamentId) {
      // The trusted RPC is authoritative. Only injected clients without that
      // seam derive rows locally, which keeps unit tests hermetic.
      if (client.rpc) {
        const result = await client.rpc<Row[] | null>('schedule_tournament_reminders', { p_tournament_id: tournamentId })
        throwIfError(result.error)
        return (result.data ?? []).map(mapScheduledReminder)
      }
      const derived = await buildReminderRows(tournamentId)
      return derived.map(mapScheduledReminder)
    },

    async getDueReminders(nowIso) {
      const now = Date.parse(nowIso ?? new Date().toISOString())
      const rows = requireRows(await client.from('scheduled_reminders').select('*').eq('status', 'pending'))
        .filter((row) => Date.parse(String(row.due_at)) <= now)
      return rows.map(mapScheduledReminder).sort((a, b) => a.dueAt.localeCompare(b.dueAt))
    },

    async markReminderSent(id) {
      if (!client.rpc) throw new Error('Trusted reminder RPC is unavailable')
      const result = await client.rpc<Row | null>('mark_scheduled_reminder_sent', { p_id: id })
      throwIfError(result.error)
      const row = requireOne({ data: result.data ?? null, error: null })
      if (!row) throw new Error('Reminder not found')
      return mapScheduledReminder(row)
    },

    async isHandleAvailable(handle, excludePlayerId) {
      const wanted = normaliseHandle(handle ?? '')
      if (!isValidHandle(wanted)) return false
      const exclude = excludePlayerId ?? await actingPlayerId()
      const exact = requireRows(await client.from('players').select('id,handle').eq('handle', wanted))
      const catalogue = requireRows(await client.from('players').select('id,handle'))
      const taken = [...exact, ...catalogue].some((row) =>
        row.id !== exclude && normaliseHandle(String(row.handle)) === wanted,
      )
      return !taken && !wanted.startsWith('deleted-')
    },

    async getVerificationRequests(status) {
      let query = client.from('verification_requests').select('*')
      if (status) query = query.eq('status', status)
      const rows = requireRows(await query.order('submitted_at', { ascending: false }))
      return rows.map(mapVerificationRequest)
    },

    async submitVerificationRequest(playerId, proofNote) {
      const note = proofNote.trim()
      if (!note) throw new Error('Add a proof reference before submitting')
      if (await actingPlayerId() !== playerId) {
        throw new Error('Verification requests can only be submitted for your own player')
      }
      const pending = requireRows(await client.from('verification_requests').select('id')
        .eq('player_id', playerId).eq('status', 'pending'))
      if (pending.length > 0) throw new Error('A verification request is already pending')

      const id = uid('vr')
      requireMutation(await client.from('verification_requests').insert({
        id,
        player_id: playerId,
        proof_note: note,
        status: 'pending',
        submitted_at: new Date().toISOString(),
        reviewed_at: null,
        review_note: null,
        reviewer_id: null,
      }))
      const row = requireOne(await client.from('verification_requests').select('*').eq('id', id).maybeSingle())
      if (!row) throw new Error('Verification request not found')
      // Audit and player notification are written by trusted triggers in 0016.
      return mapVerificationRequest(row)
    },

    async reviewVerificationRequest(id, decision, reviewNote, reviewerId) {
      const note = reviewNote.trim()
      if (!note) throw new Error('Add a review note before deciding')
      const current = requireOne(await client.from('verification_requests').select('*').eq('id', id).maybeSingle())
      if (!current) throw new Error('Verification request not found')
      if (current.status !== 'pending') throw new Error('Only pending requests can be reviewed')
      if (await actingPlayerId() !== reviewerId) {
        throw new Error('Reviewer must be the signed-in organiser')
      }

      requireAffectedRows(await client.from('verification_requests').update({
        status: decision,
        reviewed_at: new Date().toISOString(),
        review_note: note,
        reviewer_id: reviewerId,
      }).eq('id', id).select('id'), 'Only an organiser can review verification requests')
      const row = requireOne(await client.from('verification_requests').select('*').eq('id', id).maybeSingle())
      if (!row) throw new Error('Verification request not found')
      return mapVerificationRequest(row)
    },

    async exportOwnData(playerId, format) {
      const [player, teams, notifications, matches, tournaments, requests] = await Promise.all([
        this.getPlayer(playerId),
        this.getTeams(),
        this.getNotifications(),
        this.getMatches(),
        this.getTournaments(),
        client.from('verification_requests').select('*').eq('player_id', playerId),
      ])
      if (!player) throw new Error('Player not found')
      const { deletedAt: _deletedAt, ...visiblePlayer } = player
      const data = {
        player: visiblePlayer,
        teams: teams.filter((team) => team.memberIds.includes(playerId) || team.captainId === playerId),
        registrations: tournaments
          .filter((event) => event.registeredPlayerIds.includes(playerId))
          .map((event) => ({ tournamentId: event.id, status: 'registered' })),
        checkedIn: tournaments
          .filter((event) => event.checkedInPlayerIds.includes(playerId))
          .map((event) => event.id),
        notifications: notifications.filter((item) =>
          !(item as AppNotification & { playerId?: string }).playerId ||
          (item as AppNotification & { playerId?: string }).playerId === playerId,
        ),
        matches: matches.filter((match) =>
          match.a?.id === playerId || match.b?.id === playerId || match.submittedBy === playerId,
        ),
        verificationRequests: requireRows(requests).filter((row) => row.player_id === playerId)
          .map(mapVerificationRequest),
      }
      return format === 'csv' ? ownDataCsv(data) : JSON.stringify(data, null, 2)
    },

    async requestAccountDeletion(playerId, confirmation) {
      if (confirmation !== 'DELETE') throw new Error('Type DELETE to confirm')
      requireAffectedRows(await client.from('players').update({ deleted_at: new Date().toISOString() })
        .eq('id', playerId).select('id'), 'You cannot delete this account')
      // The 0017 trigger anonymises the player row, removes player_game_ids,
      // clears notification text and writes the audit from NEW. The auth user
      // row is deliberately retained; no privileged Auth admin call exists.
    },

    async getOnboardingProgress(playerId) {
      const row = requireOne(await client.from('onboarding_progress').select('*').eq('player_id', playerId).maybeSingle())
      if (row) return mapOnboardingProgress(row)

      const [player, teams, tournaments] = await Promise.all([
        this.getPlayer(playerId), this.getTeams(), this.getTournaments(),
      ])
      return {
        playerId,
        profileCompleted: Boolean(player?.displayName.trim() && player.bio.trim()),
        teamJoined: Boolean(player?.teamIds.length || teams.some((team) => team.memberIds.includes(playerId))),
        tournamentEntered: tournaments.some((event) => event.registeredPlayerIds.includes(playerId)),
        checkedIn: tournaments.some((event) => event.checkedInPlayerIds.includes(playerId)),
        updatedAt: new Date().toISOString(),
      }
    },

    async setOnboardingStep(playerId, step, done) {
      const current = await this.getOnboardingProgress(playerId)
      const next: OnboardingProgress = {
        ...current,
        [step]: done,
        updatedAt: new Date().toISOString(),
      }
      const payload = {
        player_id: playerId,
        profile_completed: next.profileCompleted,
        team_joined: next.teamJoined,
        tournament_entered: next.tournamentEntered,
        checked_in: next.checkedIn,
        updated_at: next.updatedAt,
      }
      const existing = requireRows(await client.from('onboarding_progress').select('player_id').eq('player_id', playerId))
      if (existing[0]) {
        requireMutation(await client.from('onboarding_progress').update(payload).eq('player_id', playerId))
      } else {
        requireMutation(await client.from('onboarding_progress').insert(payload))
      }
      return next
    },
  }
}

export const supabaseRepository: Repository = createSupabaseRepository(asClient(supabase))
