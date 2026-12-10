import { describe, expect, it } from 'vitest'
import { gameById } from '@/data/fixtures/games'
import { deriveAdminAnalytics } from '@/lib/adminAnalytics'
import type {
  AdminMetrics,
  AuditEntry,
  Dispute,
  DisputeStatus,
  GameId,
  ResultSubmission,
  ReviewStatus,
  Tournament,
  TournamentStatus,
} from '@/types'

function tournament(
  id: string,
  gameId: GameId,
  status: TournamentStatus,
  options: { registered?: string[]; checkedIn?: string[] } = {},
): Tournament {
  return {
    id,
    gameId,
    title: `${gameById[gameId]?.shortName ?? gameId} tournament ${id}`,
    description: '',
    format: 'single-elimination',
    scope: 'both',
    entryType: 'free',
    entryFee: 0,
    prizePool: 0,
    currency: 'USD',
    region: 'Uganda',
    maxParticipants: 8,
    currentParticipants: 0,
    registrationDeadline: '2026-11-30T00:00:00Z',
    startDate: '2026-12-01T00:00:00Z',
    endDate: '2026-12-08T00:00:00Z',
    status,
    checkInRequired: false,
    featured: false,
    rules: [],
    eligibility: [],
    gradient: 'linear-gradient(90deg, #000, #111)',
    coverPattern: '',
    registeredPlayerIds: options.registered ?? [],
    checkedInPlayerIds: options.checkedIn ?? [],
    bracket: [],
    standings: [],
    version: 1,
    updatedAt: '2026-11-30T00:00:00Z',
  }
}

function submission(id: string, status: ReviewStatus, submittedAt = '2026-11-20T00:00:00Z'): ResultSubmission {
  return {
    id,
    tournamentId: 't_1',
    tournamentTitle: 'Tournament 1',
    gameId: 'codm',
    matchLabel: 'Match A',
    submittedBy: 'p1',
    opponent: 'p2',
    submittedScore: '1-0',
    submittedAt,
    status,
    evidenceNote: '',
  }
}

function dispute(id: string, status: DisputeStatus, createdAt = '2026-11-20T00:00:00Z'): Dispute {
  return {
    id,
    tournamentId: 't_1',
    tournamentTitle: 'Tournament 1',
    openedBy: 'p1',
    against: 'p2',
    reason: 'Result mismatch',
    detail: '',
    status,
    createdAt,
    updatedAt: createdAt,
  }
}

function auditEntry(id: string, action: string): AuditEntry {
  return {
    id,
    at: '2026-11-20T00:00:00Z',
    actor: 'admin',
    action,
    target: 't_1',
    detail: '',
    tone: 'neutral',
  }
}

describe('deriveAdminAnalytics', () => {
  it('returns empty, safe results when every input is absent', () => {
    const result = deriveAdminAnalytics({})
    expect(result.kpis.map((kpi) => kpi.value)).toEqual(['0', '0', '0', '0'])
    expect(result.trendSummary).toEqual({
      totalRegistrations: 0, totalSubmissions: 0, totalDisputes: 0,
      peakDay: '—', peakRegistrations: 0, averageRegistrations: 0,
    })
    expect(result.statusMix).toEqual([])
    expect(result.gameMix).toEqual([])
    expect(result.funnel).toEqual([])
    expect(result.priorityQueue).toEqual([])
    expect(result.activitySummary).toEqual([])
    expect(result.reviewLoad).toEqual({
      pendingResults: 0, openDisputes: 0, avgReviewMinutes: 0, resolutionRate: 100,
    })
  })

  it('summarises the real trend series', () => {
    const result = deriveAdminAnalytics({
      trend: [
        { day: 'Mon', registrations: 10, submissions: 2, disputes: 1 },
        { day: 'Tue', registrations: 30, submissions: 4, disputes: 0 },
      ],
    })
    expect(result.trendSummary).toEqual({
      totalRegistrations: 40, totalSubmissions: 6, totalDisputes: 1,
      peakDay: 'Tue', peakRegistrations: 30, averageRegistrations: 20,
    })
  })

  it('counts tournament status and game mix from tournaments only', () => {
    const tournaments = [tournament('a', 'codm', 'live'), tournament('b', 'codm', 'registering'), tournament('c', 'chess', 'live')]
    const result = deriveAdminAnalytics({ tournaments })
    expect(result.statusMix).toEqual([
      { key: 'live', label: 'Live', value: 2 },
      { key: 'registering', label: 'Registering', value: 1 },
    ])
    expect(result.gameMix).toEqual([
      { key: 'codm', label: 'CODM', value: 2 },
      { key: 'chess', label: 'Chess', value: 1 },
    ])
  })

  it('derives the funnel from registrations, check-ins and submissions', () => {
    const tournaments = [tournament('a', 'codm', 'live', { registered: ['p1', 'p2', 'p3'], checkedIn: ['p1', 'p2'] })]
    const submissions = [submission('rs_1', 'approved'), submission('rs_2', 'pending')]
    const result = deriveAdminAnalytics({ tournaments, submissions })
    expect(result.funnel).toEqual([
      { label: 'Registered', value: 3 },
      { label: 'Checked in', value: 2 },
      { label: 'Results submitted', value: 2 },
      { label: 'Approved', value: 1 },
    ])
  })

  it('counts unique registered and checked-in players across tournaments in the funnel', () => {
    const tournaments = [
      tournament('a', 'codm', 'live', { registered: ['p1', 'p2'], checkedIn: ['p1'] }),
      tournament('b', 'codm', 'registering', { registered: ['p2', 'p3'], checkedIn: ['p1', 'p2'] }),
    ]
    const result = deriveAdminAnalytics({ tournaments })
    expect(result.funnel).toEqual([
      { label: 'Registered', value: 3 },
      { label: 'Checked in', value: 2 },
    ])
  })

  it('builds a priority queue from actionable items only', () => {
    const submissions = [submission('rs_1', 'pending', '2026-11-20T17:00:00Z'), submission('rs_2', 'approved', '2026-11-20T16:00:00Z')]
    const disputes = [dispute('d_1', 'open', '2026-11-20T19:00:00Z'), dispute('d_2', 'in-review', '2026-11-20T18:00:00Z'), dispute('d_3', 'resolved', '2026-11-20T15:00:00Z')]
    const result = deriveAdminAnalytics({ submissions, disputes })
    expect(result.priorityQueue.map((item) => item.id)).toEqual(['d_1', 'd_2', 'rs_1'])
    expect(result.priorityQueue.every((item) => item.href.startsWith('/admin/'))).toBe(true)
  })

  it('summarises audit actions by label and prefers metrics when provided', () => {
    const metrics: AdminMetrics = {
      totalPlayers: 52, activeTournaments: 7, pendingResults: 4, openDisputes: 3,
      registrationsToday: 34, checkedInToday: 21, resolutionRate: 25, avgReviewMinutes: 18,
    }
    const audit = [
      auditEntry('au_1', 'Result submitted'),
      auditEntry('au_2', 'Result submitted'),
      auditEntry('au_3', 'Dispute opened'),
    ]
    const result = deriveAdminAnalytics({ metrics, audit })
    expect(result.kpis.map((kpi) => kpi.value)).toEqual(['52', '7', '4', '3'])
    expect(result.reviewLoad).toEqual({ pendingResults: 4, openDisputes: 3, avgReviewMinutes: 18, resolutionRate: 25 })
    expect(result.activitySummary).toEqual([
      { key: 'Result submitted', label: 'Result submitted', value: 2 },
      { key: 'Dispute opened', label: 'Dispute opened', value: 1 },
    ])
  })

  it('counts dismissed disputes as resolved in the fallback resolution rate', () => {
    const result = deriveAdminAnalytics({
      disputes: [dispute('d_1', 'resolved'), dispute('d_2', 'dismissed'), dispute('d_3', 'open')],
    })
    expect(result.reviewLoad.resolutionRate).toBe(67)
  })

  it('derives fallback KPI labels from registered players and non-completed events', () => {
    const tournaments = [
      { ...tournament('a', 'codm', 'live', { registered: ['p1', 'p2'] }), currentParticipants: 20 },
      { ...tournament('b', 'codm', 'completed', { registered: ['p2', 'p3'] }), currentParticipants: 30 },
    ]
    const result = deriveAdminAnalytics({ tournaments })
    expect(result.kpis.map((kpi) => kpi.value)).toEqual(['3', '1', '0', '0'])
  })

  it('ranks activity summary counts highest first', () => {
    const result = deriveAdminAnalytics({
      audit: [
        auditEntry('au_1', 'Dispute opened'),
        auditEntry('au_2', 'Result submitted'),
        auditEntry('au_3', 'Result submitted'),
      ],
    })
    expect(result.activitySummary).toEqual([
      { key: 'Result submitted', label: 'Result submitted', value: 2 },
      { key: 'Dispute opened', label: 'Dispute opened', value: 1 },
    ])
  })
})
