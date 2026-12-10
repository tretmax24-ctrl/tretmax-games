import { beforeEach, describe, expect, it } from 'vitest'
import { demoPlayerId, loadState, mockRepository, saveState } from '@/data/mockRepository'
import type { RoomAssignment } from '@/types'

type RoomInput = Omit<RoomAssignment, 'id' | 'createdAt'>

const SESSION_KEY = 'tretmax:auth:v1'
const OPENS_AT = '2026-11-20T18:00:00.000Z'
const CLOSES_AT = '2026-11-20T20:00:00.000Z'

const setSession = (playerId: string, role: 'admin' | 'player' = 'admin') => {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ playerId, role, email: 'ops@tretmax.local' }))
}

const roomInput = (overrides: Partial<RoomInput> = {}): RoomInput => ({
  scope: 'tournament',
  tournamentId: 't_kraken',
  roomId: 'arena-1',
  joinLink: 'https://play.tretmax.local/join/arena-1',
  opensAt: OPENS_AT,
  closesAt: CLOSES_AT,
  ...overrides,
})

const seedMatches = () => {
  const state = loadState() as any
  state.matches = [
    { id: 'm_a', tournamentId: 't_kraken', tournamentTitle: 'Volt Kraken Clash' },
    { id: 'm_b', tournamentId: 't_kraken', tournamentTitle: 'Volt Kraken Clash' },
  ]
  saveState(state)
}

beforeEach(() => {
  localStorage.clear()
  setSession(demoPlayerId)
})

describe('room assignment (local workspace)', () => {
  it('assigns a room and appends a single audit entry', async () => {
    const auditBefore = loadState().audit.length

    const created = await mockRepository.setRoomAssignment(roomInput())

    expect(created).toMatchObject({
      scope: 'tournament',
      tournamentId: 't_kraken',
      roomId: 'arena-1',
      joinLink: 'https://play.tretmax.local/join/arena-1',
      opensAt: OPENS_AT,
      closesAt: CLOSES_AT,
    })
    expect(created.id).toEqual(expect.any(String))
    expect(created.createdAt).toEqual(expect.any(String))
    expect(await mockRepository.getRoomAssignments({ tournamentId: 't_kraken' })).toEqual([
      expect.objectContaining({ id: created.id }),
    ])
    expect(loadState().audit).toHaveLength(auditBefore + 1)
    expect(loadState().audit[0]).toMatchObject({ action: 'Room assigned', target: 'Volt Kraken Clash' })
  })

  it('rejects a duplicate room id for the same scope and tournament', async () => {
    await mockRepository.setRoomAssignment(roomInput())

    await expect(mockRepository.setRoomAssignment(roomInput())).rejects.toThrow(/already assigned/i)
    expect(await mockRepository.getRoomAssignments({ tournamentId: 't_kraken' })).toHaveLength(1)
  })

  it('rejects a room window that does not open before it closes', async () => {
    await expect(mockRepository.setRoomAssignment(roomInput({
      opensAt: CLOSES_AT,
      closesAt: OPENS_AT,
    }))).rejects.toThrow(/open before it closes/i)
  })

  it('rejects a match-scoped room for a match outside the tournament', async () => {
    seedMatches()

    await expect(mockRepository.setRoomAssignment(roomInput({
      scope: 'match',
      matchId: 'm_unknown',
    }))).rejects.toThrow(/match not found/i)
  })

  it('assigns one room per selected match and is idempotent for an unchanged prefix', async () => {
    seedMatches()
    const bulk = {
      tournamentId: 't_kraken',
      matchIds: ['m_a', 'm_b'],
      roomPrefix: 'bracket',
      joinLinkBase: 'https://play.tretmax.local/join/',
      opensAt: OPENS_AT,
      closesAt: CLOSES_AT,
    }

    const first = await mockRepository.bulkAssignRooms(bulk)
    expect(first.map((row) => row.roomId)).toEqual(['bracket-1', 'bracket-2'])
    expect(first.map((row) => row.matchId)).toEqual(['m_a', 'm_b'])
    expect(first.every((row) => row.scope === 'match')).toBe(true)

    const auditAfterFirst = loadState().audit.length
    const second = await mockRepository.bulkAssignRooms(bulk)
    expect(second.map((row) => row.id)).toEqual(first.map((row) => row.id))
    expect(loadState().audit).toHaveLength(auditAfterFirst)
    expect(await mockRepository.getRoomAssignments({ tournamentId: 't_kraken', matchId: 'm_b' })).toEqual([
      expect.objectContaining({ roomId: 'bracket-2' }),
    ])
  })

  it('does not let a player session assign rooms', async () => {
    setSession('p_3', 'player')

    await expect(mockRepository.setRoomAssignment(roomInput())).rejects.toThrow(/organiser/i)
  })
})
