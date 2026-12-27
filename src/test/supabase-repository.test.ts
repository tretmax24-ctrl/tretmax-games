import { describe, expect, it } from 'vitest'
import {
  asClient,
  createSupabaseRepository,
  mapCheckInReceipt,
  mapApprovalRequest,
  mapGame,
  mapJoinDetails,
  mapPlayer,
  mapRefereeConflict,
  mapRegistrationRecord,
  mapReminderPreference,
  mapRoomAssignment,
  mapSchedulingConflict,
  mapScheduledReminder,
  mapStandingSnapshot,
  mapTournament,
  mapVerificationRequest,
  mapOnboardingProgress,
  type RepositoryClient,
} from '@/data/supabaseRepository'

type Row = Record<string, any>
type Tables = Record<string, Row[]>

interface Filter {
  column: string
  value: unknown
  op: 'eq' | 'gte'
}

interface Operation {
  table: string
  op: 'select' | 'insert' | 'update' | 'delete' | 'upsert'
  columns?: string
  values?: Row | Row[]
  ids?: string[]
}

interface RpcCall {
  name: string
  args?: Row
}

class FakeQuery {
  private filters: Filter[] = []
  private ordering?: { column: string; ascending: boolean }
  private pendingUpdate?: Row
  private returnRows = false

  constructor(
    private readonly tables: Tables,
    private readonly table: string,
    private mode: 'read' | 'insert' | 'update' | 'delete' | 'upsert',
    private readonly log?: Operation[],
    payload?: Row | Row[],
  ) {
    if (!tables[table]) tables[table] = []
    if (mode === 'insert' && payload) {
      const rows = Array.isArray(payload) ? payload : [payload]
      const defaults: Record<string, Row> = {
        tournament_registrations: { registered_at: new Date().toISOString() },
        tournament_check_ins: { checked_in_at: new Date().toISOString() },
      }
      tables[table].push(...rows.map((row) => ({ ...(defaults[table] ?? {}), ...row })))
      this.log?.push({ table, op: 'insert', values: rows })
    }
    if (mode === 'update') this.pendingUpdate = payload as Row
  }

  select(columns?: string) {
    this.returnRows = true
    this.log?.push({ table: this.table, op: 'select', columns })
    return this
  }

  eq(column: string, value: unknown) {
    this.filters.push({ column, value, op: 'eq' })
    const last = [...(this.log ?? [])].reverse().find((entry) => entry.table === this.table)
    if (last) last.ids = [...(last.ids ?? []), value as string]
    return this
  }

  gte(column: string, value: unknown) {
    this.filters.push({ column, value, op: 'gte' })
    return this
  }

  order(column: string, options?: { ascending?: boolean }) {
    this.ordering = { column, ascending: options?.ascending ?? true }
    return this
  }

  maybeSingle() {
    return Promise.resolve({ data: this.matchingRows()[0] ?? null, error: null })
  }

  insert(values: Row | Row[]) {
    const rows = Array.isArray(values) ? values : [values]
    this.tables[this.table].push(...rows)
    this.log?.push({ table: this.table, op: 'insert', values: rows })
    return this
  }

  upsert(values: Row | Row[]) {
    const rows = Array.isArray(values) ? values : [values]
    for (const row of rows) {
      const existing = this.tables[this.table].find((item) => item.id === row.id)
      if (existing) Object.assign(existing, row)
      else this.tables[this.table].push({ ...row })
    }
    this.mode = 'upsert'
    this.log?.push({ table: this.table, op: 'upsert', values: rows })
    return this
  }

  update(values: Row) {
    this.mode = 'update'
    this.pendingUpdate = values
    this.log?.push({ table: this.table, op: 'update', values, ids: this.filters.map((filter) => filter.value as string) })
    return this
  }

  delete() {
    this.mode = 'delete'
    this.log?.push({ table: this.table, op: 'delete', ids: this.filters.map((filter) => filter.value as string) })
    return this
  }

  private matchingRows() {
    let rows = [...this.tables[this.table]]
    for (const filter of this.filters) {
      rows = rows.filter((row) =>
        filter.op === 'eq'
          ? row[filter.column] === filter.value
          : String(row[filter.column]) >= String(filter.value),
      )
    }
    if (this.ordering) {
      const { column, ascending } = this.ordering
      rows.sort((a, b) => (ascending ? 1 : -1) * (String(a[column]).localeCompare(String(b[column]))))
    }
    return rows
  }

  private result() {
    if (this.mode === 'update' && this.pendingUpdate) {
      const matched = this.matchingRows()
      for (const row of matched) Object.assign(row, this.pendingUpdate)
      return { data: this.returnRows ? matched : null, error: null }
    }
    if (this.mode === 'delete') {
      const doomed = new Set(this.matchingRows())
      this.tables[this.table] = this.tables[this.table].filter((row) => !doomed.has(row))
      return { data: null, error: null }
    }
    if (this.mode === 'upsert') return { data: null, error: null }
    if (this.returnRows || this.mode === 'read') return { data: this.matchingRows(), error: null }
    return { data: null, error: null }
  }

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: any) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve(this.result()).then(onfulfilled, onrejected)
  }
}

function fakeClient(
  tables: Tables,
  options: {
    userId?: string | null
    log?: Operation[]
    rpc?: (name: string, args?: Row) => { data: any; error?: { message: string } | null }
    rpcLog?: RpcCall[]
  } = {},
): RepositoryClient {
  return {
    from: (table: string) => new FakeQuery(tables, table, 'read', options.log) as unknown as RepositoryClient['from'] extends (
      ...args: any[]
    ) => infer R
      ? R
      : never,
    auth: {
      getUser: async () => ({
        data: options.userId === null ? null : { id: options.userId ?? 'user-1' },
        error: null,
      }),
    },
    rpc: async <T,>(name: string, args?: Row) => {
      options.rpcLog?.push({ name, args })
      const result = options.rpc?.(name, args) ?? { data: null, error: null }
      return { data: result.data as T, error: result.error ?? null }
    },
  }
}

const gameRow = (overrides: Row = {}): Row => ({
  id: 'codm',
  name: 'Call of Duty: Mobile',
  short_name: 'CODM',
  tagline: 'Drop in.',
  description: 'Description',
  genre: 'FPS',
  scope: 'both',
  platforms: ['iOS'],
  player_id_label: 'UID',
  icon: 'crosshair',
  formats: ['battle-royale'],
  gradient: 'gradient',
  accent: '#fff',
  accent_soft: 'rgba(255,255,255,.1)',
  rules: ['Fair play'],
  stat_labels: ['K/D', 'Wins', 'Headshots'],
  active_tournaments: 3,
  total_players: 12,
  ...overrides,
})

const testTournamentRow = (overrides: Row = {}): Row => ({
  id: 't_kraken',
  game_id: 'codm',
  title: 'Kraken',
  description: 'Desc',
  format: 'single-elimination',
  scope: 'solo',
  entry_type: 'free',
  entry_fee: 0,
  prize_pool: 100,
  currency: 'UGX',
  region: 'Uganda',
  max_participants: 8,
  registration_deadline: '2026-12-01T00:00:00Z',
  start_date: '2026-12-02T00:00:00Z',
  end_date: '2026-12-03T00:00:00Z',
  status: 'registering',
  check_in_required: true,
  featured: false,
  rules: [],
  eligibility: [],
  gradient: 'gradient',
  cover_pattern: 'grid',
  ...overrides,
})

describe('Supabase repository mapping', () => {
  it('loads public tournaments without reading private registration records for signed-out visitors', async () => {
    const tables: Tables = {
      tournaments: [testTournamentRow()],
      tournament_registrations: [],
    }
    const operations: Operation[] = []
    const repository = createSupabaseRepository(fakeClient(tables, { userId: null, log: operations }))

    const tournaments = await repository.getTournaments()

    expect(tournaments).toHaveLength(1)
    expect(tournaments[0].currentParticipants).toBe(0)
    expect(operations.some((operation) => operation.table === 'tournament_registration_records')).toBe(false)
  })

  it('maps catalogue rows using view-derived counters', () => {
    const game = mapGame(gameRow({ active_tournaments: 4, total_players: 27 }))

    expect(game.activeTournaments).toBe(4)
    expect(game.totalPlayers).toBe(27)
    expect(game.statLabels).toEqual(['K/D', 'Wins', 'Headshots'])
  })

  it('maps nested player rows without trusting fixture counters', () => {
    const player = mapPlayer(
      {
        id: 'p_you',
        handle: 'KampalaKid',
        display_name: 'Brian',
        avatar_gradient: 'gradient',
        country: 'Uganda',
        city: 'Kampala',
        joined_at: '2025-01-01',
        bio: 'Bio',
        verified: true,
        main_game: 'codm',
      },
      {
        stats: new Map([
          [
            'p_you',
            { wins: 3, losses: 1, tournaments: 4, earnings: 500, win_rate: 75.0, rank_points: 1200 },
          ],
        ]),
        gameIds: new Map([['p_you', [{ game_id: 'codm', identifier: 'UID 1' }]]]),
        achievementLinks: new Map([['p_you', [{ achievement_id: 'a_first', unlocked_at: '2025-02-01' }]]]),
        achievements: new Map([['a_first', { id: 'a_first', title: 'First Blood', description: 'Win one', icon: 'swords', rarity: 'common' }]]),
        teams: new Map([['p_you', [{ team_id: 't_phantom' }]]]),
      },
    )

    expect(player.stats.winRate).toBe(75)
    expect(player.gameIds).toEqual([{ gameId: 'codm', identifier: 'UID 1' }])
    expect(player.achievements[0].unlockedAt).toBe('2025-02-01')
    expect(player.teamIds).toEqual(['t_phantom'])
  })

  it('derives tournament participant counts from registration rows', () => {
    const tournament = mapTournament(
      {
        id: 't_kraken',
        game_id: 'codm',
        title: 'Kraken',
        description: 'Desc',
        format: 'single-elimination',
        scope: 'solo',
        entry_type: 'free',
        entry_fee: 0,
        prize_pool: 100,
        currency: 'UGX',
        region: 'Uganda',
        max_participants: 8,
        registration_deadline: '2026-12-01T00:00:00Z',
        start_date: '2026-12-02T00:00:00Z',
        end_date: '2026-12-03T00:00:00Z',
        status: 'registering',
        check_in_required: true,
        featured: true,
        rules: [],
        eligibility: [],
        gradient: 'gradient',
        cover_pattern: 'grid',
      },
      {
        registrations: new Map([
          [
            't_kraken',
            [
              { player_id: 'p_2', registered_at: '2026-11-01T10:00:00Z' },
              { player_id: 'p_you', registered_at: '2026-11-02T10:00:00Z' },
            ],
          ],
        ]),
        checkIns: new Map([['t_kraken', [{ player_id: 'p_you', checked_in_at: '2026-11-03T10:00:00Z' }]]]),
        brackets: new Map(),
        standings: new Map(),
      },
    )

    expect(tournament.currentParticipants).toBe(2)
    expect(tournament.registeredPlayerIds).toEqual(['p_2', 'p_you'])
    expect(tournament.checkedInPlayerIds).toEqual(['p_you'])
  })

  it('reads games from the derived view and derives admin metrics from rows', async () => {
    const now = new Date().toISOString()
    const tables: Tables = {
      game_summaries: [gameRow()],
      players: [{ id: 'p_1' }, { id: 'p_2' }],
      tournaments: [{ id: 't_1', status: 'registering' }, { id: 't_2', status: 'live' }, { id: 't_3', status: 'completed' }],
      result_submissions: [
        { id: 'rs_1', status: 'pending', submitted_at: now },
        { id: 'rs_2', status: 'pending', submitted_at: now },
        { id: 'rs_3', status: 'approved', submitted_at: now, reviewed_at: now },
        { id: 'rs_4', status: 'rejected', submitted_at: now, reviewed_at: now },
      ],
      disputes: [
        { id: 'd_1', status: 'open' },
        { id: 'd_2', status: 'resolved' },
      ],
      tournament_registrations: [{ registered_at: now }],
      tournament_check_ins: [{ checked_in_at: now }],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    const games = await repository.getGames()
    const metrics = await repository.getAdminMetrics()

    expect(games[0].activeTournaments).toBe(3)
    expect(metrics.totalPlayers).toBe(2)
    expect(metrics.activeTournaments).toBe(2)
    expect(metrics.pendingResults).toBe(2)
    expect(metrics.openDisputes).toBe(1)
    expect(metrics.registrationsToday).toBe(1)
    expect(metrics.checkedInToday).toBe(1)
    expect(metrics.resolutionRate).toBe(50)
    expect(metrics.avgReviewMinutes).toBe(0)
  })

  it('adds a registration and returns a tournament with a real participant count', async () => {
    const tournamentRow = {
      id: 't_kraken',
      game_id: 'codm',
      title: 'Kraken',
      description: 'Desc',
      format: 'single-elimination',
      scope: 'solo',
      entry_type: 'free',
      entry_fee: 0,
      prize_pool: 100,
      currency: 'UGX',
      region: 'Uganda',
      max_participants: 8,
      registration_deadline: '2026-12-01T00:00:00Z',
      start_date: '2026-12-02T00:00:00Z',
      end_date: '2026-12-03T00:00:00Z',
      status: 'registering',
      check_in_required: true,
      featured: true,
      rules: [],
      eligibility: [],
      gradient: 'gradient',
      cover_pattern: 'grid',
    }
    const tables: Tables = {
      tournaments: [tournamentRow],
      tournament_registrations: [{ tournament_id: 't_kraken', player_id: 'p_2', registered_at: '2026-11-01T10:00:00Z' }],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    const updated = await repository.registerForTournament('t_kraken', 'p_you')

    expect(tables.tournament_registrations).toHaveLength(2)
    expect(updated.currentParticipants).toBe(2)
    expect(new Set(updated.registeredPlayerIds)).toEqual(new Set(['p_2', 'p_you']))
  })

  it('promotes a waitlisted player through the manager-gated RPC', async () => {
    const tables: Tables = {
      tournaments: [{
        id: 't_kraken', game_id: 'codm', title: 'Kraken', description: 'Desc',
        format: 'single-elimination', scope: 'solo', entry_type: 'free', entry_fee: 0,
        prize_pool: 100, currency: 'UGX', region: 'Uganda', max_participants: 8,
        registration_deadline: '2026-12-01T00:00:00Z', start_date: '2026-12-02T00:00:00Z',
        end_date: '2026-12-03T00:00:00Z', status: 'registering', check_in_required: true,
        featured: false, rules: [], eligibility: [], gradient: 'gradient', cover_pattern: 'grid',
      }],
      tournament_registration_records: [{
        id: 'rr_8', tournament_id: 't_kraken', player_id: 'p_8', status: 'waitlisted',
        created_at: '2026-11-20T10:00:00Z', updated_at: '2026-11-20T10:00:00Z',
      }],
    }
    const rpcLog: RpcCall[] = []
    const repository = createSupabaseRepository(fakeClient(tables, { rpcLog }))

    const updated = await repository.promoteRegistration('t_kraken', 'p_8')

    expect(rpcLog).toEqual([{
      name: 'promote_registration',
      args: { p_tournament_id: 't_kraken', p_player_id: 'p_8' },
    }])
    expect(updated.id).toBe('t_kraken')
  })

  it('marks all notifications read for the authenticated user only', async () => {
    const tables: Tables = {
      notifications: [
        { id: 'n_1', user_id: 'user-1', read: false },
        { id: 'n_2', user_id: 'user-2', read: false },
      ],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    await repository.markAllNotificationsRead()

    expect(tables.notifications[0].read).toBe(true)
    expect(tables.notifications[1].read).toBe(false)
  })

  it('reads generated matches with lifecycle fields and tournament scope', async () => {
    const tables: Tables = {
      matches: [
        {
          id: 't_1_m1_0',
          tournament_id: 't_1',
          tournament_title: 'Cup',
          game_id: 'codm',
          round: 1,
          position: 0,
          a_id: 'p_1',
          a_label: 'Ace',
          a_seed: 1,
          b_id: 'p_2',
          b_label: 'Nova',
          b_seed: 2,
          match_type: 'solo',
          scheduled_at: '2026-12-01T10:00:00Z',
          status: 'result-submitted',
          score_a: 2,
          score_b: 1,
          submitted_by: 'p_1',
          result_evidence: 'scoreboard.png',
        },
        { ...{ id: 't_2_m1_0', tournament_id: 't_2' } },
      ],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    const matches = await repository.getMatches('t_1')

    expect(matches).toHaveLength(1)
    expect(matches[0]).toMatchObject({
      id: 't_1_m1_0',
      status: 'result-submitted',
      scoreA: 2,
      scoreB: 1,
      resultEvidence: 'scoreboard.png',
      a: { id: 'p_1', label: 'Ace', seed: 1 },
    })
  })

  it('reviews only the affected tournament without deleting unrelated bracket rows', async () => {
    const submitted = (id: string, tournamentId: string, round = 1, position = 0): Row => ({
      id,
      tournament_id: tournamentId,
      tournament_title: 'Cup',
      game_id: 'codm',
      round,
      position,
      a_id: 'p_1',
      a_label: 'Ace',
      a_seed: 1,
      a_is_team: false,
      b_id: 'p_2',
      b_label: 'Nova',
      b_seed: 2,
      b_is_team: false,
      match_type: 'solo',
      scheduled_at: '2026-12-01T10:00:00Z',
      status: 'result-submitted',
      score_a: 2,
      score_b: 1,
      result_evidence: 'scoreboard.png',
      submitted_by: 'p_1',
      updated_at: 'old',
    })
    const tables: Tables = {
      matches: [
        submitted('m1', 't_1'),
        submitted('m1_next', 't_1', 2),
        submitted('m2', 't_2'),
      ],
      bracket_matches: [
        { id: 'm1', tournament_id: 't_1', round: 1, position: 0, status: 'scheduled' },
        { id: 'm1_next', tournament_id: 't_1', round: 2, position: 0, status: 'scheduled' },
        { id: 'm2', tournament_id: 't_2', round: 1, position: 0, status: 'scheduled' },
      ],
    }
    const log: Operation[] = []
    const repository = createSupabaseRepository(fakeClient(tables, { log }))

    await repository.reviewMatchResult('m1', 'approved', 'Evidence checked', 'p_referee')

    expect(tables.matches.find((row) => row.id === 'm2')?.status).toBe('result-submitted')
    expect(log.filter((entry) => entry.table === 'matches' && entry.op === 'update'
      && (entry.values as Row).id === 'm2')).toHaveLength(0)
    expect(log.some((entry) => entry.table === 'bracket_matches' && entry.op === 'delete')).toBe(false)
    expect(tables.bracket_matches.map((row) => row.id)).toEqual(expect.arrayContaining(['m1', 'm1_next', 'm2']))
  })

  it('keeps the full bracket and clears stale winners on a single status change', async () => {
    const rows: Tables = {
      matches: [
        {
          id: 'm1', tournament_id: 't_1', tournament_title: 'Cup', game_id: 'codm',
          round: 1, position: 0, a_id: 'p_1', a_label: 'Ace', b_id: 'p_2', b_label: 'Nova',
          match_type: 'solo', scheduled_at: '2026-12-01T10:00:00Z', status: 'completed',
          score_a: 2, score_b: 1, winner_id: 'p_1', updated_at: 'old',
        },
      ],
      bracket_matches: [
        { id: 'm1', tournament_id: 't_1', round: 1, position: 0, status: 'completed' },
        { id: 'm2', tournament_id: 't_1', round: 2, position: 0, status: 'scheduled' },
      ],
    }
    const repository = createSupabaseRepository(fakeClient(rows))

    await repository.setMatchStatus('m1', 'disputed')

    expect(rows.matches[0].winner_id).toBeNull()
    expect(rows.bracket_matches.map((row) => row.id)).toEqual(expect.arrayContaining(['m1', 'm2']))
  })

  it('does not request private result fields for anonymous bracket readers', async () => {
    const log: Operation[] = []
    const repository = createSupabaseRepository(fakeClient({ matches: [] }, { userId: null, log }))

    await repository.getMatches('t_1')

    const select = log.find((entry) => entry.table === 'matches' && entry.op === 'select')
    expect(select?.columns).toBeTruthy()
    expect(select?.columns).not.toBe('*')
    expect(select?.columns).not.toContain('result_evidence')
    expect(select?.columns).not.toContain('review_note')
  })

  it('removes only the matching scoped staff assignment', async () => {
    const tables: Tables = {
      staff_assignments: [
        { id: 'sa_1', user_id: 'user-1', role: 'match_referee', tournament_id: 't_1', created_at: 'old' },
        { id: 'sa_2', user_id: 'user-1', role: 'match_referee', tournament_id: 't_2', created_at: 'old' },
      ],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    await repository.removeStaffAssignment('user-1', 'match_referee', 't_1')

    expect(tables.staff_assignments.map((row) => row.id)).toEqual(['sa_2'])
  })

  it('normalizes the real Supabase auth response for repository reads', async () => {
    const client = asClient({
      from: () => { throw new Error('not used') },
      auth: {
        getUser: async () => ({ data: { user: { id: 'user-1', email: 'user@example.com' } }, error: null }),
      },
    } as any)

    const result = await client.auth.getUser()

    expect(result.data).toEqual({ id: 'user-1', email: 'user@example.com' })
    expect(result.error).toBeNull()
  })

  it('replaces a staff assignment without leaving a stale global role behind', async () => {
    const tables: Tables = {
      staff_assignments: [
        { id: 'sa_old', user_id: 'user-1', role: 'match_referee', tournament_id: '*', created_at: '2026-01-01T00:00:00Z' },
      ],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    const assignment = await repository.setStaffAssignment({ userId: 'user-1', role: 'match_referee' })

    expect(tables.staff_assignments).toHaveLength(1)
    expect(tables.staff_assignments[0]).toMatchObject({
      user_id: 'user-1',
      role: 'match_referee',
      tournament_id: '*',
    })
    expect(assignment.tournamentId).toBeUndefined()
    expect(assignment.createdAt).toBeTruthy()
  })

  it('maps room, receipt and reminder rows from snake_case', () => {
    const room = mapRoomAssignment({
      id: 'room_1', scope: 'match', tournament_id: 't_kraken', match_id: 'm_1_0',
      room_id: 'ARENA-1', join_link: 'https://rooms.local/ARENA-1', lobby_password_ref: 'pw_ref',
      opens_at: '2026-11-24T08:00:00Z', closes_at: '2026-11-24T10:00:00Z',
      created_at: '2026-11-24T07:00:00Z',
    })
    const receipt = mapCheckInReceipt({
      id: 'rcpt_1', tournament_id: 't_kraken', player_id: 'p_you',
      code: 'TMX-kraken-you-ABC123', issued_at: '2026-11-24T08:30:00Z', expires_at: null,
    })
    const preference = mapReminderPreference({ player_id: 'p_you', type: 'match-start', enabled: 0 })
    const reminder = mapScheduledReminder({
      id: 'rem_1', type: 'match-start', tournament_id: 't_kraken', match_id: 'm_1_0',
      player_id: 'p_you', due_at: '2026-11-24T09:00:00Z', status: 'pending',
      created_at: '2026-11-24T07:00:00Z',
    })

    expect(room).toMatchObject({
      id: 'room_1', scope: 'match', tournamentId: 't_kraken', matchId: 'm_1_0',
      roomId: 'ARENA-1', joinLink: 'https://rooms.local/ARENA-1', lobbyPasswordRef: 'pw_ref',
      opensAt: '2026-11-24T08:00:00Z', closesAt: '2026-11-24T10:00:00Z',
      createdAt: '2026-11-24T07:00:00Z',
    })
    expect(receipt).toEqual({
      id: 'rcpt_1', tournamentId: 't_kraken', playerId: 'p_you',
      code: 'TMX-kraken-you-ABC123', issuedAt: '2026-11-24T08:30:00Z',
    })
    expect(preference).toEqual({ playerId: 'p_you', type: 'match-start', enabled: false })
    expect(reminder).toEqual({
      id: 'rem_1', type: 'match-start', tournamentId: 't_kraken', matchId: 'm_1_0',
      playerId: 'p_you', dueAt: '2026-11-24T09:00:00Z', status: 'pending',
      createdAt: '2026-11-24T07:00:00Z',
    })
    expect(mapJoinDetails({
      room_id: 'ARENA-1', join_link: null,
      opens_at: '2026-11-24T08:00:00Z', closes_at: '2026-11-24T10:00:00Z',
    })).toEqual({
      roomId: 'ARENA-1', joinLink: '', opensAt: '2026-11-24T08:00:00Z',
      closesAt: '2026-11-24T10:00:00Z', available: true,
    })
    expect(mapJoinDetails(undefined)).toEqual({
      roomId: '', joinLink: '', opensAt: '', closesAt: '',
      available: false, unavailableReason: 'not-assigned',
    })
  })

  it('writes room rows through the RLS-protected select/insert path', async () => {
    const now = Date.now()
    const tables: Tables = {
      user_roles: [{ user_id: 'user-1', role: 'admin' }],
      tournaments: [{ id: 't_kraken', title: 'Kraken' }],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    const room = await repository.setRoomAssignment({
      scope: 'tournament', tournamentId: 't_kraken', roomId: 'ARENA-2',
      opensAt: new Date(now - 60_000).toISOString(), closesAt: new Date(now + 60_000).toISOString(),
    })

    expect(tables.room_assignments).toHaveLength(1)
    expect(tables.room_assignments[0]).toMatchObject({
      scope: 'tournament', tournament_id: 't_kraken', room_id: 'ARENA-2',
    })
    expect(room.roomId).toBe('ARENA-2')
    expect((await repository.getRoomAssignments({ tournamentId: 't_kraken' }))[0].id).toBe(room.id)
  })

  it('ignores an isAdmin hint when the signed-in viewer has no trusted access', async () => {
    const now = Date.now()
    const tables: Tables = {
      profiles: [{ user_id: 'user-1', player_id: 'p_viewer' }],
      room_assignments: [{
        id: 'room_1', scope: 'tournament', tournament_id: 't_kraken', room_id: 'ARENA-1',
        join_link: 'https://rooms.local/ARENA-1',
        opens_at: new Date(now - 60_000).toISOString(),
        closes_at: new Date(now + 60_000).toISOString(),
        created_at: new Date(now - 120_000).toISOString(),
      }],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    const details = await repository.getJoinDetails({ tournamentId: 't_kraken', playerId: 'p_viewer', isAdmin: true })

    expect(details).toMatchObject({ roomId: '', joinLink: '', available: false, unavailableReason: 'not-eligible' })
    expect(tables.room_assignments[0].room_id).toBe('ARENA-1')
  })

  it('returns room details to a registered player inside the window', async () => {
    const now = Date.now()
    const tables: Tables = {
      profiles: [{ user_id: 'user-1', player_id: 'p_you' }],
      tournament_registrations: [{ tournament_id: 't_kraken', player_id: 'p_you' }],
      room_assignments: [{
        id: 'room_1', scope: 'tournament', tournament_id: 't_kraken', room_id: 'ARENA-1',
        join_link: 'https://rooms.local/ARENA-1',
        opens_at: new Date(now - 60_000).toISOString(),
        closes_at: new Date(now + 60_000).toISOString(),
        created_at: new Date(now - 120_000).toISOString(),
      }],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    const details = await repository.getJoinDetails({ tournamentId: 't_kraken', playerId: 'p_you', isAdmin: true })

    expect(details).toMatchObject({ roomId: 'ARENA-1', joinLink: 'https://rooms.local/ARENA-1', available: true })
  })

  it('reads receipts and defaults reminder preferences to enabled', async () => {
    const tables: Tables = {
      check_in_receipts: [{
        id: 'rcpt_1', tournament_id: 't_kraken', player_id: 'p_you',
        code: 'TMX-kraken-you-ABC123', issued_at: '2026-11-24T08:30:00Z',
      }],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    expect((await repository.getCheckInReceipt('t_kraken', 'p_you'))?.code).toBe('TMX-kraken-you-ABC123')
    expect(await repository.getCheckInReceipt('t_kraken', 'p_other')).toBeUndefined()
    expect(await repository.getReminderPreferences('p_you')).toEqual([
      { playerId: 'p_you', type: 'checkin-opens', enabled: true },
      { playerId: 'p_you', type: 'checkin-closes', enabled: true },
      { playerId: 'p_you', type: 'match-start', enabled: true },
      { playerId: 'p_you', type: 'registration-deadline', enabled: true },
    ])
  })

  it('binds preference writes to the signed-in player', async () => {
    const tables: Tables = {
      profiles: [{ user_id: 'user-1', player_id: 'p_you' }],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    await expect(repository.setReminderPreference('p_other', 'match-start', false))
      .rejects.toThrow('Preferences can only be changed for the signed-in player')
    expect(tables.reminder_preferences).toBeUndefined()

    const saved = await repository.setReminderPreference('p_you', 'match-start', false)
    expect(saved).toEqual({ playerId: 'p_you', type: 'match-start', enabled: false })
    expect(tables.reminder_preferences[0]).toMatchObject({ player_id: 'p_you', type: 'match-start', enabled: false })
  })

  it('schedules reminders through unqualified trusted RPC names', async () => {
    const rpcLog: RpcCall[] = []
    const reminderRows: Row[] = [{
      id: 'rem_1', type: 'checkin-opens', tournament_id: 't_kraken', player_id: 'p_you',
      due_at: '2026-11-24T08:00:00Z', status: 'pending', created_at: '2026-11-24T07:00:00Z',
    }]
    const repository = createSupabaseRepository(fakeClient({}, {
      rpcLog,
      rpc: (name) => ({ data: name === 'schedule_tournament_reminders' ? reminderRows : null }),
    }))

    const reminders = await repository.scheduleReminders('t_kraken')

    expect(rpcLog).toEqual([{ name: 'schedule_tournament_reminders', args: { p_tournament_id: 't_kraken' } }])
    expect(reminders[0]).toMatchObject({ id: 'rem_1', type: 'checkin-opens', tournamentId: 't_kraken' })
  })

  it('derives due rows locally when the trusted RPC is unavailable', async () => {
    const tables: Tables = {
      tournaments: [{
        id: 't_kraken', registration_deadline: '2026-11-25T18:00:00Z',
        start_date: '2026-11-26T10:00:00Z',
      }],
      tournament_registrations: [{ tournament_id: 't_kraken', player_id: 'p_you' }],
      matches: [{ id: 'm_1_0', tournament_id: 't_kraken', scheduled_at: '2026-11-26T10:00:00Z' }],
      reminder_preferences: [{ player_id: 'p_you', type: 'match-start', enabled: false }],
    }
    const client = fakeClient(tables)
    delete client.rpc
    const repository = createSupabaseRepository(client)

    const reminders = await repository.scheduleReminders('t_kraken')

    expect(reminders.map((row) => row.type).sort()).toEqual([
      'checkin-closes', 'checkin-opens', 'registration-deadline',
    ])
    expect(tables.scheduled_reminders).toBeUndefined()
  })

  it('filters due reminders, sorts them and marks them sent via trusted RPC', async () => {
    const rpcLog: RpcCall[] = []
    const tables: Tables = {
      scheduled_reminders: [
        { id: 'rem_late', type: 'match-start', tournament_id: 't_kraken', player_id: 'p_you', due_at: '2026-12-01T10:00:00Z', status: 'pending' },
        { id: 'rem_early', type: 'checkin-opens', tournament_id: 't_kraken', player_id: 'p_you', due_at: '2026-11-24T08:00:00Z', status: 'pending' },
        { id: 'rem_sent', type: 'checkin-closes', tournament_id: 't_kraken', player_id: 'p_you', due_at: '2026-11-24T07:00:00Z', status: 'sent' },
      ],
    }
    const repository = createSupabaseRepository(fakeClient(tables, {
      rpcLog,
      rpc: (name) => ({
        data: name === 'mark_scheduled_reminder_sent'
          ? { id: 'rem_early', type: 'checkin-opens', tournament_id: 't_kraken', player_id: 'p_you', due_at: '2026-11-24T08:00:00Z', status: 'sent', created_at: '2026-11-24T07:00:00Z' }
          : null,
      }),
    }))

    const due = await repository.getDueReminders('2026-11-24T09:00:00Z')
    expect(due.map((row) => row.id)).toEqual(['rem_early'])

    const sent = await repository.markReminderSent('rem_early')
    expect(sent.status).toBe('sent')
    expect(rpcLog).toEqual([{ name: 'mark_scheduled_reminder_sent', args: { p_id: 'rem_early' } }])
  })

  it('maps event-operation rows including immutable snapshot prize text', () => {
    expect(mapRegistrationRecord({
      id: 'rr_1', tournament_id: 't_kraken', player_id: 'p_you', status: 'waitlisted',
      reason: 'Event full', created_at: '2026-11-20T10:00:00Z', updated_at: '2026-11-21T10:00:00Z',
      promoted_at: null,
    })).toMatchObject({
      id: 'rr_1', tournamentId: 't_kraken', playerId: 'p_you', status: 'waitlisted',
      reason: 'Event full', createdAt: '2026-11-20T10:00:00Z',
    })
    expect(mapSchedulingConflict({
      id: 'm_2', kind: 'match', a_ref: 'm_1', b_ref: 'm_2', label: 'Ace vs Nova',
      starts_at: '2026-11-23T10:30:00Z', ends_at: '2026-11-23T12:00:00Z',
    })).toMatchObject({ id: 'm_2', kind: 'match', label: 'Ace vs Nova' })

    const snapshot = mapStandingSnapshot(
      {
        id: 'snap_1', tournament_id: 't_kraken', title: 'Kraken',
        published_at: '2026-11-24T10:00:00Z', published_by: 'Operations Admin',
      },
      [
        {
          rank: 1, participant_id: 'p_you', label: 'KampalaKid', points: 12,
          wins: 4, losses: 0, prize: 'UGX 500,000',
        },
      ],
    )
    expect(snapshot).toMatchObject({
      id: 'snap_1', title: 'Kraken', publishedBy: 'Operations Admin', immutable: true,
    })
    expect(snapshot.standings[0].prize).toBe('UGX 500,000')
  })

  it('sends the optimistic-lock version and capacity reason through the publishable client', async () => {
    const log: Operation[] = []
    const tables: Tables = {
      tournaments: [{
        id: 't_kraken', game_id: 'codm', title: 'Kraken', description: 'Desc',
        format: 'single-elimination', scope: 'solo', entry_type: 'free', entry_fee: 0,
        prize_pool: 100, currency: 'UGX', region: 'Uganda', max_participants: 8,
        registration_deadline: '2026-12-01T00:00:00Z', start_date: '2026-12-02T00:00:00Z',
        end_date: '2026-12-03T00:00:00Z', status: 'registering', check_in_required: true,
        featured: false, rules: [], eligibility: [], gradient: 'gradient', cover_pattern: 'grid',
        version: 3, updated_at: '2026-11-01T00:00:00Z',
      }],
    }
    const repository = createSupabaseRepository(fakeClient(tables, { log }))

    const updated = await repository.updateTournamentAsAdmin('t_kraken', {
      expectedVersion: 3,
      title: 'Kraken Finals',
      maxParticipants: 4,
      capacityReductionReason: 'Fewer slots',
    })

    const write = log.find((entry) => entry.table === 'tournaments' && entry.op === 'update')
    expect(write?.values).toMatchObject({
      version: 3,
      title: 'Kraken Finals',
      max_participants: 4,
      capacity_reduction_reason: 'Fewer slots',
    })
    expect(updated.version).toBe(3)
  })

  it('reads registration status from the authoritative 0012 table', async () => {
    const tables: Tables = {
      tournament_registration_records: [
        {
          id: 'rr_1', tournament_id: 't_kraken', player_id: 'p_you', status: 'registered',
          created_at: '2026-11-20T10:00:00Z', updated_at: '2026-11-20T10:00:00Z',
        },
        {
          id: 'rr_2', tournament_id: 't_kraken', player_id: 'p_8', status: 'waitlisted',
          created_at: '2026-11-21T10:00:00Z', updated_at: '2026-11-21T10:00:00Z',
        },
      ],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    const records = await repository.getRegistrations('t_kraken')

    expect(records.map((row) => row.status)).toEqual(['registered', 'waitlisted'])
    expect(records[1]).toMatchObject({ id: 'rr_2', playerId: 'p_8' })
  })

  it('shows self-registered players in the admin registration list', async () => {
    const tables: Tables = { tournaments: [testTournamentRow()] }
    const repository = createSupabaseRepository(fakeClient(tables))

    await repository.registerForTournament('t_kraken', 'p_self')
    const records = await repository.getRegistrations('t_kraken')

    const registeredAt = tables.tournament_registrations[0].registered_at
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({
      id: 'legacy:t_kraken:p_self',
      tournamentId: 't_kraken',
      playerId: 'p_self',
      status: 'registered',
      createdAt: registeredAt,
      updatedAt: registeredAt,
    })
  })

  it('blocks an admin add when the player already self-registered in the legacy table', async () => {
    const tables: Tables = {
      tournaments: [testTournamentRow()],
      tournament_registrations: [
        { tournament_id: 't_kraken', player_id: 'p_self', registered_at: '2026-11-20T10:00:00Z' },
      ],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    await expect(repository.adminAddRegistration('t_kraken', 'p_self', undefined))
      .rejects.toThrow('already registered or waitlisted')
  })

  it('deletes the legacy self-registration row when an admin removes the player', async () => {
    const tables: Tables = {
      tournaments: [testTournamentRow()],
      tournament_registration_records: [{
        id: 'rr_1', tournament_id: 't_kraken', player_id: 'p_self', status: 'registered',
        created_at: '2026-11-20T10:00:00Z', updated_at: '2026-11-20T10:00:00Z',
      }],
      tournament_registrations: [
        { tournament_id: 't_kraken', player_id: 'p_self', registered_at: '2026-11-20T10:00:00Z' },
      ],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    await repository.adminRemoveRegistration('t_kraken', 'p_self', 'Conduct')

    expect(tables.tournament_registration_records[0].status).toBe('removed')
    expect(tables.tournament_registrations).toEqual([])
  })

  it('does not resurrect a removed player from a lingering legacy row', async () => {
    const tables: Tables = {
      tournament_registration_records: [{
        id: 'rr_1', tournament_id: 't_kraken', player_id: 'p_gone', status: 'removed', reason: 'Conduct',
        created_at: '2026-11-20T10:00:00Z', updated_at: '2026-11-21T10:00:00Z',
      }],
      tournament_registrations: [
        { tournament_id: 't_kraken', player_id: 'p_gone', registered_at: '2026-11-20T10:00:00Z' },
      ],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    const records = await repository.getRegistrations('t_kraken')

    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({ id: 'rr_1', playerId: 'p_gone', status: 'removed' })
  })

  it('orders combined registration sources by creation time', async () => {
    const tables: Tables = {
      tournament_registration_records: [{
        id: 'rr_1', tournament_id: 't_kraken', player_id: 'p_record', status: 'registered',
        created_at: '2026-11-22T10:00:00Z', updated_at: '2026-11-22T10:00:00Z',
      }],
      tournament_registrations: [
        { tournament_id: 't_kraken', player_id: 'p_legacy', registered_at: '2026-11-20T10:00:00Z' },
      ],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    const records = await repository.getRegistrations('t_kraken')

    expect(records.map((row) => row.playerId)).toEqual(['p_legacy', 'p_record'])
  })

  it('surfaces publication RPC errors verbatim', async () => {
    const rpcLog: RpcCall[] = []
    const message = 'Standings already published for this tournament'
    const tables: Tables = {
      standings: [{ tournament_id: 't_kraken', rank: 1, participant_id: 'p_you', label: 'KampalaKid', points: 1 }],
    }
    const repository = createSupabaseRepository(fakeClient(tables, {
      rpcLog,
      rpc: () => ({ data: null, error: { message } }),
    }))

    await expect(repository.publishStandings('t_kraken', 'Operations Admin'))
      .rejects.toThrow(message)

    expect(rpcLog).toEqual([{
      name: 'publish_standings_snapshot',
      args: {
        p_tournament_id: 't_kraken',
        p_standings: [{ rank: 1, participantId: 'p_you', label: 'KampalaKid', points: 1, wins: 0, losses: 0 }],
      },
    }])
  })

  it('syncs the public bracket time when a match is rescheduled', async () => {
    const tables: Tables = {
      matches: [{
        id: 'm_1', tournament_id: 't_kraken', tournament_title: 'Kraken', game_id: 'codm',
        round: 1, position: 0,
        a_id: 'p_6', a_label: 'Nova', a_seed: 1,
        b_id: 'p_10', b_label: 'Vortex', b_seed: 2,
        match_type: 'solo', scheduled_at: '2026-12-01T10:00:00Z', status: 'scheduled',
        updated_at: 'old',
      }],
      bracket_matches: [{
        id: 'm_1', tournament_id: 't_kraken', round: 1, position: 0,
        a_id: 'p_6', a_label: 'Nova', a_seed: 1,
        b_id: 'p_10', b_label: 'Vortex', b_seed: 2,
        status: 'scheduled', scheduled_at: '2026-12-01T10:00:00Z',
      }],
    }
    const log: Operation[] = []
    const repository = createSupabaseRepository(fakeClient(tables, { log }))

    const match = await repository.scheduleMatch('m_1', '2026-12-01T11:30:00Z')

    expect(match.scheduledAt).toBe('2026-12-01T11:30:00Z')
    expect(tables.bracket_matches[0].scheduled_at).toBe('2026-12-01T11:30:00Z')
    expect(log.some((entry) => entry.table === 'bracket_matches' && entry.op === 'upsert')).toBe(true)
  })

  it('exports registration headers for an empty Supabase event', async () => {
    const repository = createSupabaseRepository(fakeClient({}))

    expect(await repository.exportRegistrationsCsv('t_empty'))
      .toBe('playerId,handle,status,registeredAt,checkedIn,reason\r\n')
  })

  it('only decides Supabase approval requests that are still pending', async () => {
    const tables: Tables = {
      approval_requests: [{
        id: 'apr_decided', action: 'tournament-deletion', target_ref: 't_kraken',
        detail: 'Already decided', requested_by: 'p_you', created_at: '2026-11-24T08:00:00Z',
        status: 'approved', decided_by: 'p_owner', decided_at: '2026-11-24T09:00:00Z', decision_note: 'Done',
      }],
    }
    const repository = createSupabaseRepository(fakeClient(tables))
    const log: Operation[] = []
    const logged = createSupabaseRepository(fakeClient(tables, { log }))

    await expect(repository.decideApprovalRequest('apr_decided', 'rejected', 'Retry', 'p_owner'))
      .rejects.toThrow('Approval request not found or already decided')
    await expect(logged.decideApprovalRequest('apr_decided', 'rejected', 'Retry', 'p_owner'))
      .rejects.toThrow('Approval request not found or already decided')
    expect(log.some((entry) => entry.op === 'update' && entry.table === 'approval_requests')).toBe(true)
  })

  it('maps governance approval and referee-conflict rows from snake_case', () => {
    expect(mapApprovalRequest({
      id: 'apr_1', action: 'tournament-deletion', target_ref: 't_kraken', detail: 'Volt Kraken Clash',
      requested_by: 'p_you', created_at: '2026-11-24T08:00:00Z', status: 'approved',
      decided_by: 'p_owner', decided_at: '2026-11-24T09:00:00Z', decision_note: 'Confirmed',
    })).toEqual({
      id: 'apr_1', action: 'tournament-deletion', targetRef: 't_kraken', detail: 'Volt Kraken Clash',
      requestedBy: 'p_you', createdAt: '2026-11-24T08:00:00Z', status: 'approved',
      decidedBy: 'p_owner', decidedAt: '2026-11-24T09:00:00Z', decisionNote: 'Confirmed',
    })
    expect(mapRefereeConflict({
      match_id: 'm_gov', referee_id: 'p_you', reason: 'same-participant',
    })).toEqual({ matchId: 'm_gov', refereeId: 'p_you', reason: 'same-participant' })
  })

  it('revokes expired roles through the granted RPC and surfaces RPC failures', async () => {
    const rpcLog: RpcCall[] = []
    const revokedRow: Row = {
      id: 'sa_1', user_id: 'p_temp', role: 'match_referee',
      expires_at: '2020-01-01T00:00:00Z', created_at: '2019-01-01T00:00:00Z',
    }
    const tables: Tables = { staff_assignments: [{ ...revokedRow }] }
    const repository = createSupabaseRepository(fakeClient(tables, {
      rpcLog,
      rpc: (name, args) => {
        if (name !== 'revoke_expired_staff_assignments') throw new Error(`unexpected RPC: ${name}`)
        tables.staff_assignments = tables.staff_assignments.filter(
          (row) => Date.parse(String(row.expires_at)) > Date.parse(String(args?.p_now)),
        )
        return { data: [revokedRow] }
      },
    }))

    const revoked = await repository.revokeExpiredStaffAssignments('2026-11-24T00:00:00Z')

    expect(rpcLog).toEqual([{
      name: 'revoke_expired_staff_assignments',
      args: { p_now: '2026-11-24T00:00:00Z' },
    }])
    expect(revoked).toMatchObject([{
      userId: 'p_temp', role: 'match_referee', expiresAt: '2020-01-01T00:00:00Z',
    }])
    expect(tables.staff_assignments).toHaveLength(0)

    const failing = createSupabaseRepository(fakeClient({}, {
      rpc: () => ({ data: null, error: { message: 'permission denied for schema private' } }),
    }))
    await expect(failing.revokeExpiredStaffAssignments())
      .rejects.toThrow('permission denied for schema private')
  })
})

describe('Supabase staff assignment reads', () => {
  const staffRow = (id: string, userId: string, expiresAt?: string): Row => ({
    id,
    user_id: userId,
    role: 'match_referee',
    tournament_id: '*',
    created_at: '2026-01-01T00:00:00.000Z',
    ...(expiresAt ? { expires_at: expiresAt } : {}),
  })

  it('revokes expired assignments before reading staff assignments', async () => {
    const expired = staffRow('sa_exp', 'p_exp', '2000-01-01T00:00:00.000Z')
    const tables: Tables = {
      staff_assignments: [{ ...expired }, staffRow('sa_perm', 'p_perm')],
    }
    const rpcLog: RpcCall[] = []
    const repository = createSupabaseRepository(fakeClient(tables, {
      rpcLog,
      rpc: (name) => {
        if (name !== 'revoke_expired_staff_assignments') throw new Error(`unexpected RPC: ${name}`)
        tables.staff_assignments = tables.staff_assignments.filter((row) => row.id !== expired.id)
        return { data: [] }
      },
    }))

    const assignments = await repository.getStaffAssignments()

    expect(rpcLog).toEqual([{
      name: 'revoke_expired_staff_assignments',
      args: { p_now: expect.any(String) },
    }])
    expect(assignments.map((item) => item.userId)).toEqual(['p_perm'])
  })

  it('returns staff assignments when the revoke RPC is unavailable', async () => {
    const tables: Tables = { staff_assignments: [staffRow('sa_1', 'p_perm')] }
    const client = fakeClient(tables)
    delete client.rpc
    const repository = createSupabaseRepository(client)

    await expect(repository.getStaffAssignments()).resolves.toEqual([{
      userId: 'p_perm', role: 'match_referee', createdAt: '2026-01-01T00:00:00.000Z',
    }])
  })

  it('returns staff assignments when the revoke RPC throws', async () => {
    const tables: Tables = { staff_assignments: [staffRow('sa_1', 'p_perm')] }
    const repository = createSupabaseRepository(fakeClient(tables, {
      rpc: () => { throw new Error('rpc unavailable') },
    }))

    await expect(repository.getStaffAssignments()).resolves.toEqual([{
      userId: 'p_perm', role: 'match_referee', createdAt: '2026-01-01T00:00:00.000Z',
    }])
  })

  it('returns staff assignments when the revoke RPC reports an error', async () => {
    const tables: Tables = { staff_assignments: [staffRow('sa_1', 'p_perm')] }
    const repository = createSupabaseRepository(fakeClient(tables, {
      rpc: () => ({ data: null, error: { message: 'permission denied' } }),
    }))

    await expect(repository.getStaffAssignments()).resolves.toEqual([{
      userId: 'p_perm', role: 'match_referee', createdAt: '2026-01-01T00:00:00.000Z',
    }])
  })
})

describe('Task 9 account settings seam', () => {
  const playerRow = (overrides: Row = {}): Row => ({
    id: 'p_you',
    handle: 'KampalaKid',
    display_name: 'Brian',
    avatar_gradient: 'gradient',
    country: 'Uganda',
    city: 'Kampala',
    joined_at: '2025-01-01',
    bio: 'Bio',
    verified: false,
    main_game: 'codm',
    profile_visibility: 'friends',
    hide_stats: true,
    hide_from_search: false,
    social_links: [{ label: 'Stream', url: 'https://example.com/you' }],
    ...overrides,
  })

  it('maps verification and onboarding rows with snake_case columns', () => {
    expect(mapVerificationRequest({
      id: 'vr_1', player_id: 'p_you', proof_note: 'Ref 42', status: 'approved',
      submitted_at: '2026-11-20T10:00:00Z', reviewed_at: '2026-11-21T10:00:00Z',
      review_note: 'Checked', reviewer_id: 'p_owner',
    })).toEqual({
      id: 'vr_1', playerId: 'p_you', proofNote: 'Ref 42', status: 'approved',
      submittedAt: '2026-11-20T10:00:00Z', reviewedAt: '2026-11-21T10:00:00Z',
      reviewNote: 'Checked', reviewerId: 'p_owner',
    })

    expect(mapOnboardingProgress({
      player_id: 'p_you', profile_completed: true, team_joined: false,
      tournament_entered: true, checked_in: false, updated_at: '2026-11-24T09:00:00Z',
    })).toEqual({
      playerId: 'p_you', profileCompleted: true, teamJoined: false,
      tournamentEntered: true, checkedIn: false, updatedAt: '2026-11-24T09:00:00Z',
    })
  })

  it('maps privacy columns and client-only social links without an avatar column', () => {
    expect(mapPlayer(playerRow(), {
      stats: new Map(), gameIds: new Map(), achievementLinks: new Map(), achievements: new Map(), teams: new Map(),
    })).toMatchObject({
      privacy: { profileVisibility: 'friends', hideStats: true, hideFromSearch: false },
      socialLinks: [{ label: 'Stream', url: 'https://example.com/you' }],
    })
  })

  it('checks handles case-insensitively through an equality filter', async () => {
    const log: Operation[] = []
    const tables: Tables = {
      profiles: [{ user_id: 'user-1', player_id: 'p_you' }],
      players: [playerRow(), playerRow({ id: 'p_2', handle: 'TheCueMaster' })],
    }
    const repository = createSupabaseRepository(fakeClient(tables, { log }))

    expect(await repository.isHandleAvailable('thecuemaster')).toBe(false)
    expect(log.some((op) => op.table === 'players' && op.ids?.includes('thecuemaster'))).toBe(true)
    expect(await repository.isHandleAvailable('KAMPALAKID')).toBe(true)
    expect(await repository.isHandleAvailable('deleted-p2')).toBe(false)
    expect(await repository.isHandleAvailable('bad!')).toBe(false)
  })

  it('reads verification requests and onboarding through scoped filters', async () => {
    const log: Operation[] = []
    const tables: Tables = {
      verification_requests: [{
        id: 'vr_1', player_id: 'p_you', proof_note: 'Ref 42', status: 'pending',
        submitted_at: '2026-11-20T10:00:00Z',
      }],
      onboarding_progress: [{
        player_id: 'p_you', profile_completed: true, team_joined: true,
        tournament_entered: true, checked_in: true, updated_at: '2026-11-24T09:00:00Z',
      }],
    }
    const repository = createSupabaseRepository(fakeClient(tables, { log }))

    expect(await repository.getVerificationRequests('pending')).toMatchObject([
      { id: 'vr_1', status: 'pending' },
    ])
    expect(log.some((op) => op.table === 'verification_requests' && op.ids?.includes('pending'))).toBe(true)
    expect(await repository.getOnboardingProgress('p_you')).toMatchObject({
      playerId: 'p_you', profileCompleted: true, checkedIn: true,
    })
    expect(log.some((op) => op.table === 'onboarding_progress' && op.ids?.includes('p_you'))).toBe(true)
  })

  it('submits and reviews verification without cross-player writes', async () => {
    const log: Operation[] = []
    const tables: Tables = {
      profiles: [
        { user_id: 'user-1', player_id: 'p_owner' },
        { user_id: 'user-2', player_id: 'p_you' },
      ],
      players: [playerRow({ id: 'p_you' }), playerRow({ id: 'p_owner', handle: 'Owner' })],
      verification_requests: [],
      notifications: [],
    }
    const submitter = createSupabaseRepository(fakeClient(tables, { log, userId: 'user-2' }))

    await expect(submitter.submitVerificationRequest('p_owner', 'Ref')).rejects.toThrow('your own')
    await expect(submitter.submitVerificationRequest('p_you', '  ')).rejects.toThrow('proof reference')
    const submitted = await submitter.submitVerificationRequest('p_you', 'Student STD-42')
    expect(submitted).toMatchObject({ playerId: 'p_you', proofNote: 'Student STD-42', status: 'pending' })
    expect(log.some((op) => op.table === 'verification_requests' && op.op === 'insert')).toBe(true)

    await expect(submitter.submitVerificationRequest('p_you', 'Again')).rejects
      .toThrow('A verification request is already pending')

    const reviewer = createSupabaseRepository(fakeClient(tables, { log, userId: 'user-1' }))
    await expect(reviewer.reviewVerificationRequest(submitted.id, 'approved', '  ', 'p_owner'))
      .rejects.toThrow('review note')
    const decided = await reviewer.reviewVerificationRequest(submitted.id, 'approved', 'Confirmed', 'p_owner')
    expect(decided).toMatchObject({ status: 'approved', reviewNote: 'Confirmed', reviewerId: 'p_owner' })
    expect(log.some((op) => op.table === 'verification_requests' && op.op === 'update'
      && op.ids?.includes(submitted.id))).toBe(true)
  })

  it('deletes only the caller player row and exports only their own rows', async () => {
    const log: Operation[] = []
    const tables: Tables = {
      profiles: [
        { user_id: 'user-1', player_id: 'p_you' },
        { user_id: 'user-2', player_id: 'p_2' },
      ],
      players: [playerRow({ id: 'p_you' }), playerRow({ id: 'p_2', handle: 'NinjaWanjiku' })],
      verification_requests: [
        { id: 'vr_1', player_id: 'p_you', proof_note: 'Mine', status: 'pending', submitted_at: '2026-11-20T10:00:00Z' },
        { id: 'vr_2', player_id: 'p_2', proof_note: 'Other proof', status: 'pending', submitted_at: '2026-11-20T10:00:00Z' },
      ],
      tournament_registrations: [
        { tournament_id: 't_kraken', player_id: 'p_you', registered_at: '2026-11-20T10:00:00Z' },
        { tournament_id: 't_kraken', player_id: 'p_2', registered_at: '2026-11-20T10:00:00Z' },
      ],
      tournaments: [{
        id: 't_kraken', game_id: 'codm', title: 'Volt Kraken Clash', description: '',
        format: 'solo', scope: 'solo', entry_type: 'free', entry_fee: 0, prize_pool: 0,
        currency: 'UGX', region: 'UG', max_participants: 8, registration_deadline: '2026-11-30T10:00:00Z',
        start_date: '2026-12-01T10:00:00Z', end_date: '2026-12-01T14:00:00Z', status: 'registering',
        check_in_required: true, featured: true, rules: [], eligibility: [], gradient: 'g',
        cover_pattern: 'p', version: 1, updated_at: '2026-11-20T10:00:00Z',
      }],
    }
    const repository = createSupabaseRepository(fakeClient(tables, { log, userId: 'user-1' }))

    const exported = JSON.parse(await repository.exportOwnData('p_you', 'json'))
    expect(exported.player.id).toBe('p_you')
    expect(exported.registrations).toHaveLength(1)
    expect(exported.verificationRequests).toHaveLength(1)
    expect(JSON.stringify(exported)).not.toContain('Other proof')

    await expect(repository.requestAccountDeletion('p_you', 'delete')).rejects.toThrow('Type DELETE')
    await repository.requestAccountDeletion('p_you', 'DELETE')
    expect(log.some((op) => op.table === 'players' && op.op === 'update'
      && op.ids?.includes('p_you') && !Array.isArray(op.values) && op.values?.deleted_at)).toBe(true)
    expect(log.some((op) => op.table === 'profiles')).toBe(false)
  })

  it('persists explicit onboarding steps for the scoped player', async () => {
    const tables: Tables = { onboarding_progress: [] }
    const repository = createSupabaseRepository(fakeClient(tables, { userId: 'user-1' }))

    const updated = await repository.setOnboardingStep('p_you', 'checkedIn', true)

    expect(updated).toMatchObject({ playerId: 'p_you', checkedIn: true })
    expect(tables.onboarding_progress[0]).toMatchObject({ player_id: 'p_you', checked_in: true })
  })
})
