import type { Repository } from './repository'
import { supabase } from '@/lib/supabase'
import { uid } from '@/lib/utils'
import type {
  ActivityItem,
  Achievement,
  AdminMetrics,
  AdminTrendPoint,
  AppNotification,
  AuditEntry,
  BracketMatch,
  CreateTournamentInput,
  Dispute,
  DisputeStatus,
  Game,
  LeaderboardEntry,
  Player,
  PlayerStats,
  ResultSubmission,
  Standing,
  Team,
  Tournament,
  TournamentFilters,
  TournamentStatus,
} from '@/types'

type Row = Record<string, any>

interface QueryError {
  message: string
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
  update(values: Row): UpdateBuilder<T>
  delete(): DeleteBuilder
}

interface WriteBuilder<T> extends PromiseLike<QueryResult<null>> {
  select(columns?: string): SelectBuilder<T>
}

interface UpdateBuilder<T> extends WriteBuilder<T> {
  eq(column: string, value: unknown): UpdateBuilder<T>
}

interface DeleteBuilder extends PromiseLike<QueryResult<null>> {
  eq(column: string, value: unknown): DeleteBuilder
}

export interface RepositoryClient {
  from(table: string): SelectBuilder<any>
  auth: {
    getUser(): PromiseLike<QueryResult<{ id: string; email?: string } | null>>
  }
}

const unconfiguredClient = {
  from: () => {
    throw new Error('Supabase client is not configured')
  },
  auth: {
    getUser: async () => ({ data: null, error: { message: 'Supabase client is not configured' } }),
  },
} as unknown as RepositoryClient

const asClient = (client: typeof supabase): RepositoryClient =>
  (client ?? unconfiguredClient) as unknown as RepositoryClient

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

export const mapStanding = (row: Row): Standing => ({
  rank: number(row.rank),
  participantId: row.participant_id,
  label: row.label,
  points: number(row.points),
  wins: number(row.wins),
  losses: number(row.losses),
  ...(formatPrize(row.prize_amount, row.prize_currency)
    ? { prize: formatPrize(row.prize_amount, row.prize_currency) }
    : {}),
})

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

  return {
    id: row.id,
    handle: row.handle,
    displayName: row.display_name,
    avatarGradient: row.avatar_gradient,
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
  }
}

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
  }
}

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
    const [registrations, checkIns, brackets, standings] = await Promise.all([
      client.from('tournament_registrations').select('*'),
      client.from('tournament_check_ins').select('*'),
      client.from('bracket_matches').select('*'),
      client.from('standings').select('*'),
    ])

    return {
      registrations: group(requireRows(registrations), (row) => row.tournament_id),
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
      if (patch.handle !== undefined) columns.handle = patch.handle
      if (patch.displayName !== undefined) columns.display_name = patch.displayName
      if (patch.bio !== undefined) columns.bio = patch.bio
      if (patch.city !== undefined) columns.city = patch.city
      if (patch.country !== undefined) columns.country = patch.country
      if (patch.avatarGradient !== undefined) columns.avatar_gradient = patch.avatarGradient
      if (patch.mainGame !== undefined) columns.main_game = patch.mainGame
      if (patch.verified !== undefined) columns.verified = patch.verified

      if (Object.keys(columns).length > 0) {
        requireMutation(await client.from('players').update(columns).eq('id', id))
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
      return created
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
      return rows.map(
        (row): AppNotification => ({
          id: row.id,
          type: row.type,
          title: row.title,
          body: row.body,
          createdAt: row.created_at,
          read: Boolean(row.read),
        }),
      )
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
      return hydratedTournament(id)
    },

    async updateTournamentStatus(id: string, status: TournamentStatus) {
      requireMutation(await client.from('tournaments').update({ status }).eq('id', id))
      return hydratedTournament(id)
    },

    async adminCheckIn(tournamentId: string, playerId: string) {
      requireMutation(
        await client
          .from('tournament_check_ins')
          .insert({ tournament_id: tournamentId, player_id: playerId }),
      )
      return hydratedTournament(tournamentId)
    },
  }
}

export const supabaseRepository: Repository = createSupabaseRepository(asClient(supabase))
