import { beforeEach, describe, expect, it } from 'vitest'
import { createSupabaseRepository, type RepositoryClient } from '@/data/supabaseRepository'
import { mockRepository } from '@/data/mockRepository'
import type { Standing } from '@/types'

const STATE_KEY = 'tretmax:demo-state:v1'
const AUTH_KEY = 'tretmax:auth:v1'

const seed = (standings: Standing[]) => {
  localStorage.clear()
  localStorage.setItem(AUTH_KEY, JSON.stringify({ playerId: 'p_you', role: 'admin' }))
  localStorage.setItem(STATE_KEY, JSON.stringify({
    tournamentPatches: { t_kraken: { standings } },
  }))
}

const standings: Standing[] = [
  { rank: 1, participantId: 'p_you', label: 'KampalaKid', points: 12, wins: 4, losses: 0, prize: 'UGX 500,000' },
  { rank: 2, participantId: 'p_6', label: 'Nova, "Ace"', points: 9, wins: 3, losses: 1 },
]

describe('standings publishing', () => {
  beforeEach(() => seed(standings))

  it('publishes an immutable snapshot with the tournament standings and an audit entry', async () => {
    const snapshot = await mockRepository.publishStandings('t_kraken', 'Operations Admin')

    expect(snapshot.id).toMatch(/^snap_/)
    expect(snapshot.tournamentId).toBe('t_kraken')
    expect(snapshot.title).toBe('Volt Kraken Clash')
    expect(snapshot.publishedBy).toBe('Operations Admin')
    expect(snapshot.immutable).toBe(true)
    expect(snapshot.standings).toEqual(standings)
    expect((await mockRepository.getStandingSnapshot(snapshot.id))?.id).toBe(snapshot.id)
    expect((await mockRepository.getStandingSnapshots('t_kraken'))).toHaveLength(1)
    const audit = (await mockRepository.getAdminAudit()).find((entry) => entry.action === 'Standings published')
    expect(audit?.detail).toContain(snapshot.id)
  })

  it('refuses a second publish with the exact immutability message', async () => {
    await mockRepository.publishStandings('t_kraken', 'Operations Admin')

    await expect(mockRepository.publishStandings('t_kraken', 'Operations Admin'))
      .rejects.toThrow('Standings already published for this tournament')
    expect(await mockRepository.getStandingSnapshots('t_kraken')).toHaveLength(1)
  })

  it('returns undefined for an unknown public snapshot id', async () => {
    expect(await mockRepository.getStandingSnapshot('snap_missing')).toBeUndefined()
  })

  it('exports escaped standings CSV with the required columns', async () => {
    const snapshot = await mockRepository.publishStandings('t_kraken', 'Operations Admin')

    const csv = await mockRepository.exportStandingsCsv(snapshot.id)

    expect(csv.split('\r\n')[0]).toBe('rank,participantId,label,points,wins,losses,prize')
    expect(csv).toContain('"Nova, ""Ace"""')
    expect(csv.endsWith('\r\n')).toBe(true)
  })

  it('exports standings headers for a snapshot with no rows', async () => {
    const state = JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}')
    state.standingSnapshots = [{
      id: 'snap_empty', tournamentId: 't_kraken', title: 'Volt Kraken Clash',
      publishedAt: '2026-11-24T10:00:00Z', publishedBy: 'Operations Admin', immutable: true,
      standings: [],
    }]
    localStorage.setItem(STATE_KEY, JSON.stringify(state))

    expect(await mockRepository.exportStandingsCsv('snap_empty'))
      .toBe('rank,participantId,label,points,wins,losses,prize\r\n')
  })

  it('derives standings from completed matches when the event has no stored table', async () => {
    seed([])
    localStorage.setItem(STATE_KEY, JSON.stringify({
      ...JSON.parse(localStorage.getItem(STATE_KEY)!),
      matches: [
        { id: 'm_1', tournamentId: 't_kraken', tournamentTitle: 'Volt Kraken Clash', gameId: 'codm', round: 1, position: 0, a: { id: 'p_6', label: 'Nova', seed: 1, isTeam: false }, b: { id: 'p_10', label: 'Vortex', seed: 2, isTeam: false }, matchType: 'solo', scheduledAt: '2026-11-23T10:00:00Z', status: 'completed', winnerId: 'p_6', scoreA: 2, scoreB: 0 },
      ],
    }))

    const snapshot = await mockRepository.publishStandings('t_kraken', 'Operations Admin')

    expect(snapshot.standings.length).toBeGreaterThan(0)
    expect(snapshot.standings[0]).toMatchObject({ participantId: 'p_6', wins: 1, losses: 0 })
  })

  it('surfaces an RPC row failure without writing a snapshot through the Supabase seam', async () => {
    const rpcCalls: Array<{ name: string; args?: Record<string, unknown> }> = []
    const client: RepositoryClient = {
      from: (table: string) => {
        if (table === 'standings') {
          const data = standings.map((row) => ({
            rank: row.rank, participant_id: row.participantId, label: row.label,
            points: row.points, wins: row.wins, losses: row.losses,
            ...(row.prize ? { prize_amount: 500000, prize_currency: 'UGX' } : {}),
          }))
          return { select: () => ({ eq: () => ({ order: async () => ({ data, error: null }) }) }) } as any
        }
        throw new Error('unexpected table write')
      },
      auth: { getUser: async () => ({ data: { id: 'user-1' }, error: null }) },
      rpc: async (name: string, args?: Record<string, unknown>) => {
        rpcCalls.push({ name, args })
        throw new Error('snapshot row insert failed')
      },
    }
    const repo = createSupabaseRepository(client)

    await expect(repo.publishStandings('t_kraken', 'Operations Admin')).rejects.toThrow('snapshot row insert failed')
    expect(rpcCalls).toEqual([{ name: 'publish_standings_snapshot', args: { p_tournament_id: 't_kraken', p_standings: expect.any(Array) } }])
  })

  it('maps an immutable snapshot row from the Supabase seam', async () => {
    const readClient: RepositoryClient = {
      from: (table: string) => {
        if (table === 'standings_snapshots') {
          return {
            select: () => ({
              eq: () => ({
                order: async () => ({
                  data: [{
                    id: 'snap_1', tournament_id: 't_kraken', title: 'Volt Kraken Clash',
                    published_at: '2026-11-24T10:00:00Z', published_by: 'Operations Admin',
                  }],
                  error: null,
                }),
              }),
              order: async () => ({
                data: [{
                  id: 'snap_1', tournament_id: 't_kraken', title: 'Volt Kraken Clash',
                  published_at: '2026-11-24T10:00:00Z', published_by: 'Operations Admin',
                }],
                error: null,
              }),
            }),
          } as any
        }
        if (table === 'standings_snapshot_rows') {
          return {
            select: () => ({
              eq: () => ({
                order: async () => ({
                  data: standings.map((row) => ({
                    snapshot_id: 'snap_1', rank: row.rank, participant_id: row.participantId,
                    label: row.label, points: row.points, wins: row.wins, losses: row.losses,
                    ...(row.prize ? { prize_amount: 500000, prize_currency: 'UGX' } : {}),
                  })),
                  error: null,
                }),
              }),
            }),
          } as any
        }
        throw new Error(`unexpected table ${table}`)
      },
      auth: { getUser: async () => ({ data: { id: 'user-1' }, error: null }) },
      rpc: async <T,>() => ({ data: 'snap_1' as T, error: null }),
    }
    const readRepo = createSupabaseRepository(readClient)

    const snapshots = await readRepo.getStandingSnapshots('t_kraken')

    expect(snapshots[0]).toMatchObject({
      id: 'snap_1',
      tournamentId: 't_kraken',
      publishedBy: 'Operations Admin',
      immutable: true,
    })
    expect(snapshots[0].standings).toHaveLength(2)
  })

  it('returns the trusted stored publisher rather than the caller label after publication', async () => {
    const snapshotRow = {
      id: 'snap_server', tournament_id: 't_kraken', title: 'Volt Kraken Clash',
      published_at: '2026-11-24T11:00:00Z', published_by: 'Trusted Operator',
    }
    const standingsRows = standings.map((row) => ({
      rank: row.rank, participant_id: row.participantId, label: row.label,
      points: row.points, wins: row.wins, losses: row.losses,
    }))
    const client: RepositoryClient = {
      from: (table: string) => {
        if (table === 'standings') {
          return {
            select: () => ({
              eq: () => ({ order: async () => ({ data: standingsRows, error: null }) }),
              then: (resolve: (value: unknown) => void) => resolve({ data: standingsRows, error: null }),
            }),
          } as any
        }
        if (table === 'standings_snapshots') {
          return {
            select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: snapshotRow, error: null }) }) }),
          } as any
        }
        if (table === 'standings_snapshot_rows') {
          return {
            select: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }) }),
          } as any
        }
        if (table === 'tournaments') {
          return { select: () => Promise.resolve({ data: [{ id: 't_kraken', title: 'Volt Kraken Clash' }], error: null }) } as any
        }
        if (['tournament_registrations', 'tournament_registration_records', 'tournament_check_ins', 'bracket_matches'].includes(table)) {
          return { select: () => Promise.resolve({ data: [], error: null }) } as any
        }
        throw new Error(`unexpected table ${table}`)
      },
      auth: { getUser: async () => ({ data: { id: 'user-1' }, error: null }) },
      rpc: async <T,>(name: string) => {
        expect(name).toBe('publish_standings_snapshot')
        return { data: 'snap_server' as T, error: null }
      },
    }

    const published = await createSupabaseRepository(client).publishStandings('t_kraken', 'Spoofed Caller')

    expect(published.id).toBe('snap_server')
    expect(published.publishedBy).toBe('Trusted Operator')
    expect(published.publishedAt).toBe('2026-11-24T11:00:00Z')
  })

  it('derives standings from completed matches when the Supabase standings table is empty', async () => {
    const rpcCalls: Array<{ name: string; args?: Record<string, unknown> }> = []
    const matchRow = {
      id: 'm_1', tournament_id: 't_kraken', tournament_title: 'Volt Kraken Clash', game_id: 'codm',
      round: 1, position: 0,
      a_id: 'p_6', a_label: 'Nova', a_seed: 1,
      b_id: 'p_10', b_label: 'Vortex', b_seed: 2,
      match_type: 'solo', scheduled_at: '2026-11-23T10:00:00Z',
      status: 'completed', winner_id: 'p_6', score_a: 2, score_b: 0,
    }
    const snapshotRow = {
      id: 'snap_derived', tournament_id: 't_kraken', title: 'Volt Kraken Clash',
      published_at: '2026-11-24T11:30:00Z', published_by: 'Trusted Operator',
    }
    const snapshotRows = [
      { snapshot_id: 'snap_derived', rank: 1, participant_id: 'p_6', label: 'Nova', points: 3, wins: 1, losses: 0 },
      { snapshot_id: 'snap_derived', rank: 2, participant_id: 'p_10', label: 'Vortex', points: 0, wins: 0, losses: 1 },
    ]
    const client: RepositoryClient = {
      from: (table: string) => {
        if (table === 'standings') {
          return {
            select: () => ({
              eq: () => ({ order: async () => ({ data: [], error: null }) }),
              then: (resolve: (value: unknown) => void) => resolve({ data: [], error: null }),
            }),
          } as any
        }
        if (table === 'matches') {
          return { select: () => ({ eq: async () => ({ data: [matchRow], error: null }) }) } as any
        }
        if (table === 'standings_snapshots') {
          return {
            select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: snapshotRow, error: null }) }) }),
          } as any
        }
        if (table === 'standings_snapshot_rows') {
          return { select: () => ({ eq: () => ({ order: async () => ({ data: snapshotRows, error: null }) }) }) } as any
        }
        if (table === 'tournaments') {
          return { select: () => Promise.resolve({ data: [{ id: 't_kraken', title: 'Volt Kraken Clash' }], error: null }) } as any
        }
        if (['tournament_registrations', 'tournament_registration_records', 'tournament_check_ins', 'bracket_matches'].includes(table)) {
          return { select: () => Promise.resolve({ data: [], error: null }) } as any
        }
        throw new Error(`unexpected table ${table}`)
      },
      auth: { getUser: async () => ({ data: { id: 'user-1' }, error: null }) },
      rpc: async <T,>(name: string, args?: Record<string, unknown>) => {
        rpcCalls.push({ name, args })
        return { data: 'snap_derived' as T, error: null }
      },
    }

    const published = await createSupabaseRepository(client).publishStandings('t_kraken', 'Operations Admin')

    const publishedRows = rpcCalls[0]?.args?.p_standings as Array<Record<string, unknown>>
    expect(publishedRows).toEqual(expect.arrayContaining([
      { rank: 1, participantId: 'p_6', label: 'Nova', points: 3, wins: 1, losses: 0 },
      { rank: 2, participantId: 'p_10', label: 'Vortex', points: 0, wins: 0, losses: 1 },
    ]))
    expect(published.standings).toHaveLength(2)
  })
})
