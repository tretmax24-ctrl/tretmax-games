import { QueryClient } from '@tanstack/react-query'
import type { VerificationStatus } from '@/types'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

export const queryKeys = {
  games: ['games'] as const,
  game: (id: string) => ['game', id] as const,
  tournaments: (filters?: object) => ['tournaments', filters] as const,
  tournament: (id: string) => ['tournament', id] as const,
  players: ['players'] as const,
  player: (id: string) => ['player', id] as const,
  teams: ['teams'] as const,
  teamInvitations: ['team', 'invitations'] as const,
  teamStats: (teamId: string) => ['team', 'stats', teamId] as const,
  leaderboards: (gameId?: string) => ['leaderboards', gameId] as const,
  notifications: ['notifications'] as const,
  activity: ['activity'] as const,
  adminMetrics: ['admin', 'metrics'] as const,
  adminTrend: ['admin', 'trend'] as const,
  adminAudit: ['admin', 'audit'] as const,
  submissions: ['admin', 'submissions'] as const,
  disputes: ['admin', 'disputes'] as const,
  matches: (tournamentId?: string) => ['matches', tournamentId ?? 'all'] as const,
  match: (id: string) => ['match', id] as const,
  staffAssignments: ['admin', 'staff-assignments'] as const,
  teamMemberships: ['team', 'memberships'] as const,
  rooms: (scope?: object) => ['rooms', scope ?? {}] as const,
  joinDetails: (tournamentId: string, matchId?: string) => ['join-details', tournamentId, matchId ?? 'tournament'] as const,
  checkInReceipt: (tournamentId: string) => ['check-in-receipt', tournamentId] as const,
  reminderPreferences: (playerId: string) => ['reminder-preferences', playerId] as const,
  dueReminders: ['due-reminders'] as const,
  registrations: (tournamentId: string) => ['registrations', tournamentId] as const,
  standingSnapshots: (tournamentId?: string) => ['standing-snapshots', tournamentId ?? 'all'] as const,
  standingSnapshot: (id: string) => ['standing-snapshot', id] as const,
  schedulingConflicts: (input?: object) => ['scheduling-conflicts', input ?? {}] as const,
  approvals: (status?: string) => ['admin', 'approvals', status ?? 'all'] as const,
  auditExport: (filter?: object) => ['admin', 'audit-export', filter ?? {}] as const,
  refereeConflicts: (matchId?: string, refereeId?: string) => ['referee-conflicts', matchId ?? 'all', refereeId ?? 'all'] as const,
  verificationRequests: (status?: VerificationStatus) => ['verification-requests', status ?? 'all'] as const,
  ownData: (format?: 'json' | 'csv') => ['own-data', format ?? 'json'] as const,
  onboarding: (playerId?: string) => ['onboarding', playerId ?? 'me'] as const,

  // Root keys are invalidation targets only: they prefix-match every scoped
  // entry of a family, unlike a builder called with an empty filter.
  tournamentsRoot: ['tournaments'] as const,
  leaderboardsRoot: ['leaderboards'] as const,
  matchesRoot: ['matches'] as const,
  roomsRoot: ['rooms'] as const,
  standingSnapshotsRoot: ['standing-snapshots'] as const,
  schedulingConflictsRoot: ['scheduling-conflicts'] as const,
  approvalsRoot: ['admin', 'approvals'] as const,
  auditExportRoot: ['admin', 'audit-export'] as const,
  joinDetailsRoot: ['join-details'] as const,
  verificationRequestsRoot: ['verification-requests'] as const,
  refereeConflictsRoot: ['referee-conflicts'] as const,
  ownDataRoot: ['own-data'] as const,
}
