import { beforeEach, describe, expect, it } from 'vitest'
import { mockRepository } from '@/data/mockRepository'
import type { Match, Team, TeamMembership } from '@/types'

const STATE_KEY = 'tretmax:demo-state:v1'
const AUTH_KEY = 'tretmax:auth:v1'

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(AUTH_KEY, JSON.stringify({ playerId: 'p_you', role: 'admin' }))
})

const match = (overrides: Partial<Match> = {}): Match => ({
  id: 'm_1',
  tournamentId: 't_kraken',
  tournamentTitle: 'Volt Kraken Clash',
  gameId: 'codm',
  round: 1,
  position: 0,
  a: { id: 'p_a', label: 'A', seed: 1, isTeam: false },
  b: { id: 'p_b', label: 'B', seed: 2, isTeam: false },
  matchType: 'solo',
  scheduledAt: '2026-11-24T10:00:00Z',
  status: 'scheduled',
  ...overrides,
})

const team = (id: string, captainId: string): Team => ({
  id,
  name: id,
  tag: id.toUpperCase(),
  gameId: 'codm',
  captainId,
  memberIds: [captainId],
  region: 'Uganda',
  createdAt: '2026-01-01T00:00:00Z',
  rankPoints: 0,
  wins: 0,
  losses: 0,
  gradient: 'none',
})

const membership = (teamId: string, playerId: string): TeamMembership => ({
  teamId,
  playerId,
  role: playerId === 'p_captain' ? 'captain' : 'member',
})

const reasonValues = (conflicts: Array<{ reason: string }>) => conflicts.map((conflict) => conflict.reason)

describe('referee conflict checks', () => {
  it('flags the exact reason when the referee is a match participant', async () => {
    const { findRefereeConflicts } = await import('@/lib/conflicts')

    const conflicts = findRefereeConflicts({
      match: match(),
      refereeId: 'p_a',
      matches: [],
      teams: [],
      teamMemberships: [],
    })

    expect(conflicts).toEqual([{ matchId: 'm_1', refereeId: 'p_a', reason: 'same-participant' }])
  })

  it('flags a member of a team occupying either side', async () => {
    const { findRefereeConflicts } = await import('@/lib/conflicts')
    const teamMatch = match({
      matchType: 'team',
      a: { id: 't_alpha', label: 'Alpha', seed: 1, isTeam: true },
      b: { id: 't_beta', label: 'Beta', seed: 2, isTeam: true },
    })

    const conflicts = findRefereeConflicts({
      match: teamMatch,
      refereeId: 'p_member',
      matches: [],
      teams: [team('t_alpha', 'p_captain'), team('t_beta', 'p_other')],
      teamMemberships: [membership('t_alpha', 'p_member')],
    })

    expect(reasonValues(conflicts)).toEqual(['same-team'])
  })

  it('flags a participant in another match of the same tournament', async () => {
    const { findRefereeConflicts } = await import('@/lib/conflicts')
    const other = match({ id: 'm_2', a: { id: 'p_ref', label: 'Ref', seed: 3, isTeam: false } })

    const conflicts = findRefereeConflicts({
      match: match(),
      refereeId: 'p_ref',
      matches: [other],
      teams: [],
      teamMemberships: [],
    })

    expect(reasonValues(conflicts)).toEqual(['same-tournament-participant'])
  })

  it('allows a non-participant manager even when they hold staff assignments', async () => {
    const { findRefereeConflicts } = await import('@/lib/conflicts')
    const otherTournament = match({ id: 'm_3', tournamentId: 't_other', a: { id: 'p_manager', label: 'Manager', seed: 1, isTeam: false } })

    expect(findRefereeConflicts({
      match: match(),
      refereeId: 'p_manager',
      matches: [otherTournament],
      teams: [team('t_unrelated', 'p_manager')],
      teamMemberships: [membership('t_unrelated', 'p_manager')],
    })).toEqual([])
  })

  it('returns every reason found and ignores a different tournament', async () => {
    const { findRefereeConflicts } = await import('@/lib/conflicts')
    const sameTournament = match({ id: 'm_2', a: { id: 'p_a', label: 'A', seed: 1, isTeam: false } })
    const otherTournament = match({ id: 'm_3', tournamentId: 't_other', a: { id: 'p_a', label: 'A', seed: 1, isTeam: false } })

    const conflicts = findRefereeConflicts({
      match: match(),
      refereeId: 'p_a',
      matches: [sameTournament, otherTournament],
      teams: [],
      teamMemberships: [],
    })

    expect(reasonValues(conflicts)).toEqual(['same-participant', 'same-tournament-participant'])
  })

  it('leaves the match unchanged when the repository rejects a conflicted referee', async () => {
    localStorage.setItem(STATE_KEY, JSON.stringify({ matches: [match()] }))

    await expect(mockRepository.assignReferee('m_1', 'p_a'))
      .rejects.toThrow('Referee is a participant in this match')
    expect((await mockRepository.getMatch('m_1'))?.refereeId).toBeUndefined()
    expect((await mockRepository.getAdminAudit()).some((entry) => entry.action === 'Referee assigned')).toBe(false)
  })

  it('assigns an independent referee and audits the change', async () => {
    localStorage.setItem(STATE_KEY, JSON.stringify({ matches: [match()] }))

    const updated = await mockRepository.assignReferee('m_1', 'p_independent')

    expect(updated.refereeId).toBe('p_independent')
    expect((await mockRepository.getAdminAudit()).some((entry) => entry.action === 'Referee assigned')).toBe(true)
  })
})
