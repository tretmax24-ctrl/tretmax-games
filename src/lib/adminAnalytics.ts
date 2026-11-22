import { gameById } from '@/data/fixtures/games'
import type {
  AdminMetrics,
  AdminTrendPoint,
  AuditEntry,
  Dispute,
  GameId,
  ResultSubmission,
  Tournament,
  TournamentStatus,
} from '@/types'

export type CountDatum<K extends string = string> = { key: K; label: string; value: number }

export type TrendSummary = {
  totalRegistrations: number
  totalSubmissions: number
  totalDisputes: number
  peakDay: string
  peakRegistrations: number
  averageRegistrations: number
}

export type AdminKpi = {
  id: 'players' | 'active-tournaments' | 'pending-results' | 'open-disputes'
  label: string
  value: string
  detail: string
  tone: 'ice' | 'champagne' | 'violet' | 'coral'
}

export type FunnelStage = { label: string; value: number }

export type ReviewLoad = {
  pendingResults: number
  openDisputes: number
  avgReviewMinutes: number
  resolutionRate: number
}

export type PriorityItem = {
  id: string
  kind: 'result' | 'dispute'
  title: string
  detail: string
  status: string
  href: string
  at: string
}

export type AdminAnalytics = {
  kpis: AdminKpi[]
  trendSummary: TrendSummary
  statusMix: CountDatum<TournamentStatus>[]
  gameMix: CountDatum<GameId>[]
  funnel: FunnelStage[]
  reviewLoad: ReviewLoad
  priorityQueue: PriorityItem[]
  activitySummary: CountDatum[]
}

export type AdminAnalyticsInput = {
  metrics?: AdminMetrics
  trend?: AdminTrendPoint[]
  tournaments?: Tournament[]
  submissions?: ResultSubmission[]
  disputes?: Dispute[]
  audit?: AuditEntry[]
}

const STATUS_LABELS: Record<TournamentStatus, string> = {
  registering: 'Registering',
  'check-in': 'Check-in',
  upcoming: 'Upcoming',
  live: 'Live',
  completed: 'Completed',
}

const EMPTY_PEAK_DAY = '—'

function toCounts<T extends string>(counts: Map<string, number>, labelOf: (key: T) => string): CountDatum<T>[] {
  return [...counts.entries()]
    .map(([key, value]) => ({ key: key as T, label: labelOf(key as T), value }))
    .sort((a, b) => b.value - a.value || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
}

function statusCounts(tournaments: Tournament[]): CountDatum<TournamentStatus>[] {
  const counts = new Map<string, number>()
  for (const tournament of tournaments) {
    const key = tournament.status
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return toCounts<TournamentStatus>(counts, (status) => STATUS_LABELS[status])
}

function gameCounts(tournaments: Tournament[]): CountDatum<GameId>[] {
  const counts = new Map<string, number>()
  for (const tournament of tournaments) {
    const key = tournament.gameId
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return toCounts<GameId>(counts, (gameId) => gameById[gameId]?.shortName ?? gameId)
}

function activitySummaryFromAudit(audit: AuditEntry[]): CountDatum[] {
  const counts = new Map<string, number>()
  for (const entry of audit) {
    counts.set(entry.action, (counts.get(entry.action) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([key, value]) => ({ key, label: key, value }))
    .sort((a, b) => b.value - a.value || a.key.localeCompare(b.key))
}

function trendSummary(trend: AdminTrendPoint[]): TrendSummary {
  if (trend.length === 0) {
    return {
      totalRegistrations: 0,
      totalSubmissions: 0,
      totalDisputes: 0,
      peakDay: EMPTY_PEAK_DAY,
      peakRegistrations: 0,
      averageRegistrations: 0,
    }
  }
  let totalRegistrations = 0
  let totalSubmissions = 0
  let totalDisputes = 0
  let peakDay = trend[0].day
  let peakRegistrations = trend[0].registrations
  for (const point of trend) {
    totalRegistrations += point.registrations
    totalSubmissions += point.submissions
    totalDisputes += point.disputes
    if (point.registrations > peakRegistrations) {
      peakRegistrations = point.registrations
      peakDay = point.day
    }
  }
  return {
    totalRegistrations,
    totalSubmissions,
    totalDisputes,
    peakDay,
    peakRegistrations,
    averageRegistrations: totalRegistrations / trend.length,
  }
}

function funnel(tournaments: Tournament[], submissions: ResultSubmission[]): FunnelStage[] {
  const registered = new Set(tournaments.flatMap((tournament) => tournament.registeredPlayerIds))
  const checkedIn = new Set(tournaments.flatMap((tournament) => tournament.checkedInPlayerIds))
  return [
    { label: 'Registered', value: registered.size },
    { label: 'Checked in', value: checkedIn.size },
    { label: 'Results submitted', value: submissions.length },
    { label: 'Approved', value: submissions.filter((submission) => submission.status === 'approved').length },
  ].filter((stage) => stage.value > 0)
}

function averageReviewMinutes(submissions: ResultSubmission[]): number {
  const durations: number[] = []
  for (const submission of submissions) {
    if (submission.status !== 'approved' || !submission.reviewedAt || !submission.submittedAt) continue
    durations.push((Date.parse(submission.reviewedAt) - Date.parse(submission.submittedAt)) / 60000)
  }
  if (durations.length === 0) return 0
  return Math.round(durations.reduce((total, minutes) => total + minutes, 0) / durations.length)
}

function disputeResolutionRate(disputes: Dispute[]): number {
  if (disputes.length === 0) return 100
  const resolved = disputes.filter((dispute) => dispute.status === 'resolved' || dispute.status === 'dismissed').length
  return Math.round((resolved / disputes.length) * 100)
}

function priorityQueue(submissions: ResultSubmission[], disputes: Dispute[]): PriorityItem[] {
  const byAtDescending = (a: PriorityItem, b: PriorityItem) => new Date(b.at).getTime() - new Date(a.at).getTime()
  const disputeItems = disputes
    .filter((dispute) => dispute.status === 'open' || dispute.status === 'in-review')
    .map((dispute): PriorityItem => ({
      id: dispute.id,
      kind: 'dispute',
      title: dispute.reason,
      detail: `${dispute.tournamentTitle} · opened by ${dispute.openedBy} against ${dispute.against}`,
      status: dispute.status,
      at: dispute.createdAt,
      href: '/admin/disputes',
    }))
    .sort(byAtDescending)
  const resultItems = submissions
    .filter((submission) => submission.status === 'pending')
    .map((submission): PriorityItem => ({
      id: submission.id,
      kind: 'result',
      title: submission.tournamentTitle,
      detail: `${submission.matchLabel} · ${submission.submittedBy} vs ${submission.opponent}`,
      status: submission.status,
      at: submission.submittedAt,
      href: '/admin/results',
    }))
    .sort(byAtDescending)
  return [...disputeItems, ...resultItems]
}

export function deriveAdminAnalytics(input: AdminAnalyticsInput): AdminAnalytics {
  const metrics = input.metrics
  const trend = input.trend ?? []
  const tournaments = input.tournaments ?? []
  const submissions = input.submissions ?? []
  const disputes = input.disputes ?? []
  const audit = input.audit ?? []

  const pendingResults =
    metrics?.pendingResults ?? submissions.filter((submission) => submission.status === 'pending').length
  const openDisputes =
    metrics?.openDisputes ??
    disputes.filter((dispute) => dispute.status === 'open' || dispute.status === 'in-review').length

  const format = new Intl.NumberFormat('en-US')
  const registeredPlayers = new Set(tournaments.flatMap((tournament) => tournament.registeredPlayerIds))
  const players = metrics?.totalPlayers ?? registeredPlayers.size
  const activeTournaments =
    metrics?.activeTournaments ?? tournaments.filter((tournament) => tournament.status !== 'completed').length
  const kpis: AdminKpi[] = [
    { id: 'players', label: 'Players', value: format.format(players), detail: 'All registered players', tone: 'ice' },
    {
      id: 'active-tournaments',
      label: 'Active tournaments',
      value: format.format(activeTournaments),
      detail: 'Tournaments in progress',
      tone: 'champagne',
    },
    { id: 'pending-results', label: 'Pending results', value: format.format(pendingResults), detail: 'Awaiting review', tone: 'coral' },
    { id: 'open-disputes', label: 'Open disputes', value: format.format(openDisputes), detail: 'Needs triage', tone: 'violet' },
  ]

  return {
    kpis,
    trendSummary: trendSummary(trend),
    statusMix: statusCounts(tournaments),
    gameMix: gameCounts(tournaments),
    funnel: funnel(tournaments, submissions),
    reviewLoad: {
      pendingResults,
      openDisputes,
      avgReviewMinutes: metrics?.avgReviewMinutes ?? averageReviewMinutes(submissions),
      resolutionRate: metrics?.resolutionRate ?? disputeResolutionRate(disputes),
    },
    priorityQueue: priorityQueue(submissions, disputes),
    activitySummary: activitySummaryFromAudit(audit),
  }
}
