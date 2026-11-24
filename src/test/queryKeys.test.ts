import { partialMatchKey, QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { queryKeys } from '@/lib/query'

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

/**
 * Invalidation is prefix matching: only a root key reaches every scoped cache
 * entry. A builder that embeds a filter object is not itself a root key.
 */
async function expectRootInvalidates(rootKey: readonly unknown[], scopedKey: readonly unknown[]) {
  const client = newClient()
  client.setQueryData(scopedKey, [])
  const scoped = client.getQueryCache().find({ queryKey: scopedKey })!
  await client.invalidateQueries({ queryKey: rootKey })
  expect(scoped.state.isInvalidated, `${JSON.stringify(rootKey)} should invalidate ${JSON.stringify(scopedKey)}`).toBe(true)
}

describe('root query keys', () => {
  it('exposes a stable root key for every filter-based query family', () => {
    expect(queryKeys.tournamentsRoot).toEqual(['tournaments'])
    expect(queryKeys.leaderboardsRoot).toEqual(['leaderboards'])
    expect(queryKeys.matchesRoot).toEqual(['matches'])
    expect(queryKeys.roomsRoot).toEqual(['rooms'])
    expect(queryKeys.standingSnapshotsRoot).toEqual(['standing-snapshots'])
    expect(queryKeys.schedulingConflictsRoot).toEqual(['scheduling-conflicts'])
    expect(queryKeys.approvalsRoot).toEqual(['admin', 'approvals'])
    expect(queryKeys.auditExportRoot).toEqual(['admin', 'audit-export'])
    expect(queryKeys.joinDetailsRoot).toEqual(['join-details'])
    expect(queryKeys.verificationRequestsRoot).toEqual(['verification-requests'])
    expect(queryKeys.refereeConflictsRoot).toEqual(['referee-conflicts'])
    expect(queryKeys.ownDataRoot).toEqual(['own-data'])
  })

  it('invalidates a game-filtered tournaments list through the root key', async () => {
    const filteredKey = queryKeys.tournaments({ gameId: 'g1', status: 'live' })
    await expectRootInvalidates(queryKeys.tournamentsRoot, filteredKey)
  })

  it('invalidates scoped cache entries across every filter-based family', async () => {
    await expectRootInvalidates(queryKeys.leaderboardsRoot, queryKeys.leaderboards('g1'))
    await expectRootInvalidates(queryKeys.matchesRoot, queryKeys.matches('t1'))
    await expectRootInvalidates(queryKeys.roomsRoot, queryKeys.rooms({ tournamentId: 't1' }))
    await expectRootInvalidates(queryKeys.standingSnapshotsRoot, queryKeys.standingSnapshots('t1'))
    await expectRootInvalidates(queryKeys.schedulingConflictsRoot, queryKeys.schedulingConflicts({ playerId: 'p1' }))
    await expectRootInvalidates(queryKeys.approvalsRoot, queryKeys.approvals('pending'))
    await expectRootInvalidates(queryKeys.auditExportRoot, queryKeys.auditExport({ from: '2026-01-01' }))
    await expectRootInvalidates(queryKeys.joinDetailsRoot, queryKeys.joinDetails('t1', 'm1'))
    await expectRootInvalidates(queryKeys.verificationRequestsRoot, queryKeys.verificationRequests('pending'))
    await expectRootInvalidates(queryKeys.refereeConflictsRoot, queryKeys.refereeConflicts('m1', 'p1'))
    await expectRootInvalidates(queryKeys.ownDataRoot, queryKeys.ownData('csv'))
  })

  it('a coarse scoped key misses an entry that the root key reaches', async () => {
    // joinDetails('t1') carries the 'tournament' sentinel and never matches a
    // match-scoped 't1/m1' entry; the root key reaches both scopes.
    const client = newClient()
    const scopedKey = queryKeys.joinDetails('t1', 'm1')
    client.setQueryData(scopedKey, { roomId: 'r1' })
    const scoped = client.getQueryCache().find({ queryKey: scopedKey })!

    await client.invalidateQueries({ queryKey: queryKeys.joinDetails('t1') })
    expect(scoped.state.isInvalidated).toBe(false)

    await client.invalidateQueries({ queryKey: queryKeys.joinDetailsRoot })
    expect(scoped.state.isInvalidated).toBe(true)
  })

  it('the old empty-filter key misses a filterless tournaments key that the root key reaches', () => {
    // queryKeys.tournaments() is ['tournaments', undefined]; the old
    // queryKeys.tournaments({}) is ['tournaments', {}], which does not
    // partially match an undefined filter slot.
    const filterless = queryKeys.tournaments()
    expect(partialMatchKey(filterless, queryKeys.tournaments({}))).toBe(false)
    expect(partialMatchKey(filterless, queryKeys.tournamentsRoot)).toBe(true)
  })
})
