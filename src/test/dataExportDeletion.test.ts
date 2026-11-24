import { beforeEach, describe, expect, it } from 'vitest'
import { mockRepository } from '@/data/mockRepository'
import type { Player } from '@/types'

const STATE_KEY = 'tretmax:demo-state:v1'
const AUTH_KEY = 'tretmax:auth:v1'

const resetWorkspace = () => {
  localStorage.clear()
  localStorage.setItem(AUTH_KEY, JSON.stringify({ playerId: 'p_you', role: 'player' }))
}

const readState = (): Record<string, any> => JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}')

const seedOwnData = () => localStorage.setItem(STATE_KEY, JSON.stringify({
  registrations: { t_kraken: ['p_you', 'p_2'] },
  checkIns: { t_kraken: ['p_you'] },
  playerPatches: {
    p_you: {
      avatarUrl: 'data:image/png;base64,AAAA',
      socialLinks: [{ label: 'Stream', url: 'https://example.com/you' }],
      privacy: { profileVisibility: 'friends', hideStats: false, hideFromSearch: true },
    },
  },
}))

describe('own data export', () => {
  beforeEach(() => {
    resetWorkspace()
    seedOwnData()
  })

  it('exports a stable JSON object with every required section', async () => {
    const json = await mockRepository.exportOwnData('p_you', 'json')
    const data = JSON.parse(json)

    expect(Object.keys(data)).toEqual([
      'player', 'teams', 'registrations', 'checkedIn', 'notifications', 'matches', 'verificationRequests',
    ])
    expect(data.player.id).toBe('p_you')
    expect(data.player.avatarUrl).toBe('data:image/png;base64,AAAA')
    expect(data.teams.every((team: any) => team.memberIds.includes('p_you'))).toBe(true)
    expect(data.registrations).toContainEqual({ tournamentId: 't_kraken', status: 'registered' })
    expect(data.checkedIn).toContain('t_kraken')
    expect(Array.isArray(data.notifications)).toBe(true)
    expect(Array.isArray(data.matches)).toBe(true)
    expect(Array.isArray(data.verificationRequests)).toBe(true)
    expect(json).toBe(JSON.stringify(data, null, 2))
  })

  it('never exports another player\'s teams, registrations or requests', async () => {
    await mockRepository.submitVerificationRequest('p_you', 'My own proof')
    await mockRepository.submitVerificationRequest('p_2', 'Another player proof')
    const state = readState()
    state.verificationRequests.push({
      id: 'vr_other', playerId: 'p_2', proofNote: 'Other', status: 'pending', submittedAt: new Date().toISOString(),
    })
    localStorage.setItem(STATE_KEY, JSON.stringify(state))

    const data = JSON.parse(await mockRepository.exportOwnData('p_you', 'json'))

    expect(data.verificationRequests).toHaveLength(1)
    expect(data.verificationRequests.every((request: any) => request.playerId === 'p_you')).toBe(true)
    expect(JSON.stringify(data)).not.toContain('Another player proof')
    expect(data.teams.every((team: any) => !team.memberIds.includes('p_2') || team.memberIds.includes('p_you'))).toBe(true)
  })

  it('does not export another player\'s notifications from JSON or CSV', async () => {
    await mockRepository.submitVerificationRequest('p_you', 'My own proof')
    const ownNotification = (await mockRepository.getNotifications())[0]
    await mockRepository.submitVerificationRequest('p_2', 'Another player proof')
    const otherNotification = (await mockRepository.getNotifications())
      .find((item) => item.id !== ownNotification.id)!

    expect(ownNotification.id).toBeTruthy()
    expect(otherNotification.id).toBeTruthy()

    const json = await mockRepository.exportOwnData('p_you', 'json')
    const csv = await mockRepository.exportOwnData('p_you', 'csv')

    expect(json).toContain(ownNotification.id)
    expect(csv).toContain(ownNotification.id)
    expect(json).not.toContain(otherNotification.id)
    expect(json).not.toContain(otherNotification.body)
    expect(csv).not.toContain(otherNotification.id)
    expect(csv).not.toContain(otherNotification.body)
  })

  it('emits CSV rows with a section column', async () => {
    const csv = await mockRepository.exportOwnData('p_you', 'csv')

    expect(csv.split('\r\n')[0]).toBe('section,field,value')
    expect(csv).toContain('player,handle,')
    expect(csv).toContain('registrations,t_kraken,registered')
    expect(csv).toContain('checkedIn,t_kraken,')
    expect(csv).not.toContain('vr_other')
  })
})

describe('account deletion and anonymisation', () => {
  beforeEach(() => {
    resetWorkspace()
    seedOwnData()
  })

  it('requires the exact DELETE confirmation', async () => {
    await expect(mockRepository.requestAccountDeletion('p_you', 'delete')).rejects.toThrow('Type DELETE to confirm')
    await expect(mockRepository.requestAccountDeletion('p_you', 'DELETE NOW')).rejects.toThrow('Type DELETE to confirm')

    expect((await mockRepository.getPlayer('p_you'))?.handle).toBe('KampalaKid')
    expect(readState().deletedPlayerIds ?? []).toEqual([])
  })

  it('anonymises the player row without deleting audit history', async () => {
    const auditBefore = (await mockRepository.getAdminAudit()).length
    await mockRepository.submitVerificationRequest('p_you', 'Proof ref 1')

    await mockRepository.requestAccountDeletion('p_you', 'DELETE')

    const player = (await mockRepository.getPlayer('p_you'))! as Player
    expect(player.handle).toMatch(/^deleted-/)
    expect(player.handle).not.toContain('KampalaKid')
    expect(player.bio).toBe('')
    expect(player.socialLinks).toEqual([])
    expect(player.gameIds).toEqual([])
    expect(player.teamIds).toEqual([])
    expect(player.avatarUrl).toBeUndefined()
    expect(Date.parse(player.deletedAt!)).toBeGreaterThan(0)
    expect(readState().deletedPlayerIds).toContain('p_you')
    expect((await mockRepository.getAdminAudit()).length).toBeGreaterThan(auditBefore)
    expect((await mockRepository.getAdminAudit()).some((entry) => entry.action === 'Account deleted')).toBe(true)
  })

  it('removes memberships and registrations and blanks notifications', async () => {
    const state = readState()
    state.notifications = [{ id: 'n_own', type: 'team', title: 'Old', body: 'Private text', createdAt: new Date().toISOString(), read: false }]
    localStorage.setItem(STATE_KEY, JSON.stringify(state))

    await mockRepository.requestAccountDeletion('p_you', 'DELETE')

    const after = readState()
    expect(after.teams.every((team: any) => !team.memberIds.includes('p_you'))).toBe(true)
    expect(after.teamMemberships.some((row: any) => row.playerId === 'p_you')).toBe(false)
    expect(after.registrations.t_kraken).not.toContain('p_you')
    expect(after.checkIns.t_kraken).not.toContain('p_you')
    expect(after.registrationRecords ?? []).toEqual([])
    expect((await mockRepository.getNotifications()).every((item) => item.read && item.body === '')).toBe(true)
    expect(await mockRepository.isHandleAvailable('deleted-you')).toBe(false)
  })

  it('is idempotent on a repeat request', async () => {
    await mockRepository.requestAccountDeletion('p_you', 'DELETE')
    const afterFirst = readState()
    const auditCount = afterFirst.audit.length

    await mockRepository.requestAccountDeletion('p_you', 'DELETE')

    const afterSecond = readState()
    expect(afterSecond.audit).toHaveLength(auditCount)
    expect(afterSecond.deletedPlayerIds.filter((id: string) => id === 'p_you')).toHaveLength(1)
  })
})
