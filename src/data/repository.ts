import type {
  ActivityItem,
  AdminMetrics,
  AdminTrendPoint,
  AppNotification,
  AuditEntry,
  CreateTournamentInput,
  Dispute,
  DisputeStatus,
  Game,
  LeaderboardEntry,
  Player,
  ResultSubmission,
  Team,
  Tournament,
  TournamentFilters,
  TournamentStatus,
} from '@/types'

/**
 * Data-access contract. UI code only ever talks to this interface.
 * Swapping the local-demo implementation for a Supabase implementation
 * later requires no changes to screens or components.
 */
export interface Repository {
  getGames(): Promise<Game[]>
  getGame(id: string): Promise<Game | undefined>

  getTournaments(filters?: TournamentFilters): Promise<Tournament[]>
  getTournament(id: string): Promise<Tournament | undefined>
  registerForTournament(id: string, playerId: string): Promise<Tournament>
  checkIn(id: string, playerId: string): Promise<Tournament>

  getPlayers(): Promise<Player[]>
  getPlayer(id: string): Promise<Player | undefined>
  updatePlayer(id: string, patch: Partial<Player>): Promise<Player>

  getTeams(): Promise<Team[]>
  createTeam(input: { name: string; tag: string; gameId: Team['gameId']; captainId: string; region: string }): Promise<Team>

  getLeaderboards(gameId?: string): Promise<LeaderboardEntry[]>
  getNotifications(): Promise<AppNotification[]>
  markNotificationRead(id: string): Promise<void>
  markAllNotificationsRead(): Promise<void>
  getActivity(): Promise<ActivityItem[]>

  /* Admin command center. Authorization is mock-only here; in Supabase mode
     every call is scoped by Postgres RLS and server-side roles. */
  getAdminMetrics(): Promise<AdminMetrics>
  getAdminTrend(): Promise<AdminTrendPoint[]>
  getAdminAudit(): Promise<AuditEntry[]>
  getResultSubmissions(): Promise<ResultSubmission[]>
  reviewResultSubmission(id: string, decision: 'approved' | 'rejected', reviewNote: string): Promise<ResultSubmission>
  getDisputes(): Promise<Dispute[]>
  updateDisputeStatus(id: string, status: DisputeStatus, resolutionNote?: string): Promise<Dispute>
  createTournamentAsAdmin(input: CreateTournamentInput): Promise<Tournament>
  updateTournamentStatus(id: string, status: TournamentStatus): Promise<Tournament>
  adminCheckIn(tournamentId: string, playerId: string): Promise<Tournament>
}
