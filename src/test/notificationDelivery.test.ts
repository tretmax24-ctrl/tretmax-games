import { beforeEach, describe, expect, it } from 'vitest'
import { demoPlayerId, loadState, mockRepository, saveState } from '@/data/mockRepository'
import { createSupabaseRepository, type RepositoryClient } from '@/data/supabaseRepository'
import type { AppNotification } from '@/types'

const ACTOR = 'p_3'
const ORGANISER = demoPlayerId
const REFEREE = 'p_6'
const SUBMITTER = 'p_3'
const SESSION_KEY = 'tretmax:auth:v1'

const setActor = (playerId: string) => {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ playerId }))
}

const notifications = (): AppNotification[] => loadState().notifications

/** Newest-first slice of notifications appended by the call under test. */
const added = (beforeCount: number): AppNotification[] => {
  const current = notifications()
  return current.slice(0, current.length - beforeCount)
}

const seedMatch = (overrides: Record<string, unknown> = {}) => {
  const state = loadState() as any
  const match = {
    id: 'm_notify',
    tournamentId: 't_kraken',
    tournamentTitle: 'Volt Kraken Clash',
    gameId: 'codm',
    round: 1,
    position: 0,
    a: { id: SUBMITTER, label: 'VoidStriker', seed: 1, isTeam: false },
    b: { id: 'p_you', label: 'KampalaKid', seed: 2, isTeam: false },
    matchType: 'solo',
    scheduledAt: '2026-12-01T10:00:00Z',
    status: 'result-submitted',
    scoreA: 2,
    scoreB: 1,
    submittedBy: SUBMITTER,
    refereeId: REFEREE,
    updatedAt: '2026-11-01T00:00:00Z',
    ...overrides,
  }
  state.matches = [match, ...(state.matches ?? [])]
  saveState(state)
  return match
}

type Row = Record<string, any>

class FakeQuery {
  private filters: Array<{ column: string; value: unknown }> = []
  private payload?: Row
  private returnRows = false

  constructor(private readonly tables: Record<string, Row[]>, private readonly table: string) {
    if (!tables[table]) tables[table] = []
  }

  select() { this.returnRows = true; return this }
  eq(column: string, value: unknown) { this.filters.push({ column, value }); return this }
  gte() { return this }
  order() { return this }
  maybeSingle() { return Promise.resolve({ data: this.rows()[0] ?? null, error: null }) }

  insert(values: Row | Row[]) {
    const rows = Array.isArray(values) ? values : [values]
    this.tables[this.table].push(...rows.map((row) => ({ ...row })))
    return this
  }

  upsert(values: Row | Row[]) {
    const rows = Array.isArray(values) ? values : [values]
    for (const row of rows) {
      const existing = this.tables[this.table].find((item) => item.id === row.id)
      if (existing) Object.assign(existing, row)
      else this.tables[this.table].push({ ...row })
    }
    return this
  }

  update(values: Row) { this.payload = values; return this }
  delete() { return this }

  private rows() {
    let rows = [...this.tables[this.table]]
    for (const filter of this.filters) {
      rows = rows.filter((row) => row[filter.column] === filter.value)
    }
    return rows
  }

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: any) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    if (this.payload) {
      for (const row of this.rows()) Object.assign(row, this.payload)
      return Promise.resolve({ data: this.returnRows ? this.rows() : null, error: null })
        .then(onfulfilled, onrejected)
    }
    return Promise.resolve({ data: this.rows(), error: null }).then(onfulfilled, onrejected)
  }
}

const fakeClient = (tables: Record<string, Row[]>, userId = 'user-1'): RepositoryClient => ({
  from: (table: string) => new FakeQuery(tables, table) as unknown as ReturnType<RepositoryClient['from']>,
  auth: { getUser: async () => ({ data: userId ? { id: userId } : null, error: null }) },
})

beforeEach(() => {
  localStorage.clear()
  setActor(ACTOR)
})

describe('notification delivery (local workspace)', () => {
  it('notifies the organiser when a player registers, leaving the actor confirmation unchanged', async () => {
    const before = notifications().length

    await mockRepository.registerForTournament('t_kampala', ACTOR)

    const created = added(before)
    expect(created).toContainEqual(expect.objectContaining({
      type: 'registration',
      title: 'Registration confirmed',
      body: expect.stringContaining('You are in for Kampala Open 2026'),
    }))
    expect(created).toContainEqual(expect.objectContaining({
      type: 'registration',
      title: 'New registration',
      body: expect.stringContaining('VoidStriker'),
    }))
    expect(created.filter((item) => item.title === 'Registration confirmed')).toHaveLength(1)
    expect(created.filter((item) => item.title === 'New registration')).toHaveLength(1)
    expect(ORGANISER).toBe('p_you')
  })

  it('notifies the organiser when a player checks in, leaving the actor confirmation unchanged', async () => {
    const before = notifications().length

    await mockRepository.checkIn('t_checkin', ACTOR)

    const created = added(before)
    expect(created).toContainEqual(expect.objectContaining({
      type: 'checkin',
      title: 'Check-in complete',
      body: expect.stringContaining('Your spot at Rift Valley Showdown is confirmed'),
    }))
    expect(created).toContainEqual(expect.objectContaining({
      type: 'checkin',
      title: 'Player checked in',
      body: expect.stringContaining('VoidStriker'),
    }))
    expect(created.filter((item) => item.title === 'Check-in complete')).toHaveLength(1)
    expect(created.filter((item) => item.title === 'Player checked in')).toHaveLength(1)
  })

  it('notifies the checked-in player when an organiser checks them in', async () => {
    setActor(demoPlayerId)
    const before = notifications().length

    await mockRepository.adminCheckIn('t_checkin', ACTOR)

    const created = added(before)
    expect(created).toContainEqual(expect.objectContaining({
      type: 'checkin',
      title: 'Check-in confirmed by organiser',
      body: 'Your spot at Rift Valley Showdown is confirmed.',
    }))
    expect(created).toContainEqual(expect.objectContaining({
      type: 'checkin',
      title: 'Organiser check-in recorded',
      body: expect.stringContaining('VoidStriker'),
    }))
    expect(created.filter((item) => item.title === 'Organiser check-in recorded')).toHaveLength(1)
  })

  it('notifies the submitting player when an admin reviews a result submission', async () => {
    setActor(demoPlayerId)
    const before = notifications().length

    await mockRepository.reviewResultSubmission('rs_2', 'approved', 'Evidence checked')

    const created = added(before)
    expect(created).toContainEqual(expect.objectContaining({
      type: 'result',
      title: 'Result reviewed',
      body: expect.stringContaining('VoidStriker'),
    }))
    expect(created.filter((item) => item.title === 'Result reviewed')).toHaveLength(1)
  })

  it('notifies the submitter and referee when a match result is reviewed', async () => {
    seedMatch()
    setActor(demoPlayerId)
    const before = notifications().length

    await mockRepository.reviewMatchResult('m_notify', 'approved', 'Evidence checked', demoPlayerId)

    const created = added(before)
    expect(created).toContainEqual(expect.objectContaining({
      type: 'result',
      title: 'Result reviewed',
      body: expect.stringContaining('VoidStriker'),
    }))
    expect(created).toContainEqual(expect.objectContaining({
      type: 'result',
      title: 'Result review recorded',
      body: expect.stringContaining('SniperGirlUG'),
    }))
    expect(created.filter((item) => item.title === 'Result reviewed')).toHaveLength(1)
    expect(created.filter((item) => item.title === 'Result review recorded')).toHaveLength(1)
  })

  it('notifies the disputing player when a dispute is resolved', async () => {
    setActor(demoPlayerId)
    const before = notifications().length

    await mockRepository.updateDisputeStatus('d_1', 'resolved', 'Evidence reviewed')

    const created = added(before)
    expect(created).toContainEqual(expect.objectContaining({
      type: 'dispute',
      title: 'Dispute resolved',
      body: expect.stringContaining('SniperGirlUG'),
    }))
    expect(created.filter((item) => item.type === 'dispute')).toHaveLength(1)
  })

  it('notifies the invitee in addition to the existing captain notification', async () => {
    setActor(demoPlayerId)
    const before = notifications().length

    await mockRepository.createTeamInvitation('t_phantom', ACTOR)

    const created = added(before)
    expect(created).toContainEqual(expect.objectContaining({
      type: 'team',
      title: 'Team invitation',
      body: expect.stringContaining('VoidStriker was invited to Phantom Squad'),
    }))
    expect(created).toContainEqual(expect.objectContaining({
      type: 'team',
      title: 'Team invitation for you',
      body: expect.stringContaining('You were invited to Phantom Squad by KampalaKid'),
    }))
    expect(created.filter((item) => item.title === 'Team invitation')).toHaveLength(1)
    expect(created.filter((item) => item.title === 'Team invitation for you')).toHaveLength(1)
  })

  it('notifies the captain once when the invitee responds, without duplicating the actor row', async () => {
    const state = loadState() as any
    state.teamInvitations = [{
      id: 'inv_notify',
      teamId: 't_phantom',
      inviterId: demoPlayerId,
      inviteeId: ACTOR,
      status: 'pending',
      createdAt: '2026-01-01T00:00:00.000Z',
      expiresAt: '2099-01-01T00:00:00.000Z',
    }, ...state.teamInvitations]
    saveState(state)
    setActor(ACTOR)
    const before = notifications().length

    await mockRepository.respondToInvitation('inv_notify', true)

    const created = added(before)
    expect(created).toContainEqual(expect.objectContaining({
      type: 'team',
      title: 'Team invitation',
      body: expect.stringContaining('VoidStriker accepted your invitation to Phantom Squad'),
    }))
    expect(created).toContainEqual(expect.objectContaining({
      type: 'team',
      title: 'Invitation response',
      body: expect.stringContaining('VoidStriker'),
    }))
    expect(created.filter((item) => item.title === 'Team invitation')).toHaveLength(1)
    expect(created.filter((item) => item.title === 'Invitation response')).toHaveLength(1)
  })

  it('notifies the new captain once when captaincy is transferred', async () => {
    setActor(demoPlayerId)
    const before = notifications().length

    await mockRepository.transferCaptaincy('t_phantom', ACTOR)

    const created = added(before)
    expect(created).toContainEqual(expect.objectContaining({
      type: 'team',
      title: 'Captaincy transferred',
      body: expect.stringContaining('VoidStriker is now captain of Phantom Squad'),
    }))
    expect(created).toContainEqual(expect.objectContaining({
      type: 'team',
      title: 'Captaincy transferred to you',
      body: expect.stringContaining('Phantom Squad'),
    }))
    expect(created.filter((item) => item.title === 'Captaincy transferred')).toHaveLength(1)
    expect(created.filter((item) => item.title === 'Captaincy transferred to you')).toHaveLength(1)
  })

  it('notifies the captain when a team is created for another player', async () => {
    setActor(demoPlayerId)
    const before = notifications().length

    await mockRepository.createTeam({
      name: 'Notify Squad',
      tag: 'NTFY',
      gameId: 'codm',
      captainId: ACTOR,
      region: 'Kampala',
    })

    const created = added(before)
    expect(created.filter((item) => item.title === 'Team created')).toHaveLength(1)
    expect(created).toContainEqual(expect.objectContaining({
      type: 'team',
      title: 'Team created for you',
      body: expect.stringContaining('Notify Squad'),
    }))
  })

  it('appends a notification through the repository seam', async () => {
    const created = await mockRepository.createNotification({
      playerId: REFEREE,
      type: 'dispute',
      title: 'Review requested',
      body: 'A dispute needs a referee.',
    })

    expect(created).toMatchObject({
      type: 'dispute',
      title: 'Review requested',
      body: 'A dispute needs a referee.',
      read: false,
    })
    expect(notifications()[0]).toMatchObject({ id: created.id, title: 'Review requested' })
  })
})

const profiles = (): Row[] => [
  { user_id: 'user-1', player_id: demoPlayerId, display_name: 'Demo Admin', email: 'admin@tretmax.local' },
  { user_id: 'user-3', player_id: ACTOR, display_name: 'VoidStriker', email: 'void@tretmax.local' },
  { user_id: 'user-6', player_id: REFEREE, display_name: 'SniperGirlUG', email: 'sniper@tretmax.local' },
]

const tournamentRow = (): Row => ({
  id: 't_kraken',
  game_id: 'codm',
  title: 'Volt Kraken Clash',
  description: 'Desc',
  format: 'single-elimination',
  scope: 'solo',
  entry_type: 'free',
  entry_fee: 0,
  prize_pool: 1000,
  currency: 'UGX',
  region: 'Uganda',
  max_participants: 8,
  registration_deadline: '2026-12-01T00:00:00Z',
  start_date: '2026-12-02T00:00:00Z',
  end_date: '2026-12-03T00:00:00Z',
  status: 'check-in',
  check_in_required: true,
  featured: false,
  rules: [],
  eligibility: [],
  gradient: 'gradient',
  cover_pattern: 'grid',
})

const playerRow = (id: string, handle: string): Row => ({
  id,
  handle,
  display_name: handle,
  avatar_gradient: 'gradient',
  country: 'UG',
  city: 'Kampala',
  joined_at: '2025-01-01',
  bio: '',
  verified: false,
  main_game: 'codm',
})

const submittedMatchRow = (): Row => ({
  id: 'm_notify',
  tournament_id: 't_kraken',
  tournament_title: 'Volt Kraken Clash',
  game_id: 'codm',
  round: 1,
  position: 0,
  a_id: ACTOR,
  a_label: 'VoidStriker',
  a_seed: 1,
  a_is_team: false,
  b_id: demoPlayerId,
  b_label: 'KampalaKid',
  b_seed: 2,
  b_is_team: false,
  match_type: 'solo',
  scheduled_at: '2026-12-01T10:00:00Z',
  status: 'result-submitted',
  score_a: 2,
  score_b: 1,
  submitted_by: ACTOR,
  referee_id: REFEREE,
  result_evidence: 'scoreboard.png',
  updated_at: 'old',
})

describe('notification delivery (Supabase client seam)', () => {
  it('creates a notification with the publishable client', async () => {
    const tables: Record<string, Row[]> = { profiles: profiles() }
    const repository = createSupabaseRepository(fakeClient(tables))

    const created = await repository.createNotification({
      playerId: ACTOR,
      type: 'dispute',
      title: 'Review requested',
      body: 'A dispute needs a referee.',
    })

    expect(tables.notifications[0]).toMatchObject({
      player_id: ACTOR,
      user_id: 'user-3',
      type: 'dispute',
      title: 'Review requested',
      read: false,
    })
    expect(created).toMatchObject({ type: 'dispute', title: 'Review requested', read: false })
  })

  it('does not throw when RLS hides a recipient profile', async () => {
    const tables: Record<string, Row[]> = {
      profiles: [profiles()[0]],
      tournaments: [tournamentRow()],
      result_submissions: [{
        id: 'rs_2',
        tournament_id: 't_kraken',
        match_label: 'Round 2',
        submitted_by: 'VoidStriker',
        opponent: 'GrandMasterX',
        submitted_score: '2–0',
        evidence_note: 'Evidence',
        submitted_at: '2026-11-01T00:00:00Z',
        status: 'pending',
      }],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    await expect(repository.reviewResultSubmission('rs_2', 'approved', 'Checked')).resolves.toMatchObject({
      id: 'rs_2',
      status: 'approved',
    })
    expect(tables.notifications ?? []).toHaveLength(0)
  })

  it('attempts recipient delivery for an organiser check-in', async () => {
    const tables: Record<string, Row[]> = {
      profiles: profiles(),
      tournaments: [tournamentRow()],
      tournament_registrations: [{ tournament_id: 't_kraken', player_id: ACTOR, registered_at: '2026-11-01T00:00:00Z' }],
      tournament_check_ins: [],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    await repository.adminCheckIn('t_kraken', ACTOR)

    expect(tables.notifications).toEqual(expect.arrayContaining([
      expect.objectContaining({ player_id: ACTOR, title: 'Organiser check-in recorded' }),
    ]))
  })

  it('attempts recipient delivery when a result submission is reviewed', async () => {
    const tables: Record<string, Row[]> = {
      profiles: profiles(),
      tournaments: [tournamentRow()],
      players: [playerRow(ACTOR, 'VoidStriker')],
      result_submissions: [{
        id: 'rs_2',
        tournament_id: 't_kraken',
        match_label: 'Round 2',
        submitted_by: 'VoidStriker',
        opponent: 'GrandMasterX',
        submitted_score: '2–0',
        evidence_note: 'Evidence',
        submitted_at: '2026-11-01T00:00:00Z',
        status: 'pending',
      }],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    await repository.reviewResultSubmission('rs_2', 'approved', 'Checked')

    expect(tables.notifications).toEqual(expect.arrayContaining([
      expect.objectContaining({ player_id: ACTOR, type: 'result', title: 'Result reviewed' }),
    ]))
  })

  it('attempts recipient delivery when a dispute is resolved', async () => {
    const tables: Record<string, Row[]> = {
      profiles: profiles(),
      tournaments: [tournamentRow()],
      players: [playerRow(REFEREE, 'SniperGirlUG')],
      disputes: [{
        id: 'd_1',
        tournament_id: 't_kraken',
        opened_by: 'SniperGirlUG',
        against: 'KampalaKid',
        reason: 'Score mismatch',
        detail: 'Detail',
        status: 'open',
        created_at: '2026-11-01T00:00:00Z',
        updated_at: '2026-11-01T00:00:00Z',
      }],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    await repository.updateDisputeStatus('d_1', 'resolved', 'Reviewed')

    expect(tables.notifications).toEqual(expect.arrayContaining([
      expect.objectContaining({ player_id: REFEREE, type: 'dispute', title: 'Dispute resolved' }),
    ]))
  })

  it('attempts submitter and referee delivery when a match result is reviewed', async () => {
    const tables: Record<string, Row[]> = {
      profiles: profiles(),
      tournaments: [tournamentRow()],
      matches: [submittedMatchRow()],
      bracket_matches: [],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    await repository.reviewMatchResult('m_notify', 'approved', 'Checked', demoPlayerId)

    expect(tables.notifications).toEqual(expect.arrayContaining([
      expect.objectContaining({ player_id: ACTOR, type: 'result', title: 'Result reviewed' }),
      expect.objectContaining({ player_id: REFEREE, type: 'result', title: 'Result review recorded' }),
    ]))
  })

  it('attempts invitee delivery when an invitation is created', async () => {
    const tables: Record<string, Row[]> = {
      profiles: profiles(),
      teams: [{
        id: 't_phantom',
        name: 'Phantom Squad',
        tag: 'PHNM',
        game_id: 'codm',
        captain_id: demoPlayerId,
        region: 'Kampala',
        created_at: '2025-01-01',
        rank_points: 0,
        wins: 0,
        losses: 0,
        gradient: 'gradient',
      }],
      team_members: [],
      team_invitations: [],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    await repository.createTeamInvitation('t_phantom', ACTOR)

    expect(tables.notifications).toEqual(expect.arrayContaining([
      expect.objectContaining({ player_id: ACTOR, type: 'team', title: 'Team invitation for you' }),
    ]))
  })

  it('attempts captain delivery when an invitation is answered', async () => {
    const tables: Record<string, Row[]> = {
      profiles: profiles(),
      teams: [{
        id: 't_phantom',
        name: 'Phantom Squad',
        tag: 'PHNM',
        game_id: 'codm',
        captain_id: demoPlayerId,
        region: 'Kampala',
        created_at: '2025-01-01',
        rank_points: 0,
        wins: 0,
        losses: 0,
        gradient: 'gradient',
      }],
      team_members: [],
      team_invitations: [{
        id: 'inv_notify',
        team_id: 't_phantom',
        inviter_id: demoPlayerId,
        invitee_id: ACTOR,
        status: 'pending',
        created_at: '2026-01-01T00:00:00Z',
        expires_at: '2099-01-01T00:00:00Z',
      }],
    }
    const repository = createSupabaseRepository(fakeClient(tables, 'user-3'))

    await repository.respondToInvitation('inv_notify', true)

    expect(tables.notifications).toEqual(expect.arrayContaining([
      expect.objectContaining({ player_id: demoPlayerId, type: 'team', title: 'Invitation response' }),
    ]))
  })
})
