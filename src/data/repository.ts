import type {
  ActivityItem,
  AdminMetrics,
  AdminTrendPoint,
  AppNotification,
  ApprovalRequest,
  ApprovalStatus,
  AuditEntry,
  AuditFilter,
  CheckInReceipt,
  CreateTournamentInput,
  Dispute,
  DisputeStatus,
  Game,
  JoinDetails,
  RegistrationRecord,
  RefereeConflict,
  SchedulingConflict,
  StandingSnapshot,
  LeaderboardEntry,
  Match,
  OnboardingProgress,
  MatchStatus,
  Player,
  ReminderPreference,
  ReminderType,
  ResultSubmission,
  RoomAssignment,
  ScheduledReminder,
  StaffAssignment,
  SubmitMatchResultInput,
  Team,
  UpdateTournamentInput,
  TeamInvitation,
  VerificationRequest,
  VerificationStatus,
  TeamMembership,
  TeamStats,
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
  getTeamInvitations(teamId?: string): Promise<TeamInvitation[]>
  createTeamInvitation(teamId: string, inviteeId: string): Promise<TeamInvitation>
  respondToInvitation(id: string, accept: boolean): Promise<TeamInvitation>
  revokeInvitation(id: string): Promise<TeamInvitation>
  addTeamMember(teamId: string, playerId: string): Promise<Team>
  removeTeamMember(teamId: string, playerId: string): Promise<Team>
  transferCaptaincy(teamId: string, newCaptainId: string): Promise<Team>
  getTeamStats(teamId: string): Promise<TeamStats>

  getLeaderboards(gameId?: string): Promise<LeaderboardEntry[]>
  getNotifications(): Promise<AppNotification[]>
  createNotification(input: {
    playerId: string
    type: AppNotification['type']
    title: string
    body: string
  }): Promise<AppNotification>
  markNotificationRead(id: string): Promise<void>
  markAllNotificationsRead(): Promise<void>
  getActivity(): Promise<ActivityItem[]>

  /* Admin command center. Authorization is mock-only here; in Supabase mode
     every call is scoped by Postgres RLS and server-side roles. */
  getAdminMetrics(): Promise<AdminMetrics>
  getAdminTrend(): Promise<AdminTrendPoint[]>
  getAdminAudit(): Promise<AuditEntry[]>
  /* Governance: exports are read-only; approvals gate destructive actions. */
  getAuditExport(filter: AuditFilter, format: 'csv' | 'json'): Promise<string>
  getApprovalRequests(status?: ApprovalStatus): Promise<ApprovalRequest[]>
  createApprovalRequest(input: Pick<ApprovalRequest, 'action' | 'targetRef' | 'detail' | 'requestedBy'>): Promise<ApprovalRequest>
  decideApprovalRequest(
    id: string,
    decision: 'approved' | 'rejected',
    note: string,
    ownerId: string,
  ): Promise<ApprovalRequest>
  deleteTournamentAsOwner(tournamentId: string, approvalId: string): Promise<void>
  revokeExpiredStaffAssignments(nowIso?: string): Promise<StaffAssignment[]>
  findRefereeConflicts(matchId: string, refereeId: string): Promise<RefereeConflict[]>
  getResultSubmissions(): Promise<ResultSubmission[]>
  reviewResultSubmission(id: string, decision: 'approved' | 'rejected', reviewNote: string): Promise<ResultSubmission>
  getDisputes(): Promise<Dispute[]>
  updateDisputeStatus(id: string, status: DisputeStatus, resolutionNote?: string): Promise<Dispute>
  createTournamentAsAdmin(input: CreateTournamentInput): Promise<Tournament>
  updateTournamentAsAdmin(id: string, input: UpdateTournamentInput): Promise<Tournament>
  updateTournamentStatus(id: string, status: TournamentStatus): Promise<Tournament>
  adminCheckIn(tournamentId: string, playerId: string): Promise<Tournament>

  /* Event operations. Authorization is re-checked by RLS in Supabase mode. */
  getRegistrations(tournamentId: string): Promise<RegistrationRecord[]>
  adminAddRegistration(tournamentId: string, playerId: string, options?: { overrideCapacity?: boolean }): Promise<Tournament>
  adminRemoveRegistration(tournamentId: string, playerId: string, reason: string): Promise<Tournament>
  promoteRegistration(tournamentId: string, playerId: string): Promise<Tournament>
  bulkCheckIn(tournamentId: string, playerIds: string[]): Promise<Tournament>
  exportRegistrationsCsv(tournamentId: string): Promise<string>
  findSchedulingConflicts(input: {
    gameId?: string
    region?: string
    startsAt: string
    endsAt: string
    excludeTournamentId?: string
  }): Promise<SchedulingConflict[]>
  findMatchConflicts(input: {
    participantIds: string[]
    startsAt: string
    endsAt: string
    excludeMatchId?: string
  }): Promise<SchedulingConflict[]>
  scheduleMatch(matchId: string, scheduledAt: string): Promise<Match>
  publishStandings(tournamentId: string, publishedBy: string): Promise<StandingSnapshot>
  getStandingSnapshot(id: string): Promise<StandingSnapshot | undefined>
  getStandingSnapshots(tournamentId?: string): Promise<StandingSnapshot[]>
  exportStandingsCsv(snapshotId: string): Promise<string>

  /* Matchups and contextual roles. Authorization is re-checked by Postgres
     RLS/policies in Supabase mode; mock mode simulates the same rules. */
  getMatches(tournamentId?: string): Promise<Match[]>
  getMatch(id: string): Promise<Match | undefined>
  generateMatches(tournamentId: string): Promise<Match[]>
  checkInMatch(matchId: string, participantId: string): Promise<Match>
  startMatch(matchId: string): Promise<Match>
  submitMatchResult(matchId: string, input: SubmitMatchResultInput): Promise<Match>
  reviewMatchResult(
    matchId: string,
    decision: 'approved' | 'rejected',
    note: string,
    reviewerId: string,
  ): Promise<Match>
  assignReferee(matchId: string, refereeId: string): Promise<Match>
  setMatchStatus(matchId: string, status: MatchStatus): Promise<Match>
  getStaffAssignments(): Promise<StaffAssignment[]>
  setStaffAssignment(input: Omit<StaffAssignment, 'createdAt'>): Promise<StaffAssignment>
  removeStaffAssignment(userId: string, role: StaffAssignment['role'], tournamentId?: string): Promise<void>
  getTeamMemberships(): Promise<TeamMembership[]>

  /* Rooms, join details and in-person receipts. Visibility is decided by the
     repository/access context; an `isAdmin` hint from the caller is ignored. */
  getRoomAssignments(scope?: { tournamentId?: string; matchId?: string }): Promise<RoomAssignment[]>
  setRoomAssignment(input: Omit<RoomAssignment, 'id' | 'createdAt'>): Promise<RoomAssignment>
  bulkAssignRooms(input: {
    tournamentId: string
    matchIds: string[]
    roomPrefix: string
    joinLinkBase?: string
    opensAt: string
    closesAt: string
  }): Promise<RoomAssignment[]>
  getJoinDetails(input: {
    tournamentId: string
    playerId: string
    matchId?: string
    isAdmin?: boolean
  }): Promise<JoinDetails>
  getCheckInReceipt(tournamentId: string, playerId: string): Promise<CheckInReceipt | undefined>

  /* Preferences are per player; due rows are scheduled from the local tab in
     this release. Server-side cron/Edge scheduling is deferred. */
  getReminderPreferences(playerId: string): Promise<ReminderPreference[]>
  setReminderPreference(playerId: string, type: ReminderType, enabled: boolean): Promise<ReminderPreference>
  scheduleReminders(tournamentId: string): Promise<ScheduledReminder[]>
  getDueReminders(nowIso?: string): Promise<ScheduledReminder[]>
  markReminderSent(id: string): Promise<ScheduledReminder>

  /* Account settings, verification and data rights. All reads stay scoped to
     the caller through RLS in Supabase mode; mock mode uses session context. */
  isHandleAvailable(handle: string, excludePlayerId?: string): Promise<boolean>
  getVerificationRequests(status?: VerificationStatus): Promise<VerificationRequest[]>
  submitVerificationRequest(playerId: string, proofNote: string): Promise<VerificationRequest>
  reviewVerificationRequest(
    id: string,
    decision: 'approved' | 'rejected',
    reviewNote: string,
    reviewerId: string,
  ): Promise<VerificationRequest>
  exportOwnData(playerId: string, format: 'json' | 'csv'): Promise<string>
  requestAccountDeletion(playerId: string, confirmation: string): Promise<void>
  getOnboardingProgress(playerId: string): Promise<OnboardingProgress>
  setOnboardingStep(
    playerId: string,
    step: 'profileCompleted' | 'teamJoined' | 'tournamentEntered' | 'checkedIn',
    done: boolean,
  ): Promise<OnboardingProgress>
}
