import { describe, expect, it } from 'vitest'
import { findParticipantConflicts, findTournamentConflicts, intervalsOverlap, toCsv } from '@/lib/scheduling'
import type { Match, Tournament } from '@/types'

const tournament = (overrides: Partial<Tournament> = {}): Tournament => ({
  id: 't_1',
  gameId: 'codm',
  title: 'Kraken Clash',
  description: '',
  format: 'single-elimination',
  scope: 'solo',
  entryType: 'free',
  entryFee: 0,
  prizePool: 0,
  currency: 'UGX',
  region: 'Uganda',
  maxParticipants: 16,
  currentParticipants: 1,
  registrationDeadline: '2026-11-20T00:00:00Z',
  startDate: '2026-12-01T10:00:00Z',
  endDate: '2026-12-01T12:00:00Z',
  status: 'registering',
  checkInRequired: false,
  featured: false,
  rules: [],
  eligibility: [],
  gradient: '',
  coverPattern: 'grid',
  registeredPlayerIds: [],
  checkedInPlayerIds: [],
  bracket: [],
  standings: [],
  version: 1,
  updatedAt: '2026-11-20T00:00:00Z',
  ...overrides,
})

const match = (overrides: Partial<Match> = {}): Match => ({
  id: 'm_1',
  tournamentId: 't_1',
  tournamentTitle: 'Kraken Clash',
  gameId: 'codm',
  round: 1,
  position: 0,
  a: { id: 'p_1', label: 'Ace', seed: 1, isTeam: false },
  b: { id: 'p_2', label: 'Nova', seed: 2, isTeam: false },
  matchType: 'solo',
  scheduledAt: '2026-12-01T10:00:00Z',
  status: 'scheduled',
  ...overrides,
})

describe('scheduling helper', () => {
  it('uses half-open UTC intervals so touching schedules do not overlap', () => {
    expect(intervalsOverlap('2026-12-01T10:00:00Z', '2026-12-01T12:00:00Z', '2026-12-01T12:00:00Z', '2026-12-01T14:00:00Z')).toBe(false)
    expect(intervalsOverlap('2026-12-01T11:00:00Z', '2026-12-01T13:00:00Z', '2026-12-01T12:00:00Z', '2026-12-01T14:00:00Z')).toBe(true)
    // Local offsets represent the same UTC instant and must not collide.
    expect(intervalsOverlap('2026-12-01T10:00:00Z', '2026-12-01T12:00:00Z', '2026-12-01T15:00:00+03:00', '2026-12-01T17:00:00+03:00')).toBe(false)
  })

  it('warns only for tournaments sharing the game and region', () => {
    const events = [
      tournament({ id: 't_same', title: 'Same game and region' }),
      tournament({ id: 't_other_game', title: 'Other game', gameId: 'chess' }),
      tournament({ id: 't_other_region', title: 'Other region', region: 'Kampala' }),
      tournament({ id: 't_excluded', title: 'Edited event' }),
    ]
    const conflicts = findTournamentConflicts(events, {
      gameId: 'codm',
      region: 'Uganda',
      startsAt: '2026-12-01T11:00:00Z',
      endsAt: '2026-12-01T13:00:00Z',
      excludeTournamentId: 't_excluded',
    })

    expect(conflicts.map((item) => item.id)).toEqual(['t_same'])
    expect(conflicts[0]).toMatchObject({
      kind: 'tournament',
      label: 'Same game and region',
      aRef: 't_excluded',
      bRef: 't_same',
      startsAt: '2026-12-01T10:00:00Z',
    })
  })

  it('finds solo and team participant conflicts and skips settled matches', () => {
    const matches = [
      match({ id: 'm_solo', a: { id: 'p_1', label: 'Ace', seed: 1, isTeam: false }, b: { id: 'p_9', label: 'Nova', seed: 2, isTeam: false } }),
      match({ id: 'm_team', matchType: 'team', a: { id: 'team_a', label: 'Phantom', seed: 1, isTeam: true }, b: { id: 'team_b', label: 'Vortex', seed: 2, isTeam: true }, scheduledAt: '2026-12-01T11:30:00Z' }),
      match({ id: 'm_done', status: 'completed', a: { id: 'p_1', label: 'Ace', seed: 1, isTeam: false } }),
      match({ id: 'm_cancelled', status: 'cancelled', a: { id: 'p_1', label: 'Ace', seed: 1, isTeam: false } }),
      match({ id: 'm_forfeit', status: 'forfeited', a: { id: 'p_1', label: 'Ace', seed: 1, isTeam: false } }),
      match({ id: 'm_excluded', a: { id: 'p_1', label: 'Ace', seed: 1, isTeam: false } }),
    ]

    const conflicts = findParticipantConflicts(matches, {
      participantIds: ['p_1', 'team_a'],
      startsAt: '2026-12-01T11:00:00Z',
      endsAt: '2026-12-01T12:00:00Z',
      excludeMatchId: 'm_excluded',
    })

    expect(conflicts.map((item) => item.id)).toEqual(['m_solo', 'm_team'])
    expect(conflicts[0].kind).toBe('match')
    expect(conflicts[0].label).toContain('Ace')
    expect(conflicts[1].label).toContain('Phantom')
  })

  it('returns warnings without blocking and serialises CSV safely', () => {
    expect(findTournamentConflicts([], { startsAt: '2026-12-01T10:00:00Z', endsAt: '2026-12-01T11:00:00Z' })).toEqual([])
    const csv = toCsv([
      { playerId: 'p_1', handle: 'Ace,"A"', status: 'registered', reason: 'line one\nline two', rank: 1 },
      { playerId: 'p_2', handle: 'Nova', status: 'waitlisted', reason: '', rank: 2 },
    ])
    expect(csv.split('\r\n')[0]).toBe('playerId,handle,status,reason,rank')
    expect(csv).toContain('"Ace,""A"""')
    expect(csv).toContain('"line one\nline two"')
    expect(csv.endsWith('\r\n')).toBe(true)
  })

  it('skips matches whose scheduled time is missing or invalid', () => {
    const input = {
      participantIds: ['p_1'],
      startsAt: '2026-12-01T10:00:00Z',
      endsAt: '2026-12-01T12:00:00Z',
    }
    const matches = [
      match({ id: 'm_invalid', scheduledAt: 'not-a-date' }),
      match({ id: 'm_missing', scheduledAt: '' }),
    ]

    expect(() => findParticipantConflicts(matches, input)).not.toThrow()
    expect(findParticipantConflicts(matches, input)).toEqual([])
  })

  it('writes explicit CSV headers even when no rows are provided', () => {
    expect(toCsv([], ['playerId', 'handle', 'status'])).toBe('playerId,handle,status\r\n')
  })

  it('neutralises CSV formula injection while preserving quoting and CRLF rows', () => {
    const csv = toCsv([
      { formula: '=SUM(1,2)', plus: '  +cmd', minus: '-2+3', at: '@evil', quoted: 'Ace,"A"' },
    ], ['formula', 'plus', 'minus', 'at', 'quoted'])

    expect(csv).toBe('formula,plus,minus,at,quoted\r\n'
      + "\"'=SUM(1,2)\",'  +cmd,'-2+3,'@evil,\"Ace,\"\"A\"\"\"\r\n")
  })

  it('leaves safe CSV values, numeric fields and headers unchanged', () => {
    expect(toCsv([{ handle: 'Ace', rank: 1, reason: 'line one\r\nline two' }], ['handle', 'rank', 'reason']))
      .toBe('handle,rank,reason\r\nAce,1,"line one\r\nline two"\r\n')
  })
})
