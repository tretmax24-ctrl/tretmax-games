import { beforeEach, describe, expect, it } from 'vitest'
import { mockRepository } from '@/data/mockRepository'

const STATE_KEY = 'tretmax:demo-state:v1'
const AUTH_KEY = 'tretmax:auth:v1'

const resetWorkspace = () => {
  localStorage.clear()
  localStorage.setItem(AUTH_KEY, JSON.stringify({ playerId: 'p_you', role: 'admin' }))
}

const patchState = (value: Record<string, unknown>) =>
  localStorage.setItem(STATE_KEY, JSON.stringify(value))

const readState = (): Record<string, any> => JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}')

describe('tournament editing', () => {
  beforeEach(resetWorkspace)

  it('increments the version, stamps updatedAt and audits an edit with before/after fields', async () => {
    const before = await mockRepository.getTournament('t_kraken')
    expect(before?.version).toBe(1)

    const updated = await mockRepository.updateTournamentAsAdmin('t_kraken', {
      expectedVersion: 1,
      title: 'Volt Kraken Clash Finals',
    })

    expect(updated.version).toBe(2)
    expect(updated.title).toBe('Volt Kraken Clash Finals')
    expect(Date.parse(updated.updatedAt)).toBeGreaterThan(0)
    const audit = (await mockRepository.getAdminAudit()).find((entry) => entry.action === 'Tournament updated')
    expect(audit?.detail).toContain('Volt Kraken Clash')
    expect(audit?.detail).toContain('Volt Kraken Clash Finals')
    expect(audit?.detail).toContain('version 1 → 2')
  })

  it('rejects a stale expected version with the exact optimistic-lock message', async () => {
    await expect(mockRepository.updateTournamentAsAdmin('t_kraken', {
      expectedVersion: 99,
      title: 'Stale edit',
    })).rejects.toThrow('Tournament changed while you were editing')
    expect((await mockRepository.getTournament('t_kraken'))?.title).toBe('Volt Kraken Clash')
  })

  it('rejects short titles and end dates that do not follow the start', async () => {
    await expect(mockRepository.updateTournamentAsAdmin('t_kraken', {
      expectedVersion: 1, title: 'abc',
    })).rejects.toThrow(/at least 4 characters/)
    await expect(mockRepository.updateTournamentAsAdmin('t_kraken', {
      expectedVersion: 1,
      startDate: '2026-12-10T10:00:00Z',
      endDate: '2026-12-09T10:00:00Z',
    })).rejects.toThrow(/End date must be after the start date/)
  })

  it('round-trips rules, eligibility and featured through the hydrated tournament', async () => {
    const updated = await mockRepository.updateTournamentAsAdmin('t_kraken', {
      expectedVersion: 1,
      rules: ['Play fair', 'Submit evidence'],
      eligibility: ['Verified account'],
      featured: true,
    })

    expect(updated.rules).toEqual(['Play fair', 'Submit evidence'])
    expect(updated.eligibility).toEqual(['Verified account'])
    expect(updated.featured).toBe(true)
    expect((await mockRepository.getTournament('t_kraken'))?.rules).toEqual(['Play fair', 'Submit evidence'])
  })

  it('rejects a capacity below the registered count without a reason', async () => {
    const before = await mockRepository.getTournament('t_kraken')
    expect(before?.registeredPlayerIds.length).toBe(3)

    await expect(mockRepository.updateTournamentAsAdmin('t_kraken', {
      expectedVersion: 1, maxParticipants: 2,
    })).rejects.toThrow(/capacity reduction reason/i)
    await expect(mockRepository.updateTournamentAsAdmin('t_kraken', {
      expectedVersion: 1, maxParticipants: 2, capacityReductionReason: '   ',
    })).rejects.toThrow(/capacity reduction reason/i)
  })

  it('records a supplied capacity reduction reason in the audit detail', async () => {
    const updated = await mockRepository.updateTournamentAsAdmin('t_kraken', {
      expectedVersion: 1,
      maxParticipants: 2,
      capacityReductionReason: 'Venue downsized',
    })

    expect(updated.maxParticipants).toBe(2)
    const audit = (await mockRepository.getAdminAudit()).find((entry) => entry.action === 'Tournament updated')
    expect(audit?.detail).toContain('capacity reduction reason: Venue downsized')
  })

  it('notifies affected registered players about the edit', async () => {
    await mockRepository.updateTournamentAsAdmin('t_kraken', {
      expectedVersion: 1,
      description: 'Updated programme',
    })

    const notifications = await mockRepository.getNotifications()
    expect(notifications.some((item) => item.type === 'tournament' && /Volt Kraken Clash/.test(item.body))).toBe(true)
  })

  it('rejects edits from a non-organiser session', async () => {
    localStorage.setItem(AUTH_KEY, JSON.stringify({ playerId: 'p_you', role: 'player' }))
    await expect(mockRepository.updateTournamentAsAdmin('t_kraken', {
      expectedVersion: 1, title: 'Unauthorised edit',
    })).rejects.toThrow(/organiser/i)
  })

  it('hydrates version and updatedAt from persisted tournament patches for old workspaces', async () => {
    patchState({
      tournamentPatches: {
        t_kraken: { version: 7, updatedAt: '2026-11-23T00:00:00Z', rules: ['Persisted rule'] },
      },
    })

    const tournament = await mockRepository.getTournament('t_kraken')
    expect(tournament?.version).toBe(7)
    expect(tournament?.updatedAt).toBe('2026-11-23T00:00:00Z')
    expect(tournament?.rules).toEqual(['Persisted rule'])
    expect(readState().tournamentPatches.t_kraken.version).toBe(7)
  })
})
