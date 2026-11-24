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

  it('bulk checks in registered players idempotently with one audit entry', async () => {
    const once = await mockRepository.bulkCheckIn('t_kraken', ['p_6', 'p_10'])
    expect(once.checkedInPlayerIds).toEqual(expect.arrayContaining(['p_6', 'p_10']))

    const twice = await mockRepository.bulkCheckIn('t_kraken', ['p_6', 'p_10', 'p_10'])
    expect(twice.checkedInPlayerIds.filter((id) => id === 'p_6')).toHaveLength(1)
    const audit = (await mockRepository.getAdminAudit()).filter((entry) => entry.action === 'Bulk check-in')
    expect(audit).toHaveLength(1)
    expect(stateOf().checkInReceipts.length).toBe(2)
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
})
