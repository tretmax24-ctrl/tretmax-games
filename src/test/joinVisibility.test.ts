import { beforeEach, describe, expect, it } from 'vitest'
import { demoPlayerId, loadState, mockRepository, saveState } from '@/data/mockRepository'
import { createSupabaseRepository, type RepositoryClient } from '@/data/supabaseRepository'
import type { RoomAssignment } from '@/types'

type Row = Record<string, any>
type Tables = Record<string, Row[]>
type Operation = { table: string; op: string }

const SESSION_KEY = 'tretmax:auth:v1'
const TOURNAMENT_ID = 't_kraken'
const VIEWER = 'p_3'
const NON_PARTICIPANT = 'p_8'
const REFEREE = 'p_9'

const setSession = (playerId: string, role: 'admin' | 'player' = 'player') => {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ playerId, role }))
}

const isoAt = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString()

const assignment = (overrides: Partial<Omit<RoomAssignment, 'id' | 'createdAt'>> = {}) => ({
  scope: 'tournament' as const,
  tournamentId: TOURNAMENT_ID,
  roomId: 'join-room-1',
  joinLink: 'https://play.tretmax.local/join/join-room-1',
  opensAt: isoAt(-3_600_000),
  closesAt: isoAt(3_600_000),
  ...overrides,
})

const publishRoom = (overrides: Partial<Omit<RoomAssignment, 'id' | 'createdAt'>> = {}) => {
  setSession(demoPlayerId, 'admin')
  return mockRepository.setRoomAssignment(assignment(overrides))
}

const setParticipants = (playerIds: string[]) => {
  const state = loadState() as any
  state.registrations[TOURNAMENT_ID] = playerIds
  state.checkIns[TOURNAMENT_ID] = []
  saveState(state)
}

class VisibilityQuery {
  private filters: Array<{ column: string; value: unknown }> = []

  constructor(
    private readonly tables: Tables,
    private readonly table: string,
    private readonly log: Operation[],
  ) {
    if (!tables[table]) tables[table] = []
  }

  select() { this.log.push({ table: this.table, op: 'select' }); return this }
  eq(column: string, value: unknown) { this.filters.push({ column, value }); return this }
  gte() { return this }
  order() { return this }
  maybeSingle() { return Promise.resolve({ data: this.rows()[0] ?? null, error: null }) }

  private rows() {
    return this.tables[this.table].filter((row) =>
      this.filters.every((filter) => row[filter.column] === filter.value),
    )
  }

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: any) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve({ data: this.rows(), error: null }).then(onfulfilled, onrejected)
  }
}

const fakeClient = (tables: Tables, log: Operation[], userId = 'user-nonadmin'): RepositoryClient => ({
  from: (table: string) => new VisibilityQuery(tables, table, log) as unknown as ReturnType<RepositoryClient['from']>,
  auth: { getUser: async () => ({ data: userId ? { id: userId } : null, error: null }) },
})

beforeEach(() => {
  localStorage.clear()
})

describe('join detail visibility (local workspace)', () => {
  it('shows room details to a registered participant inside the window', async () => {
    await publishRoom()
    setParticipants([VIEWER])
    setSession(VIEWER)

    const details = await mockRepository.getJoinDetails({ tournamentId: TOURNAMENT_ID, playerId: VIEWER })

    expect(details).toMatchObject({
      available: true,
      roomId: 'join-room-1',
      joinLink: 'https://play.tretmax.local/join/join-room-1',
    })
    expect(details.opensAt).toEqual(expect.any(String))
    expect(details.closesAt).toEqual(expect.any(String))
  })

  it('hides room fields from a non-participant', async () => {
    await publishRoom()
    setParticipants([VIEWER])
    setSession(NON_PARTICIPANT)

    const details = await mockRepository.getJoinDetails({ tournamentId: TOURNAMENT_ID, playerId: NON_PARTICIPANT })

    expect(details.available).toBe(false)
    expect(details.unavailableReason).toBe('not-eligible')
    expect(details.roomId).toBe('')
    expect(details.joinLink).toBe('')
  })

  it('lets a trusted admin session see details even when the isAdmin hint is false', async () => {
    await publishRoom()
    setParticipants([])
    setSession(demoPlayerId, 'admin')

    const details = await mockRepository.getJoinDetails({
      tournamentId: TOURNAMENT_ID,
      playerId: demoPlayerId,
      isAdmin: false,
    })

    expect(details.available).toBe(true)
    expect(details.roomId).toBe('join-room-1')
  })

  it('lets a tournament-scoped referee see details from stored staff assignments', async () => {
    await publishRoom()
    setParticipants([])
    const state = loadState() as any
    state.staffAssignments = [{
      userId: REFEREE,
      role: 'match_referee',
      tournamentId: TOURNAMENT_ID,
      createdAt: isoAt(-10_000_000),
    }]
    saveState(state)
    setSession(REFEREE)

    const details = await mockRepository.getJoinDetails({ tournamentId: TOURNAMENT_ID, playerId: REFEREE })

    expect(details.available).toBe(true)
    expect(details.roomId).toBe('join-room-1')
  })

  it('hides the room id and link outside the UTC window', async () => {
    await publishRoom({ opensAt: isoAt(-7_200_000), closesAt: isoAt(-3_600_000) })
    setParticipants([VIEWER])
    setSession(VIEWER)

    const details = await mockRepository.getJoinDetails({ tournamentId: TOURNAMENT_ID, playerId: VIEWER })

    expect(details.available).toBe(false)
    expect(details.unavailableReason).toBe('outside-window')
    expect(details.roomId).toBe('')
    expect(details.joinLink).toBe('')
  })

  it('compares UTC instants rather than local calendar dates', async () => {
    const opensAt = isoAt(-1_800_000)
    const closesAt = isoAt(1_800_000)
    await publishRoom({ opensAt, closesAt })
    setParticipants([VIEWER])
    setSession(VIEWER)

    const details = await mockRepository.getJoinDetails({ tournamentId: TOURNAMENT_ID, playerId: VIEWER })

    expect(details.available).toBe(true)
    expect(new Date(details.opensAt).toISOString()).toBe(opensAt)
    expect(new Date(details.closesAt).toISOString()).toBe(closesAt)
  })

  it('reports an unassigned tournament without leaking fields', async () => {
    setParticipants([VIEWER])
    setSession(VIEWER)

    const details = await mockRepository.getJoinDetails({ tournamentId: TOURNAMENT_ID, playerId: VIEWER })

    expect(details).toEqual(expect.objectContaining({
      available: false,
      unavailableReason: 'not-assigned',
      roomId: '',
      joinLink: '',
    }))
  })
})

describe('join detail visibility parity', () => {
  it('ignores an isAdmin hint in both the mock and the RLS-backed Supabase path', async () => {
    await publishRoom()
    setParticipants([])
    setSession(NON_PARTICIPANT)

    const local = await mockRepository.getJoinDetails({
      tournamentId: TOURNAMENT_ID,
      playerId: NON_PARTICIPANT,
      isAdmin: true,
    })
    expect(local.available).toBe(false)
    expect(local.unavailableReason).toBe('not-eligible')
    expect(local.roomId).toBe('')

    const log: Operation[] = []
    const tables: Tables = {
      profiles: [{ user_id: 'user-nonadmin', player_id: NON_PARTICIPANT }],
      user_roles: [],
      staff_assignments: [],
      tournament_registrations: [],
      tournament_check_ins: [],
      // RLS denies the room row to this viewer; no privileged fetch is made.
      room_assignments: [],
    }
    const remote = createSupabaseRepository(fakeClient(tables, log))

    const details = await remote.getJoinDetails({
      tournamentId: TOURNAMENT_ID,
      playerId: NON_PARTICIPANT,
      isAdmin: true,
    })

    expect(details.available).toBe(false)
    expect(details.roomId).toBe('')
    expect(details.joinLink).toBe('')
    expect(log.some((entry) => entry.table === 'room_assignments' && entry.op === 'select')).toBe(true)
    expect(log.filter((entry) => entry.op !== 'select')).toEqual([])
  })
})
