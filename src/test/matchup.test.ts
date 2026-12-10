import { describe, expect, it } from 'vitest'
import { advanceWinners, canTransition, generateSingleElimination, parseScoreInput, toBracketMatch } from '@/lib/matchup'
import type { Match, MatchParticipant } from '@/types'

const participant = (seed: number): MatchParticipant => ({
  id: `p_${seed}`,
  label: `Player ${seed}`,
  seed,
  isTeam: false,
})

const generate = (count: number) => generateSingleElimination({
  tournamentId: 't_test',
  tournamentTitle: 'Test Cup',
  gameId: 'chess',
  participants: Array.from({ length: count }, (_, index) => participant(index + 1)),
  scheduledAt: '2026-11-22T10:00:00Z',
  matchType: 'solo',
})

const complete = (match: Match, winnerId: string): Match => ({
  ...match,
  status: 'completed',
  winnerId,
  scoreA: match.a?.id === winnerId ? 1 : 0,
  scoreB: match.b?.id === winnerId ? 1 : 0,
})

describe('score input', () => {
  it('does not turn a blank score field into a zero', () => {
    expect(Number.isNaN(parseScoreInput(''))).toBe(true)
    expect(Number.isNaN(parseScoreInput('   '))).toBe(true)
    expect(parseScoreInput('2')).toBe(2)
  })
})

describe('single elimination generation', () => {
  it('creates a four-slot bracket for three participants with a top-seed bye', () => {
    const matches = generate(3)
    expect(matches).toHaveLength(3)
    expect(matches.filter((match) => match.round === 1)).toHaveLength(2)
    expect(matches.filter((match) => match.round === 2)).toHaveLength(1)

    const bye = matches.find((match) => match.round === 1 && match.b === null)
    expect(bye).toMatchObject({ a: participant(1), status: 'completed', winnerId: 'p_1' })

    const real = matches.find((match) => match.round === 1 && match.b !== null)
    expect(real).toMatchObject({ a: participant(2), b: participant(3), status: 'scheduled' })

    const final = matches.find((match) => match.round === 2)
    expect(final?.a).toBeNull()
    expect(final?.b).toBeNull()
  })

  it('keeps byes out of the first round when the bracket is full', () => {
    const matches = generate(4)
    expect(matches.filter((match) => match.round === 1)).toHaveLength(2)
    expect(matches.every((match) => match.status !== 'completed')).toBe(true)
  })

  it('propagates byes and real winners into the next round', () => {
    const matches = generate(5).map((match) =>
      match.round === 1 && match.b !== null ? complete(match, match.b.id) : match,
    )
    const secondRound = advanceWinners(matches).filter((match) => match.round === 2)
    expect(secondRound.some((match) => match.a?.id === 'p_5')).toBe(true)
    expect(secondRound.some((match) => match.b?.id === 'p_1')).toBe(true)
  })

  it('fills the final with champions from both halves', () => {
    const matches = generate(4).map((match) =>
      match.round === 1 ? complete(match, match.position === 0 ? match.a!.id : match.b!.id) : match,
    )
    const final = advanceWinners(matches).find((match) => match.round === 2)

    expect(final?.a?.id).toBe('p_1')
    expect(final?.b?.id).toBe('p_4')
  })

  it('keeps unverified scores out of the public bracket read model', () => {
    const submitted = { ...generate(4)[0], status: 'result-submitted' as const, scoreA: 2, scoreB: 1 }
    const bracket = toBracketMatch(submitted)
    expect(bracket.a.score).toBeUndefined()
    expect(bracket.b.score).toBeUndefined()
  })

  it('maps a match onto the existing bracket read model', () => {
    const match = generate(3).find((item) => item.b === null)!
    const bracket = toBracketMatch(match)
    expect(bracket).toMatchObject({
      id: match.id,
      round: 1,
      position: match.position,
      status: 'completed',
      a: { id: 'p_1', label: 'Player 1', seed: 1, score: 1 },
    })
    expect(bracket.b.label).toBe('TBD')
  })
})

describe('match lifecycle guards', () => {
  const scheduled = generate(4).find((match) => match.round === 1 && match.a?.id === 'p_3')!

  it('allows check-in only for scheduled matches and listed participants', () => {
    expect(canTransition(scheduled, { type: 'check-in', participantId: 'p_3' })).toBe(true)
    expect(canTransition(scheduled, { type: 'check-in', participantId: 'p_1' })).toBe(false)
    expect(canTransition({ ...scheduled, status: 'completed' }, { type: 'check-in', participantId: 'p_3' })).toBe(false)
    expect(canTransition({ ...scheduled, status: 'check-in', checkedInA: true }, { type: 'check-in', participantId: 'p_3' })).toBe(false)
    expect(canTransition({ ...scheduled, status: 'check-in', checkedInA: true }, { type: 'check-in', participantId: 'p_4' })).toBe(true)
  })

  it('starts only when both participants have checked in', () => {
    expect(canTransition(scheduled, { type: 'start' })).toBe(false)
    expect(canTransition({ ...scheduled, status: 'check-in', checkedInA: true }, { type: 'start' })).toBe(false)
    expect(canTransition({ ...scheduled, status: 'check-in', checkedInA: true, checkedInB: true }, { type: 'start' })).toBe(true)
  })

  it('orders submission, review and dispute after the match is live', () => {
    expect(canTransition({ ...scheduled, status: 'in-progress' }, { type: 'submit-result' })).toBe(true)
    expect(canTransition(scheduled, { type: 'submit-result' })).toBe(false)
    expect(canTransition({ ...scheduled, status: 'result-submitted' }, { type: 'review' })).toBe(true)
    expect(canTransition({ ...scheduled, status: 'under-review' }, { type: 'review' })).toBe(true)
    expect(canTransition({ ...scheduled, status: 'disputed' }, { type: 'review' })).toBe(true)
    expect(canTransition({ ...scheduled, status: 'in-progress' }, { type: 'review' })).toBe(false)
    expect(canTransition({ ...scheduled, status: 'completed' }, { type: 'dispute' })).toBe(true)
    expect(canTransition(scheduled, { type: 'dispute' })).toBe(false)
  })

  it('only cancels or forfeits an active match', () => {
    expect(canTransition(scheduled, { type: 'cancel' })).toBe(true)
    expect(canTransition({ ...scheduled, status: 'in-progress' }, { type: 'cancel' })).toBe(false)
    expect(canTransition({ ...scheduled, status: 'in-progress' }, { type: 'forfeit', participantId: 'p_3' })).toBe(true)
    expect(canTransition({ ...scheduled, status: 'completed' }, { type: 'forfeit', participantId: 'p_3' })).toBe(false)
  })
})
