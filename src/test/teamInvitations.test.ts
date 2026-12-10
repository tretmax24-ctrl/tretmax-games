import { beforeEach, describe, expect, it } from 'vitest'
import { demoPlayerId, loadState, mockRepository, saveState, STORAGE_KEY } from '@/data/mockRepository'
import { createSupabaseRepository, type RepositoryClient } from '@/data/supabaseRepository'

const CAPTAIN = demoPlayerId
const INVITEE = 'p_3'
const INVITEE_HANDLE = 'VoidStriker'
const OTHER_TEAM = 't_vortex'
const OTHER_TEAM_CAPTAIN = 'p_10'

function seedInvitation(overrides: Record<string, unknown> = {}) {
  const state = loadState() as any
  const invitation = {
    id: 'inv_seed',
    teamId: OTHER_TEAM,
    inviterId: OTHER_TEAM_CAPTAIN,
    inviteeId: CAPTAIN,
    status: 'pending',
    createdAt: '2026-01-01T00:00:00.000Z',
    expiresAt: '2099-01-01T00:00:00.000Z',
    ...overrides,
  }
  state.teamInvitations = [invitation, ...(state.teamInvitations ?? [])]
  saveState(state)
  return invitation
}

beforeEach(() => {
  localStorage.clear()
})

describe('team invitations (mock mode)', () => {
  it('only lets the team captain create an invitation', async () => {
    await expect(mockRepository.createTeamInvitation(OTHER_TEAM, INVITEE)).rejects.toThrow('captain')
  })

  it('persists a created invitation across a repository reload', async () => {
    const invitation = await mockRepository.createTeamInvitation('t_phantom', INVITEE)

    const reloaded = await mockRepository.getTeamInvitations('t_phantom')

    expect(reloaded).toHaveLength(1)
    expect(reloaded[0]).toMatchObject({ id: invitation.id, teamId: 't_phantom', inviteeId: INVITEE })
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).teamInvitations).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: invitation.id, inviteeId: INVITEE })]),
    )
  })

  it('rejects a second pending invitation for the same team and player', async () => {
    await mockRepository.createTeamInvitation('t_phantom', INVITEE)

    await expect(mockRepository.createTeamInvitation('t_phantom', INVITEE)).rejects.toThrow('already been invited')
  })

  it('expires invitations seven days after creation and notifies the invitee', async () => {
    const before = Date.now()
    const invitation = await mockRepository.createTeamInvitation('t_phantom', INVITEE)

    const lifetime = new Date(invitation.expiresAt).getTime() - new Date(invitation.createdAt).getTime()
    expect(lifetime).toBe(7 * 24 * 60 * 60 * 1000)
    expect(new Date(invitation.createdAt).getTime()).toBeGreaterThanOrEqual(before)
    const notifications = await mockRepository.getNotifications()
    expect(notifications.some((item) => item.title === 'Team invitation' && item.body.includes(INVITEE_HANDLE))).toBe(true)
  })

  it('only lets the invitee respond to an invitation', async () => {
    seedInvitation({ id: 'inv_other', teamId: 't_phantom', inviterId: CAPTAIN, inviteeId: INVITEE })

    await expect(mockRepository.respondToInvitation('inv_other', true)).rejects.toThrow('invitee')
  })

  it('adds the invitee to the roster and notifies the captain on acceptance', async () => {
    seedInvitation()

    const responded = await mockRepository.respondToInvitation('inv_seed', true)

    expect(responded).toMatchObject({ id: 'inv_seed', status: 'accepted', inviteeId: CAPTAIN })
    expect(responded.respondedAt).toBeTruthy()
    const team = (await mockRepository.getTeams()).find((item) => item.id === OTHER_TEAM)!
    expect(team.memberIds).toContain(CAPTAIN)
    const memberships = await mockRepository.getTeamMemberships()
    expect(memberships).toContainEqual({ teamId: OTHER_TEAM, playerId: CAPTAIN, role: 'member' })
    const notifications = await mockRepository.getNotifications()
    expect(notifications.some((item) => item.title === 'Team invitation' && item.body.includes('accepted'))).toBe(true)
  })

  it('does not change the roster when the invitee declines', async () => {
    seedInvitation()

    const responded = await mockRepository.respondToInvitation('inv_seed', false)

    expect(responded.status).toBe('declined')
    expect(responded.respondedAt).toBeTruthy()
    const team = (await mockRepository.getTeams()).find((item) => item.id === OTHER_TEAM)!
    expect(team.memberIds).not.toContain(CAPTAIN)
    const notifications = await mockRepository.getNotifications()
    expect(notifications.some((item) => item.title === 'Team invitation' && item.body.includes('declined'))).toBe(true)
  })

  it('marks an expired invitation expired instead of accepting it', async () => {
    seedInvitation({ expiresAt: '2020-01-01T00:00:00.000Z' })

    await expect(mockRepository.respondToInvitation('inv_seed', true)).rejects.toThrow('expired')

    const invitation = (await mockRepository.getTeamInvitations()).find((item) => item.id === 'inv_seed')!
    expect(invitation.status).toBe('expired')
  })

  it('only lets the team captain revoke an invitation', async () => {
    seedInvitation()

    await expect(mockRepository.revokeInvitation('inv_seed')).rejects.toThrow('captain')
  })

  it('marks a pending invitation as revoked', async () => {
    seedInvitation({ id: 'inv_own', teamId: 't_phantom', inviterId: CAPTAIN, inviteeId: INVITEE })

    const revoked = await mockRepository.revokeInvitation('inv_own')

    expect(revoked).toMatchObject({ id: 'inv_own', status: 'revoked' })
    const invitation = (await mockRepository.getTeamInvitations()).find((item) => item.id === 'inv_own')!
    expect(invitation.status).toBe('revoked')
  })

  it('cannot revoke an invitation that is no longer pending', async () => {
    seedInvitation({ id: 'inv_done', teamId: 't_phantom', inviterId: CAPTAIN, inviteeId: INVITEE, status: 'accepted' })

    await expect(mockRepository.revokeInvitation('inv_done')).rejects.toThrow('pending')
  })
})

describe('captain-controlled roster (mock mode)', () => {
  it('only lets the captain add a member', async () => {
    await expect(mockRepository.addTeamMember(OTHER_TEAM, INVITEE)).rejects.toThrow('captain')
  })

  it('adds a member to the team, membership list and player profile', async () => {
    const team = await mockRepository.addTeamMember('t_phantom', 'p_8')

    expect(team.memberIds).toContain('p_8')
    expect(await mockRepository.getTeamMemberships()).toContainEqual({
      teamId: 't_phantom', playerId: 'p_8', role: 'member',
    })
    expect((await mockRepository.getPlayer('p_8'))?.teamIds).toContain('t_phantom')
  })

  it('only lets the captain remove a member', async () => {
    await expect(mockRepository.removeTeamMember(OTHER_TEAM, 'p_6')).rejects.toThrow('captain')
  })

  it('removes a member from the team, membership list and player profile', async () => {
    const team = await mockRepository.removeTeamMember('t_phantom', INVITEE)

    expect(team.memberIds).not.toContain(INVITEE)
    expect(await mockRepository.getTeamMemberships()).not.toContainEqual({
      teamId: 't_phantom', playerId: INVITEE, role: 'member',
    })
    expect((await mockRepository.getPlayer(INVITEE))?.teamIds).not.toContain('t_phantom')
  })

  it('cannot remove the captain from the team', async () => {
    await expect(mockRepository.removeTeamMember('t_phantom', CAPTAIN)).rejects.toThrow('captain')
  })

  it('rejects unknown teams and players for roster changes', async () => {
    await expect(mockRepository.addTeamMember('t_missing', 'p_8')).rejects.toThrow('Team not found')
    await expect(mockRepository.addTeamMember('t_phantom', 'p_missing')).rejects.toThrow('Player not found')
    await expect(mockRepository.removeTeamMember('t_missing', 'p_8')).rejects.toThrow('Team not found')
    await expect(mockRepository.removeTeamMember('t_phantom', 'p_missing')).rejects.toThrow('Player not found')
  })
})

describe('captain transfer (mock mode)', () => {
  it('only lets the current captain transfer captaincy', async () => {
    await expect(mockRepository.transferCaptaincy(OTHER_TEAM, 'p_6')).rejects.toThrow('captain')
  })

  it('transfers captaincy to a member, updates roles and notifies them', async () => {
    const team = await mockRepository.transferCaptaincy('t_phantom', INVITEE)

    expect(team.captainId).toBe(INVITEE)
    expect(team.memberIds).toContain(INVITEE)
    const memberships = await mockRepository.getTeamMemberships()
    expect(memberships).toContainEqual({ teamId: 't_phantom', playerId: INVITEE, role: 'captain' })
    expect(memberships).toContainEqual({ teamId: 't_phantom', playerId: CAPTAIN, role: 'member' })
    const notifications = await mockRepository.getNotifications()
    expect(notifications.some((item) => item.title === 'Captaincy transferred' && item.body.includes(INVITEE_HANDLE))).toBe(true)
  })

  it('rejects a transfer to a player who is not on the team', async () => {
    await expect(mockRepository.transferCaptaincy('t_phantom', 'p_8')).rejects.toThrow('member')
  })
})

describe('team stats (mock mode)', () => {
  it('returns zeros for a team with no match or tournament data', async () => {
    await expect(mockRepository.getTeamStats('t_knights')).resolves.toEqual({
      teamId: 't_knights',
      matchesPlayed: 0,
      wins: 0,
      losses: 0,
      tournamentsEntered: 0,
    })
  })

  it('derives the record from completed team matches and registered tournaments', async () => {
    const state = loadState() as any
    state.matches = [
      {
        id: 'm_win', tournamentId: 't_kampala', matchType: 'team', status: 'completed',
        a: { id: 't_phantom' }, b: { id: 't_vortex' }, winnerId: 't_phantom',
      },
      {
        id: 'm_loss', tournamentId: 't_kampala', matchType: 'team', status: 'completed',
        a: { id: 't_vortex' }, b: { id: 't_phantom' }, winnerId: 't_vortex',
      },
      {
        id: 'm_upcoming', tournamentId: 't_kampala', matchType: 'team', status: 'scheduled',
        a: { id: 't_phantom' }, b: { id: 't_nova' },
      },
    ]
    saveState(state)

    await expect(mockRepository.getTeamStats('t_phantom')).resolves.toEqual({
      teamId: 't_phantom',
      matchesPlayed: 2,
      wins: 1,
      losses: 1,
      tournamentsEntered: 2,
    })
  })
})

describe('session-aware authorization (mock mode)', () => {
  const signInAs = (playerId: string) => {
    localStorage.setItem('tretmax:auth:v1', JSON.stringify({
      playerId, email: `${playerId}@tretmax.local`, role: 'player', handle: playerId,
    }))
  }

  it('uses the signed-in captain to create and revoke invitations', async () => {
    signInAs('p_10')

    const invitation = await mockRepository.createTeamInvitation('t_vortex', 'p_8')

    expect(invitation).toMatchObject({ inviterId: 'p_10', inviteeId: 'p_8', status: 'pending' })
    await expect(mockRepository.revokeInvitation(invitation.id)).resolves.toMatchObject({ status: 'revoked' })
  })

  it('uses the signed-in invitee to respond to an invitation', async () => {
    signInAs('p_10')
    const invitation = await mockRepository.createTeamInvitation('t_vortex', 'p_8')

    signInAs('p_8')
    const responded = await mockRepository.respondToInvitation(invitation.id, true)

    expect(responded).toMatchObject({ id: invitation.id, status: 'accepted' })
    const team = (await mockRepository.getTeams()).find((item) => item.id === 't_vortex')!
    expect(team.memberIds).toContain('p_8')
  })
})

/* --- Supabase seam: an injected publishable-key client, no service role --- */

type Row = Record<string, any>
interface LoggedWrite {
  table: string
  op: 'insert' | 'update' | 'delete'
  values?: Row
  filters?: Array<{ column: string; value: unknown }>
  returning?: string
}

/** Stands in for an RLS write policy: rows failing it are invisible to writes. */
type WriteRule = (row: Row) => boolean

class FakeQuery {
  private filters: Array<{ column: string; value: unknown }> = []
  private mode: 'read' | 'update' | 'delete' = 'read'
  private payload?: Row
  private returning?: string

  constructor(
    private readonly tables: Record<string, Row[]>,
    private readonly table: string,
    private readonly log: LoggedWrite[],
    private readonly canWrite?: WriteRule,
  ) {
    if (!tables[table]) tables[table] = []
  }

  select(columns?: string) {
    if (this.mode !== 'read') this.returning = columns ?? '*'
    return this
  }

  eq(column: string, value: unknown) {
    this.filters.push({ column, value })
    return this
  }

  gte() {
    return this
  }

  order() {
    return this
  }

  maybeSingle() {
    return Promise.resolve({ data: this.matchingRows()[0] ?? null, error: null })
  }

  insert(values: Row | Row[]) {
    const rows = Array.isArray(values) ? values : [values]
    this.tables[this.table].push(...rows.map((row) => ({ ...row })))
    this.log.push({ table: this.table, op: 'insert', values: { ...(rows[0] ?? {}) } })
    return this
  }

  upsert(values: Row | Row[]) {
    return this.insert(values)
  }

  update(values: Row) {
    this.mode = 'update'
    this.payload = values
    return this
  }

  delete() {
    this.mode = 'delete'
    return this
  }

  private matchingRows() {
    return this.tables[this.table].filter((row) =>
      this.filters.every((filter) => row[filter.column] === filter.value),
    )
  }

  private project(rows: Row[]): Row[] {
    const columns = !this.returning || this.returning === '*'
      ? null
      : this.returning.split(',').map((column) => column.trim())
    return rows.map((row) => columns
      ? Object.fromEntries(columns.map((column) => [column, row[column]]))
      : { ...row })
  }

  private result() {
    const rows = this.matchingRows()
    const canWrite = this.canWrite
    const writable = canWrite ? rows.filter((row) => canWrite(row)) : rows
    if (this.mode === 'update' && this.payload) {
      this.log.push({
        table: this.table, op: 'update', values: { ...this.payload },
        filters: [...this.filters], returning: this.returning,
      })
      for (const row of writable) Object.assign(row, this.payload)
      return { data: this.returning ? this.project(writable) : null, error: null }
    }
    if (this.mode === 'delete') {
      this.log.push({ table: this.table, op: 'delete', filters: [...this.filters], returning: this.returning })
      const doomed = new Set(writable)
      this.tables[this.table] = this.tables[this.table].filter((row) => !doomed.has(row))
      return { data: this.returning ? this.project(writable) : null, error: null }
    }
    return { data: rows, error: null }
  }

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: any) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve(this.result()).then(onfulfilled, onrejected)
  }
}

function fakeClient(
  tables: Record<string, Row[]>,
  log: LoggedWrite[] = [],
  userId: string | null = 'user-1',
  writeRules: Record<string, WriteRule> = {},
): RepositoryClient {
  return {
    from: (table: string) => new FakeQuery(tables, table, log, writeRules[table]) as unknown as ReturnType<RepositoryClient['from']>,
    auth: {
      getUser: async () => ({
        data: userId ? { id: userId } : null,
        error: null,
      }),
    },
  }
}

const invitationRow = (overrides: Row = {}): Row => ({
  id: 'inv_1',
  team_id: 't_phantom',
  inviter_id: 'p_you',
  invitee_id: 'p_3',
  status: 'pending',
  created_at: '2026-01-01T00:00:00.000Z',
  expires_at: '2099-01-08T00:00:00.000Z',
  responded_at: null,
  ...overrides,
})

const teamRow = (overrides: Row = {}): Row => ({
  id: 't_phantom',
  name: 'Phantom Squad',
  tag: 'PHNM',
  game_id: 'codm',
  captain_id: 'p_you',
  region: 'Kampala',
  created_at: '2025-01-12',
  rank_points: 7420,
  wins: 41,
  losses: 16,
  gradient: 'linear-gradient(135deg, #C6FF4A, #35E0FF)',
  ...overrides,
})

describe('team invitations (Supabase seam)', () => {
  it('maps invitation rows from snake_case and filters by team', async () => {
    const tables = {
      team_invitations: [
        invitationRow({ id: 'inv_1' }),
        invitationRow({ id: 'inv_2', team_id: 't_vortex' }),
      ],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    const invitations = await repository.getTeamInvitations('t_phantom')

    expect(invitations).toEqual([{
      id: 'inv_1',
      teamId: 't_phantom',
      inviterId: 'p_you',
      inviteeId: 'p_3',
      status: 'pending',
      createdAt: '2026-01-01T00:00:00.000Z',
      expiresAt: '2099-01-08T00:00:00.000Z',
    }])
  })

  it('creates an invitation with a seven-day expiry using the publishable client', async () => {
    const tables = { profiles: [{ user_id: 'user-1', player_id: 'p_you' }], team_invitations: [] }
    const log: LoggedWrite[] = []
    const repository = createSupabaseRepository(fakeClient(tables, log))

    const invitation = await repository.createTeamInvitation('t_phantom', 'p_3')

    const insert = log.find((item) => item.table === 'team_invitations' && item.op === 'insert')!
    expect(insert.values).toMatchObject({
      team_id: 't_phantom', inviter_id: 'p_you', invitee_id: 'p_3', status: 'pending',
    })
    expect(new Date(insert.values!.expires_at).getTime() - new Date(insert.values!.created_at).getTime())
      .toBe(7 * 24 * 60 * 60 * 1000)
    expect(invitation.id).toBe(insert.values!.id)
  })

  it('responds with a status update and leaves roster side effects to the database', async () => {
    const tables = { team_invitations: [invitationRow()] }
    const log: LoggedWrite[] = []
    const repository = createSupabaseRepository(fakeClient(tables, log))

    const responded = await repository.respondToInvitation('inv_1', true)

    expect(responded.status).toBe('accepted')
    expect(responded.respondedAt).toBeTruthy()
    const writes = log.filter((item) => item.op !== 'insert' || item.table !== 'team_invitations')
    expect(writes).toEqual([expect.objectContaining({
      table: 'team_invitations', op: 'update', values: expect.objectContaining({ status: 'accepted' }),
    })])
  })

  it('revokes an invitation with a status update only', async () => {
    const tables = { team_invitations: [invitationRow()] }
    const log: LoggedWrite[] = []
    const repository = createSupabaseRepository(fakeClient(tables, log))

    const revoked = await repository.revokeInvitation('inv_1')

    expect(revoked.status).toBe('revoked')
    expect(log).toEqual([expect.objectContaining({
      table: 'team_invitations', op: 'update', values: { status: 'revoked' },
    })])
  })

  it('writes roster changes to team_members and teams', async () => {
    const tables = {
      teams: [teamRow()],
      team_members: [
        { team_id: 't_phantom', player_id: 'p_you', role: 'captain' },
        { team_id: 't_phantom', player_id: 'p_3', role: 'member' },
      ],
    }
    const log: LoggedWrite[] = []
    const repository = createSupabaseRepository(fakeClient(tables, log))

    const added = await repository.addTeamMember('t_phantom', 'p_8')
    expect(added.memberIds).toContain('p_8')

    const removed = await repository.removeTeamMember('t_phantom', 'p_3')
    expect(removed.memberIds).not.toContain('p_3')

    const transferred = await repository.transferCaptaincy('t_phantom', 'p_8')
    expect(transferred.captainId).toBe('p_8')

    expect(log.some((item) => item.table === 'team_members' && item.op === 'insert')).toBe(true)
    expect(log.some((item) => item.table === 'team_members' && item.op === 'delete')).toBe(true)
    expect(log.some((item) => item.table === 'teams' && item.op === 'update'
      && item.values?.captain_id === 'p_8')).toBe(true)
  })

  it('derives Supabase team stats and falls back to zeros', async () => {
    const tables = {
      teams: [teamRow(), teamRow({ id: 't_knights', captain_id: 'p_4' })],
      matches: [
        { id: 'm1', tournament_id: 't_kampala', match_type: 'team', status: 'completed', a_id: 't_phantom', b_id: 't_vortex', winner_id: 't_phantom' },
        { id: 'm2', tournament_id: 't_kampala', match_type: 'team', status: 'completed', a_id: 't_vortex', b_id: 't_phantom', winner_id: 't_vortex' },
        { id: 'm3', tournament_id: 't_kampala', match_type: 'team', status: 'scheduled', a_id: 't_phantom', b_id: 't_nova' },
      ],
      tournaments: [
        { id: 't_kampala', scope: 'team' },
        { id: 't_checkin', scope: 'team' },
      ],
      tournament_registrations: [
        { tournament_id: 't_kampala', player_id: 'p_you' },
        { tournament_id: 't_checkin', player_id: 'p_you' },
      ],
    }
    const repository = createSupabaseRepository(fakeClient(tables))

    await expect(repository.getTeamStats('t_phantom')).resolves.toEqual({
      teamId: 't_phantom', matchesPlayed: 2, wins: 1, losses: 1, tournamentsEntered: 2,
    })
    await expect(repository.getTeamStats('t_knights')).resolves.toEqual({
      teamId: 't_knights', matchesPlayed: 0, wins: 0, losses: 0, tournamentsEntered: 0,
    })
  })
})

describe('RLS-filtered mutations (Supabase seam)', () => {
  it('throws when a non-invitee responds and RLS matches no rows', async () => {
    const tables = { team_invitations: [invitationRow({ invitee_id: 'p_other' })] }
    const repository = createSupabaseRepository(fakeClient(tables, [], 'user-1', {
      team_invitations: (row) => row.invitee_id === 'p_you',
    }))

    await expect(repository.respondToInvitation('inv_1', true)).rejects.toThrow('cannot respond')
    expect(tables.team_invitations[0].status).toBe('pending')
  })

  it('throws when a non-captain revokes and RLS matches no rows', async () => {
    const tables = { team_invitations: [invitationRow({ team_id: 't_other', inviter_id: 'p_other' })] }
    const repository = createSupabaseRepository(fakeClient(tables, [], 'user-1', {
      team_invitations: (row) => row.team_id === 't_phantom',
    }))

    await expect(repository.revokeInvitation('inv_1')).rejects.toThrow('cannot revoke')
    expect(tables.team_invitations[0].status).toBe('pending')
  })

  it('throws when an unauthorized caller removes a member and RLS matches no rows', async () => {
    const tables = {
      teams: [teamRow()],
      team_members: [
        { team_id: 't_phantom', player_id: 'p_you', role: 'captain' },
        { team_id: 't_phantom', player_id: 'p_3', role: 'member' },
      ],
    }
    const repository = createSupabaseRepository(fakeClient(tables, [], 'user-1', {
      team_members: () => false,
    }))

    await expect(repository.removeTeamMember('t_phantom', 'p_3')).rejects.toThrow('cannot remove')
    expect(tables.team_members.some((row) => row.player_id === 'p_3')).toBe(true)
  })

  it('throws when an unauthorized caller transfers captaincy and RLS matches no rows', async () => {
    const tables = {
      teams: [teamRow()],
      team_members: [
        { team_id: 't_phantom', player_id: 'p_you', role: 'captain' },
        { team_id: 't_phantom', player_id: 'p_3', role: 'member' },
      ],
    }
    const repository = createSupabaseRepository(fakeClient(tables, [], 'user-1', {
      teams: () => false,
    }))

    await expect(repository.transferCaptaincy('t_phantom', 'p_3')).rejects.toThrow('cannot transfer')
    expect(tables.teams[0].captain_id).toBe('p_you')
  })
})
