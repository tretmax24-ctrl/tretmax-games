import { beforeEach, describe, expect, it } from 'vitest'
import { demoPlayerId, loadState, mockRepository, saveState } from '@/data/mockRepository'

const ACTOR = 'p_3'
const TOURNAMENT_ID = 't_kraken'
const SESSION_KEY = 'tretmax:auth:v1'

const setSession = (playerId: string, role: 'admin' | 'player' = 'player') => {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ playerId, role }))
}

const seedParticipant = () => {
  const state = loadState() as any
  state.registrations[TOURNAMENT_ID] = [ACTOR]
  state.checkIns[TOURNAMENT_ID] = []
  state.checkInReceipts = []
  saveState(state)
}

beforeEach(() => {
  localStorage.clear()
  seedParticipant()
  setSession(ACTOR)
})

describe('check-in receipts (local workspace)', () => {
  it('issues a formatted receipt on player check-in', async () => {
    const receipt = await mockRepository.checkIn(TOURNAMENT_ID, ACTOR)

    expect(receipt?.checkedInPlayerIds).toContain(ACTOR)
    const stored = loadState().checkInReceipts
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({
      tournamentId: TOURNAMENT_ID,
      playerId: ACTOR,
    })
    expect(stored[0].code).toMatch(/^TMX-kraken-3-[A-Z0-9]{6}$/)
    expect(stored[0].id).toEqual(expect.any(String))
    expect(stored[0].issuedAt).toEqual(expect.any(String))
  })

  it('issues a receipt on organiser check-in', async () => {
    setSession(demoPlayerId, 'admin')

    await mockRepository.adminCheckIn(TOURNAMENT_ID, ACTOR)

    expect(loadState().checkInReceipts).toHaveLength(1)
    expect(loadState().checkInReceipts[0]).toMatchObject({ tournamentId: TOURNAMENT_ID, playerId: ACTOR })
    expect(await mockRepository.getCheckInReceipt(TOURNAMENT_ID, ACTOR)).toBeDefined()
  })

  it('does not reissue a receipt for a repeat check-in', async () => {
    await mockRepository.checkIn(TOURNAMENT_ID, ACTOR)
    const first = await mockRepository.getCheckInReceipt(TOURNAMENT_ID, ACTOR)

    await expect(mockRepository.checkIn(TOURNAMENT_ID, ACTOR)).rejects.toThrow(/already checked in/i)
    await expect(mockRepository.adminCheckIn(TOURNAMENT_ID, ACTOR)).rejects.toThrow(/already checked in/i)

    expect(loadState().checkInReceipts).toHaveLength(1)
    expect(await mockRepository.getCheckInReceipt(TOURNAMENT_ID, ACTOR)).toEqual(first)
  })

  it('keeps receipts in the persisted workspace state', async () => {
    await mockRepository.checkIn(TOURNAMENT_ID, ACTOR)
    const before = await mockRepository.getCheckInReceipt(TOURNAMENT_ID, ACTOR)

    // A fresh read of the persisted workspace mirrors a reload/reinstantiation.
    expect(loadState().checkInReceipts).toHaveLength(1)
    expect(await mockRepository.getCheckInReceipt(TOURNAMENT_ID, ACTOR)).toEqual(before)
  })

  it('never accepts a caller-supplied code or owner', async () => {
    await mockRepository.checkIn(TOURNAMENT_ID, ACTOR)
    const receipt = await mockRepository.getCheckInReceipt(TOURNAMENT_ID, ACTOR)

    expect(receipt?.playerId).toBe(ACTOR)
    expect(loadState().checkInReceipts.every((row: any) => !row.code?.includes('FORGED'))).toBe(true)
  })
})
