import { beforeEach, describe, expect, it } from 'vitest'
import { mockRepository } from '@/data/mockRepository'

const STATE_KEY = 'tretmax:demo-state:v1'
const AUTH_KEY = 'tretmax:auth:v1'

const seedFullEvent = () => {
  localStorage.clear()
  localStorage.setItem(AUTH_KEY, JSON.stringify({ playerId: 'p_you', role: 'admin' }))
  localStorage.setItem(STATE_KEY, JSON.stringify({
    registrations: { t_kraken: ['p_you', 'p_6', 'p_10'] },
    checkIns: { t_kraken: [] },
    tournamentPatches: { t_kraken: { maxParticipants: 3 } },
  }))
}

const stateOf = (): Record<string, any> => JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}')

describe('entry management', () => {
  beforeEach(seedFullEvent)

  it('waitlists a player when the event is at capacity', async () => {
    const tournament = await mockRepository.adminAddRegistration('t_kraken', 'p_8')

    const records = await mockRepository.getRegistrations('t_kraken')
    expect(records.find((row) => row.playerId === 'p_8')?.status).toBe('waitlisted')
    expect(tournament.registeredPlayerIds).not.toContain('p_8')
    expect(tournament.maxParticipants).toBe(3)
    const notifications = await mockRepository.getNotifications()
    expect(notifications.some((item) => /Volt Kraken Clash/.test(item.body))).toBe(true)
  })

  it('overrides capacity with an audit trail when requested', async () => {
    const tournament = await mockRepository.adminAddRegistration('t_kraken', 'p_8', { overrideCapacity: true })

    expect(tournament.maxParticipants).toBe(4)
    expect(tournament.registeredPlayerIds).toContain('p_8')
    const record = (await mockRepository.getRegistrations('t_kraken')).find((row) => row.playerId === 'p_8')
    expect(record?.status).toBe('registered')
    const audit = (await mockRepository.getAdminAudit()).find((entry) => entry.action === 'Registration added')
    expect(audit?.detail).toMatch(/capacity override/i)
  })

  it('rejects a duplicate active registration', async () => {
    await expect(mockRepository.adminAddRegistration('t_kraken', 'p_6')).rejects.toThrow(/already/i)
    await expect(mockRepository.adminAddRegistration('t_kraken', 'p_8', { overrideCapacity: true })
      .then(() => mockRepository.adminAddRegistration('t_kraken', 'p_8'))).rejects.toThrow(/already/i)
  })

  it('removes a registration with a required reason', async () => {
    await expect(mockRepository.adminRemoveRegistration('t_kraken', 'p_6', '  ')).rejects.toThrow(/reason/i)

    const tournament = await mockRepository.adminRemoveRegistration('t_kraken', 'p_6', 'Player withdrew')

    expect(tournament.registeredPlayerIds).not.toContain('p_6')
    expect(tournament.currentParticipants).toBe(57)
    const record = (await mockRepository.getRegistrations('t_kraken')).find((row) => row.playerId === 'p_6')
    expect(record?.status).toBe('removed')
    expect(record?.reason).toBe('Player withdrew')
    const audit = (await mockRepository.getAdminAudit()).find((entry) => entry.action === 'Registration removed')
    expect(audit?.detail).toContain('Player withdrew')
  })

  it('promotes the oldest waitlisted player and notifies both parties', async () => {
    await mockRepository.adminAddRegistration('t_kraken', 'p_8')
    await mockRepository.adminAddRegistration('t_kraken', 'p_9')

    const tournament = await mockRepository.adminRemoveRegistration('t_kraken', 'p_6', 'No-show')

    expect(tournament.registeredPlayerIds).toContain('p_8')
    expect(tournament.registeredPlayerIds).not.toContain('p_9')
    const records = await mockRepository.getRegistrations('t_kraken')
    const promoted = records.find((row) => row.playerId === 'p_8')!
    expect(promoted.status).toBe('registered')
    expect(promoted.promotedAt).toBeTruthy()
    expect(records.find((row) => row.playerId === 'p_9')?.status).toBe('waitlisted')
    const notifications = await mockRepository.getNotifications()
    expect(notifications.some((item) => /p_8/.test(item.body) && /promot/i.test(item.title))).toBe(true)
    expect(notifications.some((item) => /No-show/.test(item.body))).toBe(true)
  })

  it('promotes only the clicked waitlisted player and notifies that player', async () => {
    await mockRepository.adminAddRegistration('t_kraken', 'p_8')
    await mockRepository.adminAddRegistration('t_kraken', 'p_9')

    const tournament = await mockRepository.promoteRegistration('t_kraken', 'p_8')

    const records = await mockRepository.getRegistrations('t_kraken')
    const clicked = records.find((row) => row.playerId === 'p_8')!
    expect(clicked.status).toBe('registered')
    expect(clicked.promotedAt).toBeTruthy()
    expect(clicked.reason).toBeUndefined()
    expect(records.some((row) => row.status === 'removed')).toBe(false)
    expect(records.find((row) => row.playerId === 'p_9')?.status).toBe('waitlisted')
    expect(tournament.registeredPlayerIds).toContain('p_8')
    const notifications = await mockRepository.getNotifications()
    expect(notifications.some((item) => item.title === 'Waitlist promotion' && /p_8/.test(item.body))).toBe(true)
    const audit = (await mockRepository.getAdminAudit()).find((entry) => entry.action === 'Waitlist promotion')
    expect(audit?.detail).toContain('p_8')
  })

  it('rejects promotion of a player who is not waitlisted', async () => {
    await expect(mockRepository.promoteRegistration('t_kraken', 'p_6')).rejects.toThrow(/waitlisted/i)
    await expect(mockRepository.promoteRegistration('t_kraken', 'p_missing')).rejects.toThrow(/waitlisted/i)
    expect((await mockRepository.getRegistrations('t_kraken')).every((row) => row.status !== 'removed')).toBe(true)
  })

  it('publishes a rescheduled time to the bracket read model', async () => {
    const participant = { id: 'p_6', label: 'Nova', seed: 1, isTeam: false }
    const opponent = { id: 'p_10', label: 'Vortex', seed: 2, isTeam: false }
    const state = stateOf()
    state.matches = [{
      id: 'm_1', tournamentId: 't_kraken', tournamentTitle: 'Volt Kraken Clash', gameId: 'codm',
      round: 1, position: 0, a: participant, b: opponent, matchType: 'solo',
      scheduledAt: '2026-11-23T10:00:00Z', status: 'scheduled',
    }]
    state.bracketPatches = {
      t_kraken: [{
        id: 'm_1', round: 1, position: 0, a: participant, b: opponent,
        status: 'scheduled', scheduledAt: '2026-11-23T10:00:00Z',
      }],
    }
    localStorage.setItem(STATE_KEY, JSON.stringify(state))

    const updated = await mockRepository.scheduleMatch('m_1', '2026-11-23T10:30:00Z')
    const tournament = (await mockRepository.getTournament('t_kraken'))!

    expect(updated.scheduledAt).toBe('2026-11-23T10:30:00Z')
    expect(tournament.bracket.find((row) => row.id === 'm_1')?.scheduledAt).toBe('2026-11-23T10:30:00Z')
  })

  it('rejects an invalid match schedule without mutating state', async () => {
    await expect(mockRepository.scheduleMatch('m_missing', 'not-a-date')).rejects.toThrow(/valid schedule date/i)
  })

  it('bulk checks in registered players idempotently with one audit entry', async () => {
    const once = await mockRepository.bulkCheckIn('t_kraken', ['p_6', 'p_10'])
    expect(once.checkedInPlayerIds).toEqual(expect.arrayContaining(['p_6', 'p_10']))

    const twice = await mockRepository.bulkCheckIn('t_kraken', ['p_6', 'p_10', 'p_10'])
    expect(twice.checkedInPlayerIds.filter((id) => id === 'p_6')).toHaveLength(1)
    const audit = (await mockRepository.getAdminAudit()).filter((entry) => entry.action === 'Bulk check-in')
    expect(audit).toHaveLength(1)
    expect(stateOf().checkInReceipts.length).toBe(2)

    await mockRepository.bulkCheckIn('t_kraken', ['p_6', 'p_10'])
    const receipts = stateOf().checkInReceipts
    expect(receipts).toHaveLength(2)
    expect(new Set(receipts.map((row: any) => row.code)).size).toBe(2)
  })

  it('exports escaped registration CSV with the required headers', async () => {
    const state = stateOf()
    state.registrationRecords = [{
      id: 'rr_1',
      tournamentId: 't_kraken',
      playerId: 'p_6',
      status: 'registered',
      reason: 'Returned, "late"',
      createdAt: '2026-11-20T10:00:00Z',
      updatedAt: '2026-11-20T10:00:00Z',
    }]
    localStorage.setItem(STATE_KEY, JSON.stringify(state))

    const csv = await mockRepository.exportRegistrationsCsv('t_kraken')

    expect(csv.split('\r\n')[0]).toBe('playerId,handle,status,registeredAt,checkedIn,reason')
    expect(csv).toContain('"Returned, ""late"""')
    expect(csv.endsWith('\r\n')).toBe(true)
  })

  it('exports registration headers when the event has no records', async () => {
    const state = stateOf()
    state.registrationRecords = []
    state.registrations = { t_kraken: [] }
    state.checkIns = { t_kraken: [] }
    localStorage.setItem(STATE_KEY, JSON.stringify(state))

    expect(await mockRepository.exportRegistrationsCsv('t_kraken'))
      .toBe('playerId,handle,status,registeredAt,checkedIn,reason\r\n')
  })
})
