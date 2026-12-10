import { beforeEach, describe, expect, it } from 'vitest'
import { mockRepository } from '@/data/mockRepository'
import { createSupabaseRepository, mapStaffAssignment, type RepositoryClient } from '@/data/supabaseRepository'
import type { StaffAssignment } from '@/types'

const STATE_KEY = 'tretmax:demo-state:v1'
const AUTH_KEY = 'tretmax:auth:v1'
const PAST = '2020-01-01T00:00:00.000Z'
const FUTURE = '2099-01-01T00:00:00.000Z'

const resetWorkspace = () => {
  localStorage.clear()
  localStorage.setItem(AUTH_KEY, JSON.stringify({ playerId: 'p_you', role: 'admin' }))
}

const readState = (): Record<string, any> => JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}')

describe('staff role expiry', () => {
  beforeEach(resetWorkspace)

  it('keeps permanent assignments available on read', async () => {
    await mockRepository.setStaffAssignment({ userId: 'p_staff', role: 'match_referee', createdAt: undefined } as never)

    expect((await mockRepository.getStaffAssignments()).map((item) => item.userId)).toEqual(['p_staff'])
  })

  it('revokes an expired assignment on read and records an OLD-based audit entry', async () => {
    await mockRepository.setStaffAssignment({
      userId: 'p_temp', role: 'tournament_manager', tournamentId: 't_kraken', expiresAt: PAST,
    })

    expect(await mockRepository.getStaffAssignments()).toEqual([])
    expect(readState().staffAssignments).toEqual([])
    expect(readState().expiredRoleRevocations).toEqual([{
      userId: 'p_temp', role: 'tournament_manager', tournamentId: 't_kraken', revokedAt: expect.any(String),
    }])
    const audit = (await mockRepository.getAdminAudit()).find((entry) => entry.action === 'Staff role expired')
    expect(audit?.target).toBe('p_temp')
    expect(audit?.detail).toContain('tournament_manager')
  })

  it('revokes only due rows for an explicit clock and returns the revoked rows', async () => {
    await mockRepository.setStaffAssignment({ userId: 'p_due', role: 'match_referee', expiresAt: '2026-11-24T10:00:00Z' })
    await mockRepository.setStaffAssignment({ userId: 'p_later', role: 'match_referee', expiresAt: FUTURE })
    await mockRepository.setStaffAssignment({ userId: 'p_permanent', role: 'finance_officer' })

    const revoked = await mockRepository.revokeExpiredStaffAssignments('2026-11-24T10:00:00.000Z')

    expect(revoked.map((item) => item.userId)).toEqual(['p_due'])
    expect((await mockRepository.getStaffAssignments()).map((item) => item.userId).sort())
      .toEqual(['p_later', 'p_permanent'])
  })

  it('maps an expiring Supabase row and calls the permitted revoke RPC with real deletion', async () => {
    expect(mapStaffAssignment({
      id: 'sa_1', user_id: 'p_temp', role: 'match_referee', tournament_id: 't_kraken',
      created_at: '2026-11-01T00:00:00Z', expires_at: PAST,
    })).toMatchObject({ userId: 'p_temp', expiresAt: PAST })

    const rows: any[] = [{
      id: 'sa_1', user_id: 'p_temp', role: 'match_referee', tournament_id: 't_kraken',
      created_at: '2026-11-01T00:00:00Z', expires_at: PAST,
    }]
    const rpcCalls: Array<{ name: string; args?: Record<string, unknown> }> = []
    const client: RepositoryClient = {
      from: (table: string) => {
        if (table !== 'staff_assignments') throw new Error(`Unexpected table ${table}`)
        return {
          delete: () => ({
            eq: async (_column: string, id: string) => {
              const index = rows.findIndex((row) => row.id === id)
              if (index >= 0) rows.splice(index, 1)
              return { data: null, error: null }
            },
          }),
        } as never
      },
      auth: { getUser: async () => ({ data: { id: 'owner-1' }, error: null }) },
      rpc: async <T>(name: string, args?: Record<string, any>) => {
        rpcCalls.push({ name, args })
        const revoked = rows.filter((row) => row.expires_at && row.expires_at <= (args?.p_now as string ?? new Date().toISOString()))
        for (const row of revoked) {
          const index = rows.indexOf(row)
          rows.splice(index, 1)
        }
        // An RPC returns raw database rows, just like supabase-js would.
        return { data: revoked as unknown as T, error: null }
      },
    }
    const repository = createSupabaseRepository(client)

    const revoked: StaffAssignment[] = await repository.revokeExpiredStaffAssignments('2026-11-24T00:00:00.000Z')

    expect(rpcCalls).toEqual([{
      name: 'revoke_expired_staff_assignments',
      args: { p_now: '2026-11-24T00:00:00.000Z' },
    }])
    expect(revoked.map((item) => item.userId)).toEqual(['p_temp'])
    expect(rows).toHaveLength(0)
  })

  it('surfaces a missing revoke RPC instead of pretending the role was removed', async () => {
    const client: RepositoryClient = {
      from: () => { throw new Error('A direct delete must not bypass the revoke RPC') },
      auth: { getUser: async () => ({ data: { id: 'owner-1' }, error: null }) },
      rpc: async <T>() => ({ data: null as unknown as T, error: { message: 'function revoke_expired_staff_assignments() does not exist' } }),
    }
    const repository = createSupabaseRepository(client)

    await expect(repository.revokeExpiredStaffAssignments()).rejects
      .toThrow('function revoke_expired_staff_assignments() does not exist')
  })
})
