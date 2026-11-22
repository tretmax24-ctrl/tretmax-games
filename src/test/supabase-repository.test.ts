import { describe, expect, it } from 'vitest'
import {
  asClient,
  createSupabaseRepository,
  mapGame,
  mapPlayer,
  mapTournament,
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
      for (const row of this.matchingRows()) Object.assign(row, this.pendingUpdate)
      return { data: null, error: null }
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
  options: { userId?: string | null; log?: Operation[] } = {},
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

describe('Supabase repository mapping', () => {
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
})
