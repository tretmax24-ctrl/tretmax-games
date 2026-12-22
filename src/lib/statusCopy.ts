import type { BracketMatch, Match, MatchStatus, Tournament, TournamentStatus } from '@/types'
import { isRegistrationOpen } from '@/lib/scheduling'

export type StatusTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info'

export const tournamentStatusCopy: Record<TournamentStatus, string> = {
  live: 'Live',
  registering: 'Registration open',
  'check-in': 'Check-in open',
  upcoming: 'Scheduled',
  completed: 'Final',
}

export const tournamentStatusTone: Record<TournamentStatus, StatusTone> = {
  live: 'danger',
  registering: 'success',
  'check-in': 'warning',
  upcoming: 'info',
  completed: 'neutral',
}

export type TournamentStatusDisplay = {
  status: TournamentStatus
  label: string
  tone: StatusTone
  registrationClosed: boolean
}

/**
 * Chip copy for an event. A registering event whose deadline has passed has
 * closed registration even if its stored status has not been moved on yet.
 */
export function tournamentStatusDisplay(
  tournament: Pick<Tournament, 'status' | 'registrationDeadline'>,
  now: number = Date.now(),
): TournamentStatusDisplay {
  const registrationClosed = tournament.status === 'registering' && !isRegistrationOpen(tournament, now)
  return {
    status: tournament.status,
    label: registrationClosed ? 'Registration closed' : tournamentStatusCopy[tournament.status],
    tone: registrationClosed ? 'neutral' : tournamentStatusTone[tournament.status],
    registrationClosed,
  }
}

export const matchStatusCopy: Record<MatchStatus | BracketMatch['status'], string> = {
  scheduled: 'Scheduled',
  'check-in': 'Check-in open',
  'in-progress': 'In progress',
  'result-submitted': 'Result submitted',
  'under-review': 'Under review',
  completed: 'Completed',
  cancelled: 'Cancelled',
  disputed: 'Disputed',
  forfeited: 'Forfeited',
  live: 'Live',
}

export const matchStatusTone: Record<MatchStatus | BracketMatch['status'], StatusTone> = {
  scheduled: 'neutral',
  'check-in': 'warning',
  'in-progress': 'success',
  'result-submitted': 'info',
  'under-review': 'warning',
  completed: 'success',
  cancelled: 'neutral',
  disputed: 'danger',
  forfeited: 'danger',
  live: 'danger',
}

/** A public scoreboard hides unconfirmed scores and labels them explicitly. */
export function isPublicResultPending(match: Match | BracketMatch, publicView: boolean) {
  if (!publicView) return false
  if (!('tournamentId' in match)) return false
  if (match.status === 'completed') return false
  return match.scoreA === undefined && match.scoreB === undefined
}
