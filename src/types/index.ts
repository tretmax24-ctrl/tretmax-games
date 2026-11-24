export type GameId =
  | 'codm'
  | 'pubgm'
  | 'freefire'
  | 'fc-mobile'
  | 'efootball'
  | '8ball'
  | 'chess'

export type TournamentFormat =
  | 'single-elimination'
  | 'double-elimination'
  | 'round-robin'
  | 'battle-royale'
  | 'league'
  | 'squad'
  | 'team-deathmatch'

export type TournamentStatus =
  | 'registering'
  | 'check-in'
  | 'upcoming'
  | 'live'
  | 'completed'

export type CompetitionScope = 'solo' | 'team' | 'both'

export interface Game {
  id: GameId
  name: string
  shortName: string
  tagline: string
  description: string
  genre: string
  scope: CompetitionScope
  platforms: string[]
  playerIdLabel: string
  icon: string
  formats: TournamentFormat[]
  gradient: string
  accent: string
  accentSoft: string
  activeTournaments: number
  totalPlayers: number
  rules: string[]
  statLabels: [string, string, string]
}

export interface Achievement {
  id: string
  title: string
  description: string
  icon: string
  rarity: 'common' | 'rare' | 'epic' | 'legendary'
  unlockedAt?: string
}

export interface PlayerGameId {
  gameId: GameId
  identifier: string
}

export interface PlayerStats {
  wins: number
  losses: number
  tournaments: number
  earnings: number
  rankPoints: number
  winRate: number
}

export interface Player {
  id: string
  handle: string
  displayName: string
  avatarGradient: string
  /** Client-cropped picture; stored locally, never sent to Supabase in this release. */
  avatarUrl?: string
  country: string
  city: string
  joinedAt: string
  bio: string
  verified: boolean
  gameIds: PlayerGameId[]
  stats: PlayerStats
  achievements: Achievement[]
  teamIds: string[]
  mainGame: GameId
  privacy?: PrivacySettings
  socialLinks?: SocialLink[]
  deletedAt?: string
}

export type ProfileVisibility = 'public' | 'friends' | 'private'

/** Visibility options are phrased as team mates; no friendship graph exists. */
export interface PrivacySettings {
  profileVisibility: ProfileVisibility
  hideStats: boolean
  hideFromSearch: boolean
}

export interface SocialLink {
  label: string
  url: string
}

export type VerificationStatus = 'pending' | 'approved' | 'rejected'

/** `proofNote` is a text reference only; identity documents are not uploaded. */
export interface VerificationRequest {
  id: string
  playerId: string
  proofNote: string
  status: VerificationStatus
  submittedAt: string
  reviewedAt?: string
  reviewNote?: string
  reviewerId?: string
}

export interface OnboardingProgress {
  playerId: string
  profileCompleted: boolean
  teamJoined: boolean
  tournamentEntered: boolean
  checkedIn: boolean
  updatedAt: string
}

export interface Team {
  id: string
  name: string
  tag: string
  gameId: GameId
  captainId: string
  memberIds: string[]
  region: string
  createdAt: string
  rankPoints: number
  wins: number
  losses: number
  gradient: string
}

export type TeamInvitationStatus = 'pending' | 'accepted' | 'declined' | 'expired' | 'revoked'

export interface TeamInvitation {
  id: string
  teamId: string
  inviterId: string
  inviteeId: string
  status: TeamInvitationStatus
  createdAt: string
  expiresAt: string
  respondedAt?: string
}

export interface TeamStats {
  teamId: string
  matchesPlayed: number
  wins: number
  losses: number
  tournamentsEntered: number
}

export interface BracketParticipant {
  id: string
  label: string
  seed: number
  score?: number
}

export interface BracketMatch {
  id: string
  round: number
  position: number
  a: BracketParticipant
  b: BracketParticipant
  status: 'scheduled' | 'live' | 'completed'
  scheduledAt: string
}

/* ---------------- Matchups (full lifecycle model) ---------------- */

export type MatchStatus =
  | 'scheduled'
  | 'check-in'
  | 'in-progress'
  | 'result-submitted'
  | 'under-review'
  | 'completed'
  | 'cancelled'
  | 'disputed'
  | 'forfeited'

export interface MatchParticipant {
  id: string
  label: string
  seed: number
  isTeam: boolean
}

export interface Match {
  id: string
  tournamentId: string
  tournamentTitle: string
  gameId: GameId
  round: number
  position: number
  a: MatchParticipant | null
  b: MatchParticipant | null
  matchType: 'solo' | 'team'
  scheduledAt: string
  status: MatchStatus
  scoreA?: number
  scoreB?: number
  winnerId?: string
  refereeId?: string
  resultEvidence?: string
  resultNote?: string
  verifiedAt?: string
  checkedInA?: boolean
  checkedInB?: boolean
  submittedBy?: string
  updatedAt?: string
}

export interface SubmitMatchResultInput {
  scoreA: number
  scoreB: number
  evidence: string
  submittedBy: string
}

export type { RoleCategory, RevokedRoleEntry, StaffAssignment, TeamMembership, TeamRole } from '@/lib/rbac'

export interface Standing {
  rank: number
  participantId: string
  label: string
  points: number
  wins: number
  losses: number
  prize?: string
}

export interface Tournament {
  id: string
  gameId: GameId
  title: string
  description: string
  format: TournamentFormat
  scope: CompetitionScope
  entryType: 'free' | 'paid'
  entryFee: number
  prizePool: number
  currency: string
  region: string
  maxParticipants: number
  currentParticipants: number
  registrationDeadline: string
  startDate: string
  endDate: string
  status: TournamentStatus
  checkInRequired: boolean
  featured: boolean
  rules: string[]
  eligibility: string[]
  gradient: string
  coverPattern: string
  registeredPlayerIds: string[]
  checkedInPlayerIds: string[]
  bracket: BracketMatch[]
  standings: Standing[]
  /** Optimistic-lock version, checked by the repository on every admin edit. */
  version: number
  updatedAt: string
}

export interface LeaderboardEntry {
  rank: number
  playerId: string
  gameId: GameId
  rankPoints: number
  wins: number
  losses: number
  winRate: number
  trend: number
}

export type NotificationType =
  | 'tournament'
  | 'registration'
  | 'match'
  | 'checkin'
  | 'bracket'
  | 'result'
  | 'team'
  | 'invitation'
  | 'dispute'
  | 'announcement'
  | 'reminder'
  | 'verification'

/* ---------------- Rooms, receipts and reminders ---------------- */

export type RoomScope = 'tournament' | 'match'

/** `lobbyPasswordRef` is an opaque reference; plaintext passwords are never stored. */
export interface RoomAssignment {
  id: string
  scope: RoomScope
  tournamentId: string
  matchId?: string
  roomId: string
  joinLink?: string
  lobbyPasswordRef?: string
  opensAt: string
  closesAt: string
  createdAt: string
}

export interface JoinDetails {
  roomId: string
  joinLink?: string
  opensAt: string
  closesAt: string
  available: boolean
  unavailableReason?: 'not-assigned' | 'outside-window' | 'not-eligible'
}

export interface CheckInReceipt {
  id: string
  tournamentId: string
  playerId: string
  code: string
  issuedAt: string
  expiresAt?: string
}

export type ReminderType =
  | 'checkin-opens'
  | 'checkin-closes'
  | 'match-start'
  | 'registration-deadline'

export interface ReminderPreference {
  playerId: string
  type: ReminderType
  enabled: boolean
}

export type ReminderStatus = 'pending' | 'sent' | 'cancelled'

export interface ScheduledReminder {
  id: string
  type: ReminderType
  tournamentId: string
  matchId?: string
  playerId: string
  dueAt: string
  status: ReminderStatus
  createdAt: string
}

export interface AppNotification {
  id: string
  type: NotificationType
  title: string
  body: string
  createdAt: string
  read: boolean
  /** Pending team invitation this notification asks the viewer to answer. */
  invitationId?: string
}

export interface ActivityItem {
  id: string
  type: 'registration' | 'result' | 'achievement' | 'team' | 'rank'
  title: string
  detail: string
  at: string
}

export interface TournamentFilters {
  gameId?: GameId
  format?: TournamentFormat
  status?: TournamentStatus
  entryType?: 'free' | 'paid'
  search?: string
}

/* ---------------- Admin command center (local demo) ---------------- */

export type ReviewStatus = 'pending' | 'approved' | 'rejected'

export interface ResultSubmission {
  id: string
  tournamentId: string
  tournamentTitle: string
  gameId: GameId
  matchLabel: string
  submittedBy: string
  opponent: string
  submittedScore: string
  submittedAt: string
  status: ReviewStatus
  evidenceNote: string
  reviewedAt?: string
  reviewNote?: string
}

export type DisputeStatus = 'open' | 'in-review' | 'resolved' | 'dismissed'

export interface Dispute {
  id: string
  tournamentId: string
  tournamentTitle: string
  openedBy: string
  against: string
  reason: string
  detail: string
  status: DisputeStatus
  createdAt: string
  updatedAt: string
  resolutionNote?: string
}

export interface AuditEntry {
  id: string
  at: string
  actor: string
  action: string
  target: string
  detail: string
  tone: 'volt' | 'aqua' | 'violet' | 'ember' | 'neutral'
}

/* ---------------- Governance ---------------- */

/** `payout-config` is a type-only placeholder while payments are paused. */
export type ApprovalAction = 'tournament-deletion' | 'role-grant' | 'payout-config'
export type ApprovalStatus = 'pending' | 'approved' | 'rejected'

export interface ApprovalRequest {
  id: string
  action: ApprovalAction
  targetRef: string
  detail: string
  requestedBy: string
  createdAt: string
  status: ApprovalStatus
  decidedBy?: string
  decidedAt?: string
  decisionNote?: string
}

export interface AuditFilter {
  from?: string
  to?: string
  actor?: string
  action?: string
}

export type RefereeConflictReason =
  | 'same-participant'
  | 'same-team'
  | 'same-tournament-participant'

export interface RefereeConflict {
  matchId: string
  refereeId: string
  reason: RefereeConflictReason
}

export interface AdminTrendPoint {
  day: string
  registrations: number
  submissions: number
  disputes: number
}

export interface AdminMetrics {
  totalPlayers: number
  activeTournaments: number
  pendingResults: number
  openDisputes: number
  registrationsToday: number
  checkedInToday: number
  resolutionRate: number
  avgReviewMinutes: number
}

export interface CreateTournamentInput {
  title: string
  gameId: GameId
  description: string
  format: TournamentFormat
  scope: CompetitionScope
  entryType: 'free' | 'paid'
  entryFee: number
  prizePool: number
  maxParticipants: number
  region: string
  registrationDeadline: string
  startDate: string
  endDate: string
  checkInRequired: boolean
  rules?: string[]
  eligibility?: string[]
}

/** An edit must carry the version the operator saw; `featured` is editable too. */
export type UpdateTournamentInput = Partial<CreateTournamentInput> & {
  expectedVersion: number
  rules?: string[]
  eligibility?: string[]
  featured?: boolean
  capacityReductionReason?: string
}

export type RegistrationStatus = 'registered' | 'waitlisted' | 'withdrawn' | 'removed'

export interface RegistrationRecord {
  id: string
  tournamentId: string
  playerId: string
  status: RegistrationStatus
  reason?: string
  createdAt: string
  updatedAt: string
  promotedAt?: string
}

export interface SchedulingConflict {
  id: string
  kind: 'tournament' | 'match'
  aRef: string
  bRef: string
  label: string
  startsAt: string
  endsAt: string
}

/** Immutable published result table; snapshots are never edited in place. */
export interface StandingSnapshot {
  id: string
  tournamentId: string
  title: string
  publishedAt: string
  publishedBy: string
  standings: Standing[]
  immutable: true
}
