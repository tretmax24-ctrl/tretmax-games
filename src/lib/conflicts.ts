import type { Match, RefereeConflict, Team, TeamMembership } from '@/types'

/**
 * A referee must be independent of both sides and of the event's participant
 * pool. A manager who is not registered for the tournament is never a conflict.
 */
export function findRefereeConflicts(input: {
  match: Match
  refereeId: string
  matches: Match[]
  teams: Team[]
  teamMemberships: TeamMembership[]
}): RefereeConflict[] {
  const { match, refereeId, matches, teams, teamMemberships } = input
  const conflicts: RefereeConflict[] = []
  const add = (reason: RefereeConflict['reason']) => conflicts.push({ matchId: match.id, refereeId, reason })

  if (refereeId === match.a?.id || refereeId === match.b?.id) add('same-participant')

  const occupyingTeamIds = [match.a, match.b]
    .filter((side) => side?.isTeam && side.id)
    .map((side) => side!.id)
  const captainOf = new Set(teams
    .filter((team) => occupyingTeamIds.includes(team.id))
    .map((team) => team.captainId))
  if (occupyingTeamIds.length && (
    teamMemberships.some((membership) =>
      occupyingTeamIds.includes(membership.teamId) && membership.playerId === refereeId)
    || captainOf.has(refereeId)
  )) add('same-team')

  const alsoRegistered = matches.some((other) => other.id !== match.id
    && other.tournamentId === match.tournamentId
    && (other.a?.id === refereeId || other.b?.id === refereeId))
  if (alsoRegistered) add('same-tournament-participant')

  return conflicts
}
