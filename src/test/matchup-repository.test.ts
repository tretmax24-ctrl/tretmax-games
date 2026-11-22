import { beforeEach, describe, expect, it } from 'vitest'
import { mockRepository } from '@/data/mockRepository'

beforeEach(() => {
  localStorage.clear()
})

describe('matchup repository (mock mode)', () => {
  it('generates a bracket from registrations and records an audit entry', async () => {
    const matches = await mockRepository.generateMatches('t_kraken')

    expect(matches.length).toBe(3)
    expect(matches.every((match) => match.tournamentId === 't_kraken')).toBe(true)
    expect(matches.some((match) => match.status === 'completed' && match.b === null)).toBe(true)

    const tournament = await mockRepository.getTournament('t_kraken')
    expect(tournament?.bracket).toHaveLength(matches.length)

    const audit = await mockRepository.getAdminAudit()
    expect(audit.some((entry) => entry.action === 'Bracket generated')).toBe(true)
  })

  it('runs check-in, submission and referee approval with bracket progression', async () => {
    await mockRepository.generateMatches('t_kraken')
    const matches = await mockRepository.getMatches('t_kraken')
    const live = matches.find((match) => match.status === 'scheduled' && match.a && match.b)!
    const winnerId = live.a!.id

    await mockRepository.checkInMatch(live.id, live.a!.id)
    await mockRepository.checkInMatch(live.id, live.b!.id)
    expect((await mockRepository.getMatch(live.id))?.status).toBe('check-in')

    await mockRepository.startMatch(live.id)
    await mockRepository.submitMatchResult(live.id, {
      scoreA: 2,
      scoreB: 1,
      evidence: 'Final scoreboard screenshot',
      submittedBy: winnerId,
    })
    expect((await mockRepository.getMatch(live.id))?.status).toBe('result-submitted')

    await mockRepository.assignReferee(live.id, 'p_referee')
    const reviewed = await mockRepository.reviewMatchResult(live.id, 'approved', 'Evidence checked', 'p_referee')
    expect(reviewed.status).toBe('completed')
    expect(reviewed.winnerId).toBe(winnerId)
    expect(reviewed.verifiedAt).toBeTruthy()
    expect(reviewed.refereeId).toBe('p_referee')

    const next = (await mockRepository.getMatches('t_kraken')).find(
      (match) => match.round === live.round + 1 && match.position === Math.floor(live.position / 2),
    )
    expect(next?.a?.id === winnerId || next?.b?.id === winnerId).toBe(true)
  })

  it('rejects invalid transitions, missing evidence and tied approvals', async () => {
    await mockRepository.generateMatches('t_kraken')
    const live = (await mockRepository.getMatches('t_kraken')).find(
      (match) => match.status === 'scheduled' && match.a && match.b,
    )!

    await expect(mockRepository.startMatch(live.id)).rejects.toThrow('check-in')
    await expect(mockRepository.checkInMatch(live.id, 'not-a-player')).rejects.toThrow()

    await mockRepository.checkInMatch(live.id, live.a!.id)
    await mockRepository.checkInMatch(live.id, live.b!.id)
    await mockRepository.startMatch(live.id)
    await expect(mockRepository.submitMatchResult(live.id, {
      scoreA: 1,
      scoreB: 1,
      evidence: '',
      submittedBy: live.a!.id,
    })).rejects.toThrow('evidence')

    await expect(mockRepository.submitMatchResult(live.id, {
      scoreA: 1,
      scoreB: 1,
      evidence: 'Draw confirmed',
      submittedBy: live.a!.id,
    })).rejects.toThrow('tie')
    await expect(mockRepository.submitMatchResult(live.id, {
      scoreA: 2,
      scoreB: 1,
      evidence: 'Scoreboard',
      submittedBy: '',
    })).rejects.toThrow('submitter')
    await expect(mockRepository.submitMatchResult(live.id, {
      scoreA: Number.NaN,
      scoreB: 1,
      evidence: 'Scoreboard',
      submittedBy: live.a!.id,
    })).rejects.toThrow('whole numbers')
  })

  it('marks a rejected result disputed instead of advancing the bracket', async () => {
    await mockRepository.generateMatches('t_kraken')
    const live = (await mockRepository.getMatches('t_kraken')).find(
      (match) => match.status === 'scheduled' && match.a && match.b,
    )!
    await mockRepository.checkInMatch(live.id, live.a!.id)
    await mockRepository.checkInMatch(live.id, live.b!.id)
    await mockRepository.startMatch(live.id)
    await mockRepository.submitMatchResult(live.id, {
      scoreA: 2,
      scoreB: 0,
      evidence: 'Scoreboard',
      submittedBy: live.a!.id,
    })
    const rejected = await mockRepository.reviewMatchResult(live.id, 'rejected', 'Evidence incomplete', 'p_referee')
    expect(rejected.status).toBe('disputed')
    expect(rejected.winnerId).toBeUndefined()
  })

  it('clears stale winners and lets a dispute return to referee review', async () => {
    await mockRepository.generateMatches('t_kraken')
    const live = (await mockRepository.getMatches('t_kraken')).find(
      (match) => match.status === 'scheduled' && match.a && match.b,
    )!
    await mockRepository.checkInMatch(live.id, live.a!.id)
    await mockRepository.checkInMatch(live.id, live.b!.id)
    await mockRepository.startMatch(live.id)
    await mockRepository.submitMatchResult(live.id, {
      scoreA: 2,
      scoreB: 1,
      evidence: 'Scoreboard',
      submittedBy: live.a!.id,
    })
    await mockRepository.reviewMatchResult(live.id, 'approved', 'Evidence checked', 'p_referee')

    const disputed = await mockRepository.setMatchStatus(live.id, 'disputed')
    expect(disputed.status).toBe('disputed')
    expect(disputed.winnerId).toBeUndefined()

    const resolved = await mockRepository.reviewMatchResult(live.id, 'approved', 'Dispute resolved', 'p_referee')
    expect(resolved.status).toBe('completed')
    expect(resolved.winnerId).toBe(live.a!.id)
  })

  it('removes staff assignments and audits the revocation', async () => {
    await mockRepository.setStaffAssignment({ userId: 'p_referee', role: 'match_referee', tournamentId: 't_kraken' })

    await mockRepository.removeStaffAssignment('p_referee', 'match_referee', 't_kraken')

    expect(await mockRepository.getStaffAssignments()).toEqual([])
    const audit = await mockRepository.getAdminAudit()
    expect(audit.some((entry) => entry.action === 'Staff role removed')).toBe(true)
  })

  it('persists staff assignments and team memberships', async () => {
    const assignment = await mockRepository.setStaffAssignment({
      userId: 'p_referee',
      role: 'match_referee',
      tournamentId: 't_kraken',
    })
    expect(assignment).toMatchObject({ userId: 'p_referee', role: 'match_referee', tournamentId: 't_kraken' })
    expect(await mockRepository.getStaffAssignments()).toEqual([assignment])

    const memberships = await mockRepository.getTeamMemberships()
    expect(memberships.some((membership) => membership.role === 'captain')).toBe(true)

    const audit = await mockRepository.getAdminAudit()
    expect(audit.some((entry) => entry.action === 'Staff role assigned')).toBe(true)
  })
})
