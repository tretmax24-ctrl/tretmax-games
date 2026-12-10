import type { Repository } from './repository'
import { games } from './fixtures/games'
import { players as seedPlayers, currentPlayerId } from './fixtures/players'
import { teams as seedTeams } from './fixtures/teams'
import { tournaments as seedTournaments } from './fixtures/tournaments'
import { activity, notifications as seedNotifications } from './fixtures/notifications'
import {
  adminToday,
  adminTrend,
  auditLog as seedAudit,
  disputes as seedDisputes,
  resultSubmissions as seedSubmissions,
} from './fixtures/admin'
import { isValidHandle, normaliseHandle, ownDataCsv, validateSocialLinks } from '@/lib/accountSettings'
import { auditToCsv, auditToJson, filterAudit } from '@/lib/auditExport'
import { isProfilePictureSource } from '@/lib/profilePicture'
import { findRefereeConflicts as checkRefereeConflicts } from '@/lib/conflicts'
import { buildPlayerLeaderboard } from '@/lib/ranking'
import { advanceWinners, canTransition, generateSingleElimination, toBracketMatch } from '@/lib/matchup'
import {
  findParticipantConflicts,
  findTournamentConflicts,
  REGISTRATION_CSV_HEADERS,
  STANDINGS_CSV_HEADERS,
  toCsv,
} from '@/lib/scheduling'
import { sleep, uid } from '@/lib/utils'
import type {
  AdminMetrics,
  AppNotification,
  ApprovalRequest,
  AuditEntry,
  BracketMatch,
  CheckInReceipt,
  Dispute,
  JoinDetails,
  Match,
  OnboardingProgress,
  MatchParticipant,
  MatchStatus,
  Player,
  RegistrationRecord,
  ReminderPreference,
  ReminderType,
  ResultSubmission,
  RevokedRoleEntry,
  Standing,
  StandingSnapshot,
  RoomAssignment,
  ScheduledReminder,
  StaffAssignment,
  SubmitMatchResultInput,
  Team,
  TeamInvitation,
  TeamMembership,
  TeamStats,
  Tournament,
  TournamentStatus,
  UpdateTournamentInput,
  VerificationRequest,
} from '@/types'

const STORAGE_KEY = 'tretmax:demo-state:v1'
const AUTH_STORAGE_KEY = 'tretmax:auth:v1'

/** Seeded admin/owner from fixtures; used as the local tournament organiser. */
const ORGANISER_PLAYER_ID = currentPlayerId

/** A demo invitation that makes the seeded invitation notification actionable. */
const seededInvitation: TeamInvitation = {
  id: 'inv_fixture',
  teamId: 't_vortex',
  inviterId: 'p_10',
  inviteeId: currentPlayerId,
  status: 'pending',
  createdAt: '2026-11-20T00:00:00.000Z',
  expiresAt: '2099-01-01T00:00:00.000Z',
}

/** Read the signed-in player at call time so session switches affect authorization. */
function currentActorId(): string {
  if (typeof localStorage === 'undefined') return currentPlayerId
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return currentPlayerId
    const parsed = JSON.parse(raw) as { playerId?: string | null; state?: { playerId?: string | null } }
    return parsed.state?.playerId ?? parsed.playerId ?? currentPlayerId
  } catch {
    return currentPlayerId
  }
}

/** Session role is trusted local context; callers cannot pass an isAdmin hint. */
function currentActorRole(): string {
  if (typeof localStorage === 'undefined') return 'player'
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return 'player'
    const parsed = JSON.parse(raw) as {
      role?: string
      state?: { role?: string }
    }
    return parsed.state?.role ?? parsed.role ?? 'player'
  } catch {
    return 'player'
  }
}

interface PersistedState {
  registrations: Record<string, string[]>
  checkIns: Record<string, string[]>
  playerPatches: Record<string, Partial<Player>>
  notifications: ScopedAppNotification[]
  teams: Team[]
  teamInvitations: TeamInvitation[]
  /* Local workspace operations state */
  adminTournaments: Tournament[]
  tournamentStatusPatches: Record<string, TournamentStatus>
  tournamentPatches: Record<string, Partial<Tournament>>
  registrationRecords: RegistrationRecord[]
  matchSchedules: Record<string, string>
  standingSnapshots: StandingSnapshot[]
  submissions: ResultSubmission[]
  disputes: Dispute[]
  audit: AuditEntry[]
  approvalRequests: ApprovalRequest[]
  deletedTournamentIds: string[]
  expiredRoleRevocations: RevokedRoleEntry[]
  matches: Match[]
  staffAssignments: StaffAssignment[]
  teamMemberships: TeamMembership[]
  bracketPatches: Record<string, BracketMatch[]>
  roomAssignments: RoomAssignment[]
  checkInReceipts: CheckInReceipt[]
  reminderPreferences: ReminderPreference[]
  scheduledReminders: ScheduledReminder[]
  verificationRequests: VerificationRequest[]
  onboardingProgress: OnboardingProgress[]
  deletedPlayerIds: string[]
}

const seedMemberships = (): TeamMembership[] => seedTeams.flatMap((team) =>
  team.memberIds.map((playerId) => ({
    teamId: team.id,
    playerId,
    role: playerId === team.captainId ? 'captain' as const : 'member' as const,
  })),
)

const defaultState = (): PersistedState => ({
  registrations: {},
  checkIns: {},
  playerPatches: {},
  notifications: seedNotifications.map((item) => ({ ...item, playerId: currentPlayerId })),
  teams: seedTeams.map((item) => clone(item)),
  teamInvitations: [clone(seededInvitation)],
  adminTournaments: [],
  tournamentStatusPatches: {},
  tournamentPatches: {},
  registrationRecords: [],
  matchSchedules: {},
  standingSnapshots: [],
  submissions: seedSubmissions.map((item) => ({ ...item })),
  disputes: seedDisputes.map((item) => ({ ...item })),
  audit: seedAudit.map((item) => ({ ...item })),
  approvalRequests: [],
  deletedTournamentIds: [],
  expiredRoleRevocations: [],
  matches: [],
  staffAssignments: [],
  teamMemberships: seedMemberships(),
  bracketPatches: {},
  roomAssignments: [],
  checkInReceipts: [],
  reminderPreferences: [],
  scheduledReminders: [],
  verificationRequests: [],
  onboardingProgress: [],
  deletedPlayerIds: [],
})

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultState()
    const parsed = JSON.parse(raw) as Partial<PersistedState>
    return { ...defaultState(), ...parsed }
  } catch {
    return defaultState()
  }
}

function saveState(state: PersistedState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Storage unavailable — the demo still works in-memory for this session.
  }
}

const LATENCY = 260

/** Clone so callers can never mutate the underlying fixtures. */
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T

function hydrateTournaments(state: PersistedState): Tournament[] {
  return [...seedTournaments.map((item) => clone(item)), ...state.adminTournaments.map((item) => clone(item))]
    .filter((tournament) => !state.deletedTournamentIds.includes(tournament.id))
    .map(
    (tournament) => {
      const registeredCount = state.registrations[tournament.id]?.length ?? tournament.registeredPlayerIds.length
      return {
        ...tournament,
        ...(state.tournamentPatches[tournament.id] ?? {}),
        registeredPlayerIds: state.registrations[tournament.id] ?? tournament.registeredPlayerIds,
        checkedInPlayerIds: state.checkIns[tournament.id] ?? tournament.checkedInPlayerIds,
        currentParticipants: tournament.currentParticipants + (registeredCount - tournament.registeredPlayerIds.length),
        status: state.tournamentStatusPatches[tournament.id] ?? tournament.status,
        bracket: state.bracketPatches[tournament.id] ?? tournament.bracket,
      }
    },
  )
}

function hydratePlayers(state: PersistedState): Player[] {
  return seedPlayers.map((player) => ({ ...clone(player), ...(state.playerPatches[player.id] ?? {}) }))
}

type ScopedAppNotification = AppNotification & { playerId?: string }
type NewScopedNotification = Omit<AppNotification, 'id' | 'createdAt' | 'read'> & { playerId: string }

function pushNotification(state: PersistedState, notification: NewScopedNotification) {
  state.notifications.unshift({
    ...notification,
    id: uid('n'),
    createdAt: new Date().toISOString(),
    read: false,
  })
}

/**
 * Deliver a notification for somebody other than the acting player. Local
 * notifications are workspace-global, so the actor's own row (written by the
 * mutation itself) is left untouched and cross-player rows are appended here.
 */
function notify(playerId: string, type: AppNotification['type'], title: string, body: string) {
  if (playerId === currentActorId()) return
  const state = loadState()
  pushNotification(state, { playerId, type, title, body })
  saveState(state)
}

/** Resolve stored player ids and the handle-based labels used by admin fixtures. */
function resolvePlayerId(state: PersistedState, value?: string): string | undefined {
  if (!value) return undefined
  const players = hydratePlayers(state)
  return (players.find((item) => item.id === value) ?? players.find((item) => item.handle === value))?.id
}

function pushAudit(
  state: PersistedState,
  entry: Pick<AuditEntry, 'action' | 'target' | 'detail' | 'tone'>,
) {
  state.audit.unshift({
    ...entry,
    id: uid('au'),
    at: new Date().toISOString(),
    actor: 'Operations Admin',
  })
}

/**
 * SQL DELETE triggers have no NEW row. Governance deletions audit the removed
 * row (OLD) explicitly instead of relying on the UPDATE-only audit trigger.
 */
function pushOldAudit(
  state: PersistedState,
  old: Pick<AuditEntry, 'target' | 'detail' | 'tone'>,
  action: string,
) {
  state.audit.unshift({
    ...old,
    id: uid('au'),
    at: new Date().toISOString(),
    actor: currentActorId(),
    action,
  })
}

function requireMatch(state: PersistedState, id: string): Match {
  const match = state.matches.find((item) => item.id === id)
  if (!match) throw new Error('Match not found')
  return match
}

function requireTeam(state: PersistedState, id: string): Team {
  const team = state.teams.find((item) => item.id === id)
  if (!team) throw new Error('Team not found')
  return team
}

function requirePlayer(state: PersistedState, id: string): Player {
  const player = hydratePlayers(state).find((item) => item.id === id)
  if (!player) throw new Error('Player not found')
  return player
}

const INVITATION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000

function syncTeamMembership(state: PersistedState, team: Team, player: Player, add: boolean) {
  state.teamMemberships = state.teamMemberships.filter(
    (item) => item.teamId !== team.id || item.playerId !== player.id,
  )
  if (add) {
    if (!team.memberIds.includes(player.id)) team.memberIds = [...team.memberIds, player.id]
    state.teamMemberships.push({
      teamId: team.id,
      playerId: player.id,
      role: player.id === team.captainId ? 'captain' : 'member',
    })
    state.playerPatches[player.id] = {
      ...(state.playerPatches[player.id] ?? {}),
      teamIds: [...new Set([...player.teamIds, team.id])],
    }
  } else {
    team.memberIds = team.memberIds.filter((id) => id !== player.id)
    state.playerPatches[player.id] = {
      ...(state.playerPatches[player.id] ?? {}),
      teamIds: player.teamIds.filter((id) => id !== team.id),
    }
  }
}

const REMINDER_TYPES: ReminderType[] = ['checkin-opens', 'checkin-closes', 'match-start', 'registration-deadline']

const shortId = (value: string) => value.replace(/^[a-z]+_/i, '').slice(0, 12)

const receiptCode = () => {
  const suffix = uid('rc').replace(/^rc_/, '').toUpperCase().padEnd(6, '0').slice(0, 6)
  return suffix.replace(/[^A-Z0-9]/g, '0')
}

function issueReceipt(state: PersistedState, tournamentId: string, playerId: string) {
  const existing = state.checkInReceipts.find((row) =>
    row.tournamentId === tournamentId && row.playerId === playerId,
  )
  if (existing) return existing
  const receipt: CheckInReceipt = {
    id: uid('rcpt'),
    tournamentId,
    playerId,
    code: `TMX-${shortId(tournamentId)}-${shortId(playerId)}-${receiptCode()}`,
    issuedAt: new Date().toISOString(),
  }
  state.checkInReceipts.unshift(receipt)
  return receipt
}

const ACTIVE_REGISTRATION_STATUSES: RegistrationRecord['status'][] = ['registered', 'waitlisted']

/** Legacy workspaces have no status rows; their existing entries are authoritative registrations. */
function registrationRecords(state: PersistedState, tournament: Tournament): RegistrationRecord[] {
  const stored = state.registrationRecords.filter((row) => row.tournamentId === tournament.id)
  if (stored.length) {
    return [...stored].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
  }
  return tournament.registeredPlayerIds.map((playerId) => ({
    id: `rr_${tournament.id}_${playerId}`,
    tournamentId: tournament.id,
    playerId,
    status: 'registered' as const,
    createdAt: tournament.updatedAt,
    updatedAt: tournament.updatedAt,
  }))
}

/** Registration records are authoritative; mirror them into the legacy arrays the UI already reads. */
function saveRegistrationRecords(state: PersistedState, tournamentId: string, records: RegistrationRecord[]) {
  state.registrationRecords = [
    ...state.registrationRecords.filter((row) => row.tournamentId !== tournamentId),
    ...records,
  ]
  const registered = records
    .filter((row) => row.status === 'registered')
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
    .map((row) => row.playerId)
  state.registrations[tournamentId] = registered
  state.checkIns[tournamentId] = (state.checkIns[tournamentId] ?? []).filter((id) => registered.includes(id))
}

const playerLabel = (state: PersistedState, playerId: string) =>
  hydratePlayers(state).find((item) => item.id === playerId)?.handle ?? playerId

const reminderKey = (row: Pick<ScheduledReminder, 'type' | 'tournamentId' | 'matchId' | 'playerId' | 'dueAt'>) =>
  `${row.type}|${row.tournamentId}|${row.matchId ?? ''}|${row.playerId}|${row.dueAt}`

function requireOrganiser() {
  const role = currentActorRole()
  if (role !== 'admin' && role !== 'owner') {
    throw new Error('Only an organiser can manage room details')
  }
}

/** Event operations use the same trusted session role as room management. */
function requireTournamentManager(action: string) {
  const role = currentActorRole()
  if (role !== 'admin' && role !== 'owner') {
    throw new Error(`Only an organiser can ${action}`)
  }
}

function requireRoomTournament(state: PersistedState, id: string) {
  const tournament = hydrateTournaments(state).find((item) => item.id === id)
  if (!tournament) throw new Error('Tournament not found')
  return tournament
}

function validateRoomWindow(opensAt: string, closesAt: string) {
  if (!Number.isFinite(Date.parse(opensAt)) || !Number.isFinite(Date.parse(closesAt))) {
    throw new Error('Enter valid room dates')
  }
  if (Date.parse(opensAt) >= Date.parse(closesAt)) {
    throw new Error('Room must open before it closes')
  }
}

function makeRoom(input: Omit<RoomAssignment, 'id' | 'createdAt'>): RoomAssignment {
  return {
    ...input,
    id: uid('room'),
    createdAt: new Date().toISOString(),
  }
}

/** Trusted local access facts never include a caller-supplied `isAdmin` hint. */
function canViewRoom(state: PersistedState, tournamentId: string, playerId: string) {
  if (['admin', 'owner'].includes(currentActorRole())) return true
  if (state.staffAssignments.some((item) =>
    item.userId === playerId &&
    ['tournament_manager', 'match_referee'].includes(item.role) &&
    (item.tournamentId === '*' || item.tournamentId === tournamentId),
  )) return true
  const tournament = hydrateTournaments(state).find((item) => item.id === tournamentId)
  const registered = state.registrations[tournamentId] ?? tournament?.registeredPlayerIds ?? []
  const checkedIn = state.checkIns[tournamentId] ?? tournament?.checkedInPlayerIds ?? []
  return registered.includes(playerId) || checkedIn.includes(playerId)
}

/** Generated brackets are the source of truth once a matchup exists. */
function syncBrackets(state: PersistedState) {
  const tournamentIds = [...new Set(state.matches.map((match) => match.tournamentId))]
  const patches: Record<string, BracketMatch[]> = {}
  for (const tournamentId of tournamentIds) {
    patches[tournamentId] = state.matches
      .filter((match) => match.tournamentId === tournamentId)
      .map(toBracketMatch)
  }
  state.bracketPatches = patches
}

const ONBOARDING_STEPS = ['profileCompleted', 'teamJoined', 'tournamentEntered', 'checkedIn'] as const

/** First read reflects existing behaviour; explicit updates are then authoritative. */
function deriveOnboardingProgress(state: PersistedState, playerId: string): OnboardingProgress {
  const player = hydratePlayers(state).find((item) => item.id === playerId)
  const tournaments = hydrateTournaments(state)
  const explicit = state.onboardingProgress.find((item) => item.playerId === playerId)
  const derived: OnboardingProgress = {
    playerId,
    profileCompleted: Boolean(player?.displayName?.trim() && player?.bio?.trim()),
    teamJoined: Boolean(player?.teamIds.length || state.teams.some((team) => team.memberIds.includes(playerId))),
    tournamentEntered: Boolean(
      Object.values(state.registrations).some((ids) => ids.includes(playerId)) ||
      tournaments.some((event) => event.registeredPlayerIds.includes(playerId)),
    ),
    checkedIn: Boolean(
      Object.values(state.checkIns).some((ids) => ids.includes(playerId)) ||
      tournaments.some((event) => event.checkedInPlayerIds.includes(playerId)),
    ),
    updatedAt: new Date().toISOString(),
  }
  return explicit ? { ...derived, ...explicit } : derived
}

function ownExportData(state: PersistedState, playerId: string) {
  const player = hydratePlayers(state).find((item) => item.id === playerId)
  if (!player) throw new Error('Player not found')
  const { deletedAt: _deletedAt, ...visiblePlayer } = player
  const tournaments = hydrateTournaments(state)
  const registrations = tournaments
    .filter((event) => (state.registrations[event.id] ?? event.registeredPlayerIds).includes(playerId))
    .map((event) => ({ tournamentId: event.id, status: 'registered' }))
  const checkedIn = tournaments
    .filter((event) => (state.checkIns[event.id] ?? event.checkedInPlayerIds).includes(playerId))
    .map((event) => event.id)
  const teamIds = new Set(state.teams
    .filter((team) => team.memberIds.includes(playerId) || team.captainId === playerId)
    .map((team) => team.id))

  return {
    player: visiblePlayer,
    teams: state.teams.filter((team) => teamIds.has(team.id)).map((team) => clone(team)),
    registrations,
    checkedIn,
    notifications: clone(state.notifications).filter((item) => item.playerId === playerId),
    matches: clone(state.matches).filter((match) =>
      [match.a?.id, match.b?.id, match.submittedBy].includes(playerId) ||
      (match.a?.isTeam === false && match.a?.id === playerId) ||
      (match.b?.isTeam === false && match.b?.id === playerId),
    ),
    verificationRequests: clone(state.verificationRequests).filter((item) => item.playerId === playerId),
  }
}

export const mockRepository: Repository = {
  async getGames() {
    await sleep(LATENCY / 2)
    return clone(games)
  },

  async getGame(id) {
    await sleep(LATENCY / 3)
    return clone(games.find((game) => game.id === id))
  },

  async getTournaments(filters) {
    await sleep(LATENCY)
    const state = loadState()
    let result = hydrateTournaments(state)
    if (filters?.gameId) result = result.filter((item) => item.gameId === filters.gameId)
    if (filters?.format) result = result.filter((item) => item.format === filters.format)
    if (filters?.status) result = result.filter((item) => item.status === filters.status)
    if (filters?.entryType) result = result.filter((item) => item.entryType === filters.entryType)
    if (filters?.search) {
      const query = filters.search.toLowerCase()
      result = result.filter(
        (item) => item.title.toLowerCase().includes(query) || item.description.toLowerCase().includes(query),
      )
    }
    return result
  },

  async getTournament(id) {
    await sleep(LATENCY / 2)
    return hydrateTournaments(loadState()).find((item) => item.id === id)
  },

  async registerForTournament(id, playerId) {
    await sleep(LATENCY)
    const state = loadState()
    const tournament = hydrateTournaments(state).find((item) => item.id === id)
    if (!tournament) throw new Error('Tournament not found')
    if (tournament.status !== 'registering') throw new Error('Registration is closed for this tournament')
    const registered = state.registrations[id] ?? [...tournament.registeredPlayerIds]
    if (registered.includes(playerId)) throw new Error('You are already registered')
    if (registered.length >= tournament.maxParticipants) throw new Error('This tournament is full')
    registered.push(playerId)
    state.registrations[id] = registered
    pushNotification(state, {
      playerId,
      type: 'registration',
      title: 'Registration confirmed',
      body: `You are in for ${tournament.title}. Watch your check-in deadline.`,
    })
    saveState(state)
    const registrant = hydratePlayers(state).find((item) => item.id === playerId)
    notify(
      ORGANISER_PLAYER_ID,
      'registration',
      'New registration',
      `${registrant?.handle ?? playerId} registered for ${tournament.title}.`,
    )
    return hydrateTournaments(state).find((item) => item.id === id)!
  },

  async checkIn(id, playerId) {
    await sleep(LATENCY)
    const state = loadState()
    const tournament = hydrateTournaments(state).find((item) => item.id === id)
    if (!tournament) throw new Error('Tournament not found')
    if (!tournament.checkInRequired) throw new Error('Check-in is not required for this tournament')
    const registered = state.registrations[id] ?? tournament.registeredPlayerIds
    if (!registered.includes(playerId)) throw new Error('Register before checking in')
    const checkedIn = state.checkIns[id] ?? [...tournament.checkedInPlayerIds]
    if (checkedIn.includes(playerId)) throw new Error('Already checked in')
    checkedIn.push(playerId)
    state.checkIns[id] = checkedIn
    issueReceipt(state, id, playerId)
    pushNotification(state, {
      playerId,
      type: 'checkin',
      title: 'Check-in complete',
      body: `Your spot at ${tournament.title} is confirmed.`,
    })
    saveState(state)
    const checkedInPlayer = hydratePlayers(state).find((item) => item.id === playerId)
    notify(
      ORGANISER_PLAYER_ID,
      'checkin',
      'Player checked in',
      `${checkedInPlayer?.handle ?? playerId} checked in for ${tournament.title}.`,
    )
    return hydrateTournaments(state).find((item) => item.id === id)!
  },

  async getPlayers() {
    await sleep(LATENCY / 2)
    return hydratePlayers(loadState()).filter((player) => !player.deletedAt)
  },

  async getPlayer(id) {
    await sleep(LATENCY / 3)
    return hydratePlayers(loadState()).find((player) => player.id === id)
  },

  async updatePlayer(id, patch) {
    await sleep(LATENCY)
    const state = loadState()
    const player = hydratePlayers(state).find((item) => item.id === id)
    if (!player) throw new Error('Player not found')
    if (patch.handle !== undefined && !(await mockRepository.isHandleAvailable(patch.handle, id))) {
      throw new Error('That handle is already taken.')
    }
    if (patch.socialLinks !== undefined) validateSocialLinks(patch.socialLinks)
    if (patch.avatarUrl !== undefined && patch.avatarUrl !== '' && !isProfilePictureSource(patch.avatarUrl)) {
      throw new Error('Choose a valid profile picture.')
    }
    state.playerPatches[id] = { ...(state.playerPatches[id] ?? {}), ...patch }
    saveState(state)
    return hydratePlayers(state).find((item) => item.id === id)!
  },

  async getTeams() {
    await sleep(LATENCY / 2)
    return clone(loadState().teams)
  },

  async createTeam(input) {
    await sleep(LATENCY)
    const state = loadState()
    const team: Team = {
      id: uid('t'),
      name: input.name,
      tag: input.tag.toUpperCase().slice(0, 5),
      gameId: input.gameId,
      captainId: input.captainId,
      memberIds: [input.captainId],
      region: input.region,
      createdAt: new Date().toISOString(),
      rankPoints: 0,
      wins: 0,
      losses: 0,
      gradient: 'linear-gradient(135deg, #C6FF4A, #8B5CF6)',
    }
    state.teams.unshift(team)
    state.teamMemberships = [
      ...state.teamMemberships.filter((membership) => membership.teamId !== team.id),
      ...team.memberIds.map((playerId) => ({
        teamId: team.id,
        playerId,
        role: playerId === team.captainId ? 'captain' as const : 'member' as const,
      })),
    ]
    state.playerPatches[input.captainId] = {
      ...(state.playerPatches[input.captainId] ?? {}),
      teamIds: [...(hydratePlayers(state).find((p) => p.id === input.captainId)?.teamIds ?? []), team.id],
    }
    pushNotification(state, {
      playerId: input.captainId,
      type: 'team',
      title: 'Team created',
      body: `${team.name} is ready. Invite your teammates to get started.`,
    })
    saveState(state)
    notify(input.captainId, 'team', 'Team created for you', `You are the captain of ${team.name}.`)
    return team
  },

  async getTeamInvitations(teamId) {
    await sleep(LATENCY / 2)
    const invitations = clone(loadState().teamInvitations)
    return teamId ? invitations.filter((item) => item.teamId === teamId) : invitations
  },

  async createTeamInvitation(teamId, inviteeId) {
    await sleep(LATENCY)
    const state = loadState()
    const team = requireTeam(state, teamId)
    if (team.captainId !== currentActorId()) throw new Error('Only the team captain can invite players')
    const invitee = requirePlayer(state, inviteeId)
    const duplicate = state.teamInvitations.some((item) =>
      item.teamId === teamId && item.inviteeId === inviteeId && item.status === 'pending',
    )
    if (duplicate) throw new Error('That player has already been invited')

    const createdAt = new Date().toISOString()
    const invitation: TeamInvitation = {
      id: uid('inv'),
      teamId,
      inviterId: team.captainId,
      inviteeId,
      status: 'pending',
      createdAt,
      expiresAt: new Date(new Date(createdAt).getTime() + INVITATION_LIFETIME_MS).toISOString(),
    }
    state.teamInvitations.unshift(invitation)
    pushNotification(state, {
      playerId: team.captainId,
      type: 'team',
      title: 'Team invitation',
      body: `${invitee.handle} was invited to ${team.name}. They have seven days to respond.`,
    })
    saveState(state)
    const inviter = hydratePlayers(state).find((item) => item.id === team.captainId)
    notify(
      inviteeId,
      'team',
      'Team invitation for you',
      `You were invited to ${team.name} by ${inviter?.handle ?? team.captainId}.`,
    )
    return clone(invitation)
  },

  async respondToInvitation(id, accept) {
    await sleep(LATENCY)
    const state = loadState()
    const invitation = state.teamInvitations.find((item) => item.id === id)
    if (!invitation) throw new Error('Invitation not found')
    if (invitation.inviteeId !== currentActorId()) {
      throw new Error('Only the invitee can respond to this invitation')
    }
    if (invitation.status !== 'pending') throw new Error('This invitation has already been responded to')
    if (new Date(invitation.expiresAt).getTime() <= Date.now()) {
      invitation.status = 'expired'
      saveState(state)
      throw new Error('This invitation has expired')
    }

    const team = requireTeam(state, invitation.teamId)
    const invitee = requirePlayer(state, invitation.inviteeId)
    invitation.status = accept ? 'accepted' : 'declined'
    invitation.respondedAt = new Date().toISOString()
    if (accept) syncTeamMembership(state, team, invitee, true)
    pushNotification(state, {
      playerId: team.captainId,
      type: 'team',
      title: 'Team invitation',
      body: `${invitee.handle} ${accept ? 'accepted' : 'declined'} your invitation to ${team.name}.`,
    })
    saveState(state)
    notify(
      team.captainId,
      'team',
      'Invitation response',
      `${invitee.handle} ${accept ? 'accepted' : 'declined'} your invitation to ${team.name}.`,
    )
    return clone(invitation)
  },

  async revokeInvitation(id) {
    await sleep(LATENCY)
    const state = loadState()
    const invitation = state.teamInvitations.find((item) => item.id === id)
    if (!invitation) throw new Error('Invitation not found')
    const team = requireTeam(state, invitation.teamId)
    if (team.captainId !== currentActorId()) throw new Error('Only the team captain can revoke an invitation')
    if (invitation.status !== 'pending') throw new Error('Only a pending invitation can be revoked')
    invitation.status = 'revoked'
    saveState(state)
    return clone(invitation)
  },

  async addTeamMember(teamId, playerId) {
    await sleep(LATENCY)
    const state = loadState()
    const team = requireTeam(state, teamId)
    if (team.captainId !== currentActorId()) throw new Error('Only the team captain can add members')
    const player = requirePlayer(state, playerId)
    if (team.memberIds.includes(playerId)) throw new Error('That player is already on the team')
    syncTeamMembership(state, team, player, true)
    saveState(state)
    return clone(team)
  },

  async removeTeamMember(teamId, playerId) {
    await sleep(LATENCY)
    const state = loadState()
    const team = requireTeam(state, teamId)
    if (team.captainId !== currentActorId()) throw new Error('Only the team captain can remove members')
    const player = requirePlayer(state, playerId)
    if (playerId === team.captainId) throw new Error('The team captain cannot be removed')
    if (!team.memberIds.includes(playerId)) throw new Error('That player is not on the team')
    syncTeamMembership(state, team, player, false)
    saveState(state)
    return clone(team)
  },

  async transferCaptaincy(teamId, newCaptainId) {
    await sleep(LATENCY)
    const state = loadState()
    const team = requireTeam(state, teamId)
    if (team.captainId !== currentActorId()) {
      throw new Error('Only the current captain can transfer captaincy')
    }
    const player = requirePlayer(state, newCaptainId)
    if (!team.memberIds.includes(newCaptainId)) throw new Error('The new captain must be a member of the team')

    team.captainId = newCaptainId
    state.teamMemberships = state.teamMemberships.map((item) =>
      item.teamId === teamId
        ? { ...item, role: item.playerId === newCaptainId ? 'captain' : 'member' }
        : item,
    )
    pushNotification(state, {
      playerId: currentActorId(),
      type: 'team',
      title: 'Captaincy transferred',
      body: `${player.handle} is now captain of ${team.name}.`,
    })
    saveState(state)
    notify(newCaptainId, 'team', 'Captaincy transferred to you', `You are now captain of ${team.name}.`)
    return clone(team)
  },

  async getTeamStats(teamId): Promise<TeamStats> {
    await sleep(LATENCY / 3)
    const state = loadState()
    const team = requireTeam(state, teamId)
    const completed = state.matches.filter((match) =>
      match.matchType === 'team' && match.status === 'completed' &&
      (match.a?.id === teamId || match.b?.id === teamId),
    )
    const tournamentIds = new Set(completed.map((match) => match.tournamentId))
    for (const tournament of hydrateTournaments(state)) {
      if (tournament.scope === 'team' && tournament.registeredPlayerIds.includes(team.captainId)) {
        tournamentIds.add(tournament.id)
      }
    }
    return {
      teamId,
      matchesPlayed: completed.length,
      wins: completed.filter((match) => match.winnerId === teamId).length,
      losses: completed.filter((match) => match.winnerId && match.winnerId !== teamId).length,
      tournamentsEntered: tournamentIds.size,
    }
  },

  async getLeaderboards(gameId) {
    await sleep(LATENCY / 2)
    return buildPlayerLeaderboard(hydratePlayers(loadState()), gameId)
  },

  async getNotifications() {
    await sleep(LATENCY / 2)
    return clone(loadState().notifications)
  },

  async createNotification(input) {
    const state = loadState()
    pushNotification(state, {
      playerId: input.playerId,
      type: input.type,
      title: input.title,
      body: input.body,
    })
    saveState(state)
    return clone(state.notifications[0])
  },

  async markNotificationRead(id) {
    const state = loadState()
    state.notifications = state.notifications.map((item) => (item.id === id ? { ...item, read: true } : item))
    saveState(state)
  },

  async markAllNotificationsRead() {
    const state = loadState()
    state.notifications = state.notifications.map((item) => ({ ...item, read: true }))
    saveState(state)
  },

  async getActivity() {
    await sleep(LATENCY / 2)
    return clone(activity)
  },

  /* ---------------- Admin command center (local demo) ---------------- */

  async getAdminMetrics() {
    await sleep(LATENCY / 3)
    const state = loadState()
    const tournaments = hydrateTournaments(state)
    const resolved = state.disputes.filter((item) => item.status === 'resolved' || item.status === 'dismissed').length
    const metrics: AdminMetrics = {
      totalPlayers: hydratePlayers(state).length,
      activeTournaments: tournaments.filter((item) =>
        ['registering', 'check-in', 'upcoming', 'live'].includes(item.status),
      ).length,
      pendingResults: state.submissions.filter((item) => item.status === 'pending').length,
      openDisputes: state.disputes.filter((item) => item.status === 'open' || item.status === 'in-review').length,
      registrationsToday: adminToday.registrations,
      checkedInToday: adminToday.checkIns,
      resolutionRate: state.disputes.length ? Math.round((resolved / state.disputes.length) * 100) : 100,
      avgReviewMinutes: adminToday.avgReviewMinutes,
    }
    return metrics
  },

  async getAdminTrend() {
    await sleep(LATENCY / 3)
    return clone(adminTrend)
  },

  async getAdminAudit() {
    await sleep(LATENCY / 3)
    return clone(loadState().audit).sort((a, b) => b.at.localeCompare(a.at))
  },

  async getAuditExport(filter, format) {
    await sleep(LATENCY / 3)
    const rows = filterAudit(loadState().audit, filter)
    return format === 'csv' ? auditToCsv(rows) : auditToJson(rows)
  },

  async getApprovalRequests(status) {
    await sleep(LATENCY / 3)
    return clone(loadState().approvalRequests)
      .filter((item) => !status || item.status === status)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },

  async createApprovalRequest(input) {
    await sleep(LATENCY / 2)
    const state = loadState()
    const duplicate = state.approvalRequests.some((item) =>
      item.action === input.action && item.targetRef === input.targetRef && item.status === 'pending')
    if (duplicate) throw new Error('A pending request already exists for this action and target')
    const request: ApprovalRequest = {
      ...input,
      id: uid('apr'),
      createdAt: new Date().toISOString(),
      status: 'pending',
    }
    state.approvalRequests.unshift(request)
    pushAudit(state, {
      action: 'Approval requested',
      target: input.targetRef,
      detail: `${request.id} · ${input.action} · ${input.detail}`,
      tone: 'violet',
    })
    saveState(state)
    return clone(request)
  },

  async decideApprovalRequest(id, decision, note, ownerId) {
    await sleep(LATENCY / 2)
    const state = loadState()
    const request = state.approvalRequests.find((item) => item.id === id)
    if (!request) throw new Error('Approval request not found')
    if (request.status !== 'pending') throw new Error('Only pending requests can be decided')
    if (decision === 'rejected' && !note.trim()) throw new Error('Add a decision note before rejecting')
    request.status = decision
    request.decidedBy = ownerId
    request.decidedAt = new Date().toISOString()
    request.decisionNote = note.trim()
    pushAudit(state, {
      action: decision === 'approved' ? 'Approval approved' : 'Approval rejected',
      target: request.targetRef,
      detail: `${request.id} · ${request.action} · ${note.trim() || 'no note'} · by ${ownerId}`,
      tone: decision === 'approved' ? 'volt' : 'ember',
    })
    saveState(state)
    return clone(request)
  },

  async deleteTournamentAsOwner(tournamentId, approvalId) {
    await sleep(LATENCY)
    requireTournamentManager('delete tournaments')
    const state = loadState()
    const approval = state.approvalRequests.find((item) => item.id === approvalId)
    if (!approval || approval.status !== 'approved' || approval.action !== 'tournament-deletion') {
      throw new Error('An approved tournament-deletion request is required')
    }
    if (approval.targetRef !== tournamentId) throw new Error('Approval target does not match this tournament')
    const deleted = hydrateTournaments(state).find((item) => item.id === tournamentId)
    if (!deleted) throw new Error('Tournament not found')

    state.deletedTournamentIds = [...new Set([...state.deletedTournamentIds, tournamentId])]
    delete state.registrations[tournamentId]
    delete state.checkIns[tournamentId]
    delete state.tournamentPatches[tournamentId]
    delete state.tournamentStatusPatches[tournamentId]
    delete state.bracketPatches[tournamentId]
    delete state.matchSchedules[tournamentId]
    state.matches = state.matches.filter((item) => item.tournamentId !== tournamentId)
    state.roomAssignments = state.roomAssignments.filter((item) => item.tournamentId !== tournamentId)
    state.checkInReceipts = state.checkInReceipts.filter((item) => item.tournamentId !== tournamentId)
    state.scheduledReminders = state.scheduledReminders.filter((item) => item.tournamentId !== tournamentId)
    state.registrationRecords = state.registrationRecords.filter((item) => item.tournamentId !== tournamentId)
    state.standingSnapshots = state.standingSnapshots.filter((item) => item.tournamentId !== tournamentId)
    state.submissions = state.submissions.filter((item) => item.tournamentId !== tournamentId)
    state.disputes = state.disputes.filter((item) => item.tournamentId !== tournamentId)
    pushOldAudit(state, {
      target: deleted.id,
      detail: `${deleted.title} · approval ${approvalId}`,
      tone: 'ember',
    }, 'Tournament deleted')
    saveState(state)
  },

  async revokeExpiredStaffAssignments(nowIso) {
    await sleep(LATENCY / 3)
    const state = loadState()
    const now = Date.parse(nowIso ?? new Date().toISOString())
    if (!Number.isFinite(now)) throw new Error(`Invalid expiry clock: ${nowIso ?? 'undefined'}`)
    const due = state.staffAssignments.filter((item) =>
      item.expiresAt !== undefined && Date.parse(item.expiresAt) <= now)
    if (!due.length) return []
    const revokedAt = new Date(now).toISOString()
    state.staffAssignments = state.staffAssignments.filter((item) => !due.includes(item))
    state.expiredRoleRevocations = [
      ...state.expiredRoleRevocations,
      ...due.map(({ userId, role, tournamentId }) => ({
        userId,
        role,
        ...(tournamentId ? { tournamentId } : {}),
        revokedAt,
      })),
    ]
    for (const assignment of due) {
      pushOldAudit(state, {
        target: assignment.userId,
        detail: `${assignment.role}${assignment.tournamentId ? ` · ${assignment.tournamentId}` : ' · global'} · expired ${assignment.expiresAt}`,
        tone: 'ember',
      }, 'Staff role expired')
    }
    saveState(state)
    return clone(due)
  },

  async findRefereeConflicts(matchId, refereeId) {
    await sleep(LATENCY / 3)
    const state = loadState()
    const match = requireMatch(state, matchId)
    return checkRefereeConflicts({
      match,
      refereeId,
      matches: state.matches,
      teams: state.teams,
      teamMemberships: state.teamMemberships,
    })
  },

  async getResultSubmissions() {
    await sleep(LATENCY / 2)
    return clone(loadState().submissions)
  },

  async reviewResultSubmission(id, decision, reviewNote) {
    await sleep(LATENCY)
    const state = loadState()
    const submission = state.submissions.find((item) => item.id === id)
    if (!submission) throw new Error('Submission not found')
    if (submission.status !== 'pending') throw new Error('This submission has already been reviewed')
    if (!reviewNote.trim()) throw new Error('Add a review note before deciding')
    submission.status = decision
    submission.reviewedAt = new Date().toISOString()
    submission.reviewNote = reviewNote.trim()
    pushAudit(state, {
      action: decision === 'approved' ? 'Result approved' : 'Result rejected',
      target: submission.tournamentTitle,
      detail: `${submission.submittedBy} ${submission.submittedScore} ${submission.opponent} · ${submission.matchLabel}`,
      tone: decision === 'approved' ? 'volt' : 'ember',
    })
    saveState(state)
    const submitterId = resolvePlayerId(state, submission.submittedBy)
    if (submitterId) {
      notify(
        submitterId,
        'result',
        'Result reviewed',
        `${submission.submittedBy}, your result for ${submission.tournamentTitle} was ${decision}.`,
      )
    }
    return clone(submission)
  },

  async getDisputes() {
    await sleep(LATENCY / 2)
    return clone(loadState().disputes)
  },

  async updateDisputeStatus(id, status, resolutionNote) {
    await sleep(LATENCY)
    const state = loadState()
    const dispute = state.disputes.find((item) => item.id === id)
    if (!dispute) throw new Error('Dispute not found')
    if ((status === 'resolved' || status === 'dismissed') && !resolutionNote?.trim()) {
      throw new Error('Add a resolution note before closing this dispute')
    }
    dispute.status = status
    dispute.updatedAt = new Date().toISOString()
    if (resolutionNote?.trim()) dispute.resolutionNote = resolutionNote.trim()
    pushAudit(state, {
      action:
        status === 'in-review'
          ? 'Review started'
          : status === 'resolved'
            ? 'Dispute resolved'
            : status === 'dismissed'
              ? 'Dispute dismissed'
              : 'Dispute reopened',
      target: dispute.tournamentTitle,
      detail: `${dispute.id} · ${dispute.reason} (${dispute.openedBy} vs ${dispute.against})`,
      tone: status === 'resolved' ? 'volt' : status === 'dismissed' ? 'neutral' : 'ember',
    })
    saveState(state)
    if (status === 'resolved' || status === 'dismissed') {
      const disputerId = resolvePlayerId(state, dispute.openedBy)
      if (disputerId) {
        notify(
          disputerId,
          'dispute',
          status === 'resolved' ? 'Dispute resolved' : 'Dispute dismissed',
          `${dispute.openedBy}, your dispute for ${dispute.tournamentTitle} was ${status}.`,
        )
      }
    }
    return clone(dispute)
  },

  async createTournamentAsAdmin(input) {
    await sleep(LATENCY)
    const state = loadState()
    const game = games.find((item) => item.id === input.gameId)
    const now = new Date().toISOString()
    const tournament: Tournament = {
      id: uid('t'),
      gameId: input.gameId,
      title: input.title.trim(),
      description: input.description.trim(),
      format: input.format,
      scope: input.scope,
      entryType: input.entryType,
      entryFee: input.entryType === 'free' ? 0 : Math.max(0, input.entryFee),
      prizePool: Math.max(0, input.prizePool),
      currency: 'UGX',
      region: input.region.trim() || 'Uganda',
      maxParticipants: Math.max(2, input.maxParticipants),
      currentParticipants: 0,
      registrationDeadline: input.registrationDeadline,
      startDate: input.startDate,
      endDate: input.endDate,
      status: 'registering',
      checkInRequired: input.checkInRequired,
      featured: false,
      rules: game?.rules ?? ['Fair play required', 'Respect your opponent'],
      eligibility: ['Open to players in the registered region', 'One entry per player'],
      gradient: game?.gradient ?? 'var(--aurora)',
      coverPattern: 'grid',
      registeredPlayerIds: [],
      checkedInPlayerIds: [],
      bracket: [],
      standings: [],
      version: 1,
      updatedAt: now,
    }
    state.adminTournaments.unshift(tournament)
    pushAudit(state, {
      action: 'Tournament created',
      target: tournament.title,
      detail: `${game?.shortName ?? input.gameId} · ${input.format} · ${tournament.region}`,
      tone: 'aqua',
    })
    saveState(state)
    await this.scheduleReminders(tournament.id)
    return clone(tournament)
  },

  async updateTournamentAsAdmin(id, input: UpdateTournamentInput) {
    await sleep(LATENCY)
    requireTournamentManager('edit tournaments')
    const state = loadState()
    const before = hydrateTournaments(state).find((item) => item.id === id)
    if (!before) throw new Error('Tournament not found')
    if (input.expectedVersion !== before.version) {
      throw new Error('Tournament changed while you were editing. Reload and try again.')
    }
    const title = input.title?.trim() ?? before.title
    if (title.length < 4) throw new Error('Give the tournament a title of at least 4 characters.')
    const startDate = input.startDate ?? before.startDate
    const endDate = input.endDate ?? before.endDate
    if (Date.parse(endDate) <= Date.parse(startDate)) {
      throw new Error('End date must be after the start date.')
    }
    const capacity = input.maxParticipants ?? before.maxParticipants
    if (!Number.isFinite(capacity) || capacity < 2) throw new Error('Capacity must be at least 2')
    const reason = input.capacityReductionReason?.trim() ?? ''
    const reduced = capacity < before.registeredPlayerIds.length
    if (reduced && !reason) throw new Error('A capacity reduction reason is required.')

    const patch: Partial<Tournament> = { version: before.version + 1, updatedAt: new Date().toISOString() }
    for (const key of [
      'title', 'description', 'gameId', 'format', 'scope', 'entryType', 'entryFee', 'prizePool',
      'maxParticipants', 'region', 'registrationDeadline', 'startDate', 'endDate', 'checkInRequired',
      'rules', 'eligibility', 'featured',
    ] as const) {
      if (input[key] !== undefined) (patch as Record<string, unknown>)[key] = input[key]
    }
    if (input.title !== undefined) patch.title = title
    state.tournamentPatches[id] = { ...(state.tournamentPatches[id] ?? {}), ...patch }
    const capacityNote = capacity < before.maxParticipants
      ? ` · capacity ${before.maxParticipants} → ${capacity} · capacity reduction reason: ${reason || 'not provided'}`
      : ''
    pushAudit(state, {
      action: 'Tournament updated',
      target: title,
      detail: `${before.title} → ${title} · version ${before.version} → ${patch.version}${capacityNote}`,
      tone: 'violet',
    })
    saveState(state)
    for (const playerId of before.registeredPlayerIds) {
      notify(playerId, 'tournament', 'Tournament details updated', `Details for ${title} changed. Review the event page.`)
    }
    return hydrateTournaments(loadState()).find((item) => item.id === id)!
  },

  async updateTournamentStatus(id, status) {
    await sleep(LATENCY)
    const state = loadState()
    const tournament = hydrateTournaments(state).find((item) => item.id === id)
    if (!tournament) throw new Error('Tournament not found')
    state.tournamentStatusPatches[id] = status
    pushAudit(state, {
      action: 'Tournament status changed',
      target: tournament.title,
      detail: `${tournament.status} → ${status}`,
      tone: status === 'live' ? 'ember' : 'violet',
    })
    saveState(state)
    return hydrateTournaments(state).find((item) => item.id === id)!
  },

  async adminCheckIn(tournamentId, playerId) {
    await sleep(LATENCY)
    const state = loadState()
    const tournament = hydrateTournaments(state).find((item) => item.id === tournamentId)
    if (!tournament) throw new Error('Tournament not found')
    const registered = state.registrations[tournamentId] ?? tournament.registeredPlayerIds
    if (!registered.includes(playerId)) throw new Error('Player is not registered for this tournament')
    const checkedIn = state.checkIns[tournamentId] ?? [...tournament.checkedInPlayerIds]
    if (checkedIn.includes(playerId)) throw new Error('Player is already checked in')
    checkedIn.push(playerId)
    state.checkIns[tournamentId] = checkedIn
    issueReceipt(state, tournamentId, playerId)
    const player = hydratePlayers(state).find((item) => item.id === playerId)
    pushAudit(state, {
      action: 'Check-in confirmed',
      target: tournament.title,
      detail: `${player?.handle ?? playerId} checked in by an operator`,
      tone: 'aqua',
    })
    pushNotification(state, {
      playerId,
      type: 'checkin',
      title: 'Check-in confirmed by organiser',
      body: `Your spot at ${tournament.title} is confirmed.`,
    })
    saveState(state)
    notify(
      playerId,
      'checkin',
      'Organiser check-in recorded',
      `${player?.handle ?? playerId}, your spot at ${tournament.title} was confirmed by an organiser.`,
    )
    await this.scheduleReminders(tournamentId)
    return hydrateTournaments(state).find((item) => item.id === tournamentId)!
  },

  /* ---------------- Entry management (local workspace) ---------------- */

  async getRegistrations(tournamentId) {
    await sleep(LATENCY / 2)
    const state = loadState()
    const tournament = hydrateTournaments(state).find((item) => item.id === tournamentId)
    if (!tournament) throw new Error('Tournament not found')
    return clone(registrationRecords(state, tournament))
  },

  async adminAddRegistration(tournamentId, playerId, options) {
    await sleep(LATENCY)
    requireTournamentManager('manage registrations')
    const state = loadState()
    const tournament = hydrateTournaments(state).find((item) => item.id === tournamentId)
    if (!tournament) throw new Error('Tournament not found')
    requirePlayer(state, playerId)
    const records = registrationRecords(state, tournament)
    if (records.some((row) => row.playerId === playerId && ACTIVE_REGISTRATION_STATUSES.includes(row.status))) {
      throw new Error('That player is already registered or waitlisted')
    }
    const registeredCount = records.filter((row) => row.status === 'registered').length
    const atCapacity = registeredCount >= tournament.maxParticipants
    const override = Boolean(options?.overrideCapacity && atCapacity)
    if (override) {
      state.tournamentPatches[tournamentId] = {
        ...(state.tournamentPatches[tournamentId] ?? {}),
        maxParticipants: registeredCount + 1,
      }
    }
    const now = new Date().toISOString()
    records.push({
      id: uid('rr'),
      tournamentId,
      playerId,
      status: atCapacity && !override ? 'waitlisted' : 'registered',
      createdAt: now,
      updatedAt: now,
    })
    saveRegistrationRecords(state, tournamentId, records)
    const label = playerLabel(state, playerId)
    const status = records[records.length - 1].status
    pushAudit(state, {
      action: 'Registration added',
      target: tournament.title,
      detail: `${label} ${status}${override ? ' · capacity override' : ''}`,
      tone: status === 'waitlisted' ? 'violet' : 'aqua',
    })
    saveState(state)
    notify(playerId, 'registration', 'Registration updated by organiser', `${label}, you are ${status} for ${tournament.title}.`)
    return hydrateTournaments(loadState()).find((item) => item.id === tournamentId)!
  },

  async adminRemoveRegistration(tournamentId, playerId, reason) {
    await sleep(LATENCY)
    requireTournamentManager('manage registrations')
    if (!reason?.trim()) throw new Error('A removal reason is required.')
    const state = loadState()
    const tournament = hydrateTournaments(state).find((item) => item.id === tournamentId)
    if (!tournament) throw new Error('Tournament not found')
    const records = registrationRecords(state, tournament)
    const record = records.find((row) => row.playerId === playerId && ACTIVE_REGISTRATION_STATUSES.includes(row.status))
    if (!record) throw new Error('That player is not actively registered for this tournament')
    const label = playerLabel(state, playerId)
    const now = new Date().toISOString()
    record.status = 'removed'
    record.reason = reason.trim()
    record.updatedAt = now

    // Fill the vacated seat from the oldest waitlisted entry, first come first served.
    let promoted: RegistrationRecord | undefined
    const registeredCount = records.filter((row) => row.status === 'registered').length
    if (registeredCount < tournament.maxParticipants) {
      promoted = records
        .filter((row) => row.status === 'waitlisted')
        .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))[0]
      if (promoted) {
        promoted.status = 'registered'
        promoted.promotedAt = now
        promoted.updatedAt = now
      }
    }
    saveRegistrationRecords(state, tournamentId, records)
    pushAudit(state, {
      action: 'Registration removed',
      target: tournament.title,
      detail: `${label} removed · ${reason.trim()}${promoted ? ` · promoted ${playerLabel(state, promoted.playerId)}` : ''}`,
      tone: 'ember',
    })
    saveState(state)
    notify(playerId, 'registration', 'Registration removed', `${label}, your spot at ${tournament.title} was removed. Reason: ${reason.trim()}`)
    if (promoted) {
      notify(
        promoted.playerId,
        'registration',
        'Waitlist promotion',
        `${playerLabel(state, promoted.playerId)} (${promoted.playerId}), you were promoted from the waitlist for ${tournament.title}.`,
      )
    }
    return hydrateTournaments(loadState()).find((item) => item.id === tournamentId)!
  },

  async promoteRegistration(tournamentId, playerId) {
    await sleep(LATENCY)
    requireTournamentManager('promote waitlisted players')
    const state = loadState()
    const tournament = hydrateTournaments(state).find((item) => item.id === tournamentId)
    if (!tournament) throw new Error('Tournament not found')
    const records = registrationRecords(state, tournament)
    const record = records.find((row) => row.playerId === playerId && row.status === 'waitlisted')
    if (!record) throw new Error('That player is not waitlisted for this tournament')
    const label = playerLabel(state, playerId)
    const now = new Date().toISOString()
    record.status = 'registered'
    record.promotedAt = now
    record.updatedAt = now
    delete record.reason
    saveRegistrationRecords(state, tournamentId, records)
    pushAudit(state, {
      action: 'Waitlist promotion',
      target: tournament.title,
      detail: `${label} (${playerId}) promoted from the waitlist`,
      tone: 'aqua',
    })
    saveState(state)
    notify(
      playerId,
      'registration',
      'Waitlist promotion',
      `${label} (${playerId}), you were promoted from the waitlist for ${tournament.title}.`,
    )
    return hydrateTournaments(loadState()).find((item) => item.id === tournamentId)!
  },

  async bulkCheckIn(tournamentId, playerIds) {
    await sleep(LATENCY)
    requireTournamentManager('check in players')
    const state = loadState()
    const tournament = hydrateTournaments(state).find((item) => item.id === tournamentId)
    if (!tournament) throw new Error('Tournament not found')
    const records = registrationRecords(state, tournament)
    const checkedIn = state.checkIns[tournamentId] ?? [...tournament.checkedInPlayerIds]
    const unique = [...new Set(playerIds)]
    let changed = false
    for (const playerId of unique) {
      if (!records.some((row) => row.playerId === playerId && row.status === 'registered')) {
        throw new Error(`${playerLabel(state, playerId)} is not registered for this tournament`)
      }
      if (!checkedIn.includes(playerId)) {
        checkedIn.push(playerId)
        changed = true
      }
      issueReceipt(state, tournamentId, playerId)
    }
    state.checkIns[tournamentId] = checkedIn
    if (changed) {
      pushAudit(state, {
        action: 'Bulk check-in',
        target: tournament.title,
        detail: `${unique.length} ${unique.length === 1 ? 'player' : 'players'} checked in`,
        tone: 'aqua',
      })
    }
    saveState(state)
    return hydrateTournaments(loadState()).find((item) => item.id === tournamentId)!
  },

  async exportRegistrationsCsv(tournamentId) {
    await sleep(LATENCY / 2)
    const state = loadState()
    const tournament = hydrateTournaments(state).find((item) => item.id === tournamentId)
    if (!tournament) throw new Error('Tournament not found')
    const checkedIn = state.checkIns[tournamentId] ?? []
    const rows = registrationRecords(state, tournament).map((row) => ({
      playerId: row.playerId,
      handle: playerLabel(state, row.playerId),
      status: row.status,
      registeredAt: row.createdAt,
      checkedIn: checkedIn.includes(row.playerId) ? 'yes' : 'no',
      reason: row.reason ?? '',
    }))
    return toCsv(rows, REGISTRATION_CSV_HEADERS)
  },

  async findSchedulingConflicts(input) {
    await sleep(LATENCY / 2)
    return findTournamentConflicts(hydrateTournaments(loadState()), input)
  },

  async findMatchConflicts(input) {
    await sleep(LATENCY / 2)
    return findParticipantConflicts(loadState().matches, input)
  },

  async scheduleMatch(matchId, scheduledAt) {
    await sleep(LATENCY)
    requireTournamentManager('schedule matches')
    if (!Number.isFinite(Date.parse(scheduledAt))) throw new Error('Enter a valid schedule date')
    const state = loadState()
    const match = requireMatch(state, matchId)
    match.scheduledAt = scheduledAt
    state.matchSchedules[matchId] = scheduledAt
    match.updatedAt = new Date().toISOString()
    syncBrackets(state)
    pushAudit(state, {
      action: 'Match scheduled',
      target: match.tournamentTitle,
      detail: `${match.a?.label ?? 'TBD'} vs ${match.b?.label ?? 'TBD'} · ${scheduledAt}`,
      tone: 'violet',
    })
    saveState(state)
    return clone(match)
  },

  async publishStandings(tournamentId, publishedBy) {
    await sleep(LATENCY)
    requireTournamentManager('publish standings')
    const state = loadState()
    const tournament = hydrateTournaments(state).find((item) => item.id === tournamentId)
    if (!tournament) throw new Error('Tournament not found')
    if (state.standingSnapshots.some((row) => row.tournamentId === tournamentId)) {
      throw new Error('Standings already published for this tournament')
    }
    let rows = clone(tournament.standings) as Standing[]
    if (!rows.length) {
      // No stored table: derive a simple table from completed matches so a
      // finished event can still publish a meaningful snapshot.
      const tally = new Map<string, { label: string; wins: number; losses: number }>()
      for (const match of state.matches.filter((item) =>
        item.tournamentId === tournamentId && item.status === 'completed')) {
        for (const side of [match.a, match.b]) {
          if (!side) continue
          const entry = tally.get(side.id) ?? { label: side.label, wins: 0, losses: 0 }
          entry[match.winnerId === side.id ? 'wins' : 'losses'] += 1
          tally.set(side.id, entry)
        }
      }
      rows = [...tally.entries()]
        .map(([participantId, entry]) => ({ participantId, ...entry, points: entry.wins * 3 }))
        .sort((a, b) => b.wins - a.wins || b.points - a.points)
        .map((entry, index) => ({ ...entry, rank: index + 1 })) as Standing[]
    }
    const snapshot: StandingSnapshot = {
      id: uid('snap'),
      tournamentId,
      title: tournament.title,
      publishedAt: new Date().toISOString(),
      publishedBy,
      standings: rows,
      immutable: true,
    }
    state.standingSnapshots.unshift(snapshot)
    pushAudit(state, {
      action: 'Standings published',
      target: tournament.title,
      detail: `snapshot ${snapshot.id} · ${snapshot.standings.length} rows · by ${publishedBy}`,
      tone: 'volt',
    })
    saveState(state)
    return clone(snapshot)
  },

  async getStandingSnapshot(id) {
    await sleep(LATENCY / 2)
    const snapshot = loadState().standingSnapshots.find((row) => row.id === id)
    return snapshot ? clone(snapshot) : undefined
  },

  async getStandingSnapshots(tournamentId) {
    await sleep(LATENCY / 2)
    return clone(loadState().standingSnapshots)
      .filter((row) => !tournamentId || row.tournamentId === tournamentId)
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  },

  async exportStandingsCsv(snapshotId) {
    await sleep(LATENCY / 2)
    const snapshot = loadState().standingSnapshots.find((row) => row.id === snapshotId)
    if (!snapshot) throw new Error('Snapshot not found')
    const rows = snapshot.standings.map((row) => ({
      rank: row.rank,
      participantId: row.participantId,
      label: row.label,
      points: row.points,
      wins: row.wins,
      losses: row.losses,
      prize: row.prize ?? '',
    }))
    return toCsv(rows, STANDINGS_CSV_HEADERS)
  },

  /* ---------------- Matchups and contextual roles ---------------- */

  async getMatches(tournamentId) {
    await sleep(LATENCY / 2)
    const matches = clone(loadState().matches)
    return tournamentId ? matches.filter((match) => match.tournamentId === tournamentId) : matches
  },

  async getMatch(id) {
    await sleep(LATENCY / 3)
    const match = loadState().matches.find((item) => item.id === id)
    return match ? clone(match) : undefined
  },

  async generateMatches(tournamentId) {
    await sleep(LATENCY)
    const state = loadState()
    const tournament = hydrateTournaments(state).find((item) => item.id === tournamentId)
    if (!tournament) throw new Error('Tournament not found')
    if (tournament.format !== 'single-elimination') {
      throw new Error('Only single-elimination brackets can be generated')
    }

    const players = hydratePlayers(state)
    const registered = state.registrations[tournamentId] ?? tournament.registeredPlayerIds
    const participants: MatchParticipant[] = registered.map((playerId, index) => {
      const player = players.find((item) => item.id === playerId)
      const team = state.teams.find((item) => item.captainId === playerId)
      const label = tournament.scope === 'team' ? (team?.name ?? player?.handle ?? playerId) : (player?.handle ?? playerId)
      return { id: playerId, label, seed: index + 1, isTeam: tournament.scope === 'team' }
    })
    const matches = advanceWinners(generateSingleElimination({
      tournamentId,
      tournamentTitle: tournament.title,
      gameId: tournament.gameId,
      participants,
      scheduledAt: tournament.startDate,
      matchType: tournament.scope === 'team' ? 'team' : 'solo',
    }))

    state.matches = [...state.matches.filter((match) => match.tournamentId !== tournamentId), ...matches]
    syncBrackets(state)
    pushAudit(state, {
      action: 'Bracket generated',
      target: tournament.title,
      detail: `${participants.length} participants · ${matches.length} matches · single elimination`,
      tone: 'aqua',
    })
    saveState(state)
    return clone(matches)
  },

  async checkInMatch(matchId, participantId) {
    await sleep(LATENCY / 2)
    const state = loadState()
    const match = requireMatch(state, matchId)
    if (!canTransition(match, { type: 'check-in', participantId })) {
      throw new Error('Check-in is not available for this participant or match status')
    }
    if (match.a?.id === participantId) match.checkedInA = true
    else match.checkedInB = true
    match.status = 'check-in'
    match.updatedAt = new Date().toISOString()
    pushAudit(state, {
      action: 'Match check-in',
      target: match.tournamentTitle,
      detail: `${match.a?.label ?? 'TBD'} vs ${match.b?.label ?? 'TBD'} · ${participantId}`,
      tone: 'aqua',
    })
    saveState(state)
    return clone(match)
  },

  async startMatch(matchId) {
    await sleep(LATENCY / 2)
    const state = loadState()
    const match = requireMatch(state, matchId)
    if (!canTransition(match, { type: 'start' })) {
      throw new Error('Both participants must complete check-in before a match can start')
    }
    match.status = 'in-progress'
    match.updatedAt = new Date().toISOString()
    pushAudit(state, {
      action: 'Match started',
      target: match.tournamentTitle,
      detail: `${match.a?.label ?? 'TBD'} vs ${match.b?.label ?? 'TBD'}`,
      tone: 'ember',
    })
    saveState(state)
    return clone(match)
  },

  async submitMatchResult(matchId, input: SubmitMatchResultInput) {
    await sleep(LATENCY)
    const state = loadState()
    const match = requireMatch(state, matchId)
    if (!canTransition(match, { type: 'submit-result' })) {
      throw new Error('Results can only be submitted while a match is in progress')
    }
    if (!input.evidence.trim()) throw new Error('Result evidence is required')
    if (!input.submittedBy?.trim()) throw new Error('A signed-in submitter is required')
    if (!Number.isInteger(input.scoreA) || !Number.isInteger(input.scoreB) || input.scoreA < 0 || input.scoreB < 0) {
      throw new Error('Scores must be non-negative whole numbers')
    }
    if (input.scoreA === input.scoreB) throw new Error('A tied result cannot be submitted; resolve the draw first')
    match.scoreA = input.scoreA
    match.scoreB = input.scoreB
    match.resultEvidence = input.evidence.trim()
    match.submittedBy = input.submittedBy
    match.status = 'result-submitted'
    match.updatedAt = new Date().toISOString()
    pushAudit(state, {
      action: 'Result submitted',
      target: match.tournamentTitle,
      detail: `${match.a?.label ?? 'TBD'} ${input.scoreA}–${input.scoreB} ${match.b?.label ?? 'TBD'} · awaiting referee`,
      tone: 'violet',
    })
    saveState(state)
    return clone(match)
  },

  async reviewMatchResult(matchId, decision, note, reviewerId) {
    await sleep(LATENCY)
    const state = loadState()
    const match = requireMatch(state, matchId)
    if (!canTransition(match, { type: 'review' })) {
      throw new Error('Only submitted results can be reviewed')
    }
    if (!note.trim()) throw new Error('Add a review note before deciding')
    if (decision === 'approved' && match.scoreA === match.scoreB) {
      throw new Error('A tied result cannot be approved; escalate it instead')
    }

    const submittedBy = match.submittedBy
    const assignedReferee = match.refereeId ?? reviewerId
    match.refereeId = reviewerId
    match.resultNote = note.trim()
    match.updatedAt = new Date().toISOString()
    if (decision === 'rejected') {
      match.status = 'disputed'
      delete match.winnerId
    } else {
      match.status = 'completed'
      match.winnerId = (match.scoreA ?? 0) > (match.scoreB ?? 0) ? match.a?.id : match.b?.id
      match.verifiedAt = new Date().toISOString()
      state.matches = advanceWinners(state.matches)
      syncBrackets(state)
    }
    pushAudit(state, {
      action: decision === 'approved' ? 'Match result verified' : 'Match result rejected',
      target: match.tournamentTitle,
      detail: `${match.a?.label ?? 'TBD'} vs ${match.b?.label ?? 'TBD'} · ${note.trim()}`,
      tone: decision === 'approved' ? 'volt' : 'ember',
    })
    saveState(state)
    const players = hydratePlayers(state)
    const submitterId = resolvePlayerId(state, submittedBy)
    const refereeId = resolvePlayerId(state, assignedReferee)
    const submitterLabel = players.find((item) => item.id === submitterId)?.handle ?? submittedBy ?? 'The submitter'
    const refereeLabel = players.find((item) => item.id === refereeId)?.handle ?? assignedReferee ?? 'The referee'
    if (submitterId) {
      notify(
        submitterId,
        'result',
        'Result reviewed',
        `${submitterLabel}, your result for ${match.tournamentTitle} was ${decision}.`,
      )
    }
    if (refereeId && refereeId !== submitterId) {
      notify(
        refereeId,
        'result',
        'Result review recorded',
        `${refereeLabel}, a result for ${match.tournamentTitle} was ${decision}.`,
      )
    }
    return clone(match)
  },

  async assignReferee(matchId, refereeId) {
    await sleep(LATENCY / 2)
    const state = loadState()
    const match = requireMatch(state, matchId)
    if (!refereeId.trim()) throw new Error('Select a referee before assigning')
    const conflicts = checkRefereeConflicts({
      match,
      refereeId,
      matches: state.matches,
      teams: state.teams,
      teamMemberships: state.teamMemberships,
    })
    const reason = conflicts[0]?.reason
    if (reason === 'same-participant') throw new Error('Referee is a participant in this match')
    if (reason === 'same-team') throw new Error('Referee is a member of a competing team')
    if (reason === 'same-tournament-participant') throw new Error('Referee is a participant in this tournament')
    match.refereeId = refereeId
    match.updatedAt = new Date().toISOString()
    pushAudit(state, {
      action: 'Referee assigned',
      target: match.tournamentTitle,
      detail: `Match ${match.id} assigned to ${refereeId}`,
      tone: 'violet',
    })
    saveState(state)
    return clone(match)
  },

  async setMatchStatus(matchId, status: MatchStatus) {
    await sleep(LATENCY / 2)
    const state = loadState()
    const match = requireMatch(state, matchId)
    match.status = status
    match.updatedAt = new Date().toISOString()
    if (status === 'forfeited' || status === 'cancelled' || status === 'disputed') delete match.winnerId
    syncBrackets(state)
    pushAudit(state, {
      action: 'Match status changed',
      target: match.tournamentTitle,
      detail: `${match.a?.label ?? 'TBD'} vs ${match.b?.label ?? 'TBD'} → ${status}`,
      tone: status === 'cancelled' || status === 'forfeited' ? 'ember' : 'neutral',
    })
    saveState(state)
    return clone(match)
  },

  async getStaffAssignments() {
    await sleep(LATENCY / 2)
    await this.revokeExpiredStaffAssignments()
    return clone(loadState().staffAssignments)
  },

  async setStaffAssignment(input) {
    await sleep(LATENCY)
    const state = loadState()
    const assignment: StaffAssignment = {
      ...input,
      tournamentId: input.tournamentId?.trim() || undefined,
      createdAt: new Date().toISOString(),
    }
    state.staffAssignments = [
      ...state.staffAssignments.filter((item) =>
        item.userId !== assignment.userId ||
        item.role !== assignment.role ||
        item.tournamentId !== assignment.tournamentId,
      ),
      assignment,
    ]
    pushAudit(state, {
      action: 'Staff role assigned',
      target: assignment.userId,
      detail: `${assignment.role}${assignment.tournamentId ? ` · ${assignment.tournamentId}` : ' · global'}`,
      tone: 'violet',
    })
    saveState(state)
    return clone(assignment)
  },

  async removeStaffAssignment(userId, role, tournamentId) {
    await sleep(LATENCY)
    const state = loadState()
    const scope = tournamentId?.trim() || undefined
    state.staffAssignments = state.staffAssignments.filter((item) =>
      item.userId !== userId || item.role !== role || item.tournamentId !== scope,
    )
    pushAudit(state, {
      action: 'Staff role removed',
      target: userId,
      detail: `${role}${scope ? ` · ${scope}` : ' · global'}`,
      tone: 'ember',
    })
    saveState(state)
  },

  async getTeamMemberships() {
    await sleep(LATENCY / 2)
    return clone(loadState().teamMemberships)
  },

  /* ---------------- Rooms, receipts and reminders ---------------- */

  async getRoomAssignments(scope) {
    await sleep(LATENCY / 3)
    return clone(loadState().roomAssignments).filter((room) =>
      (!scope?.tournamentId || room.tournamentId === scope.tournamentId) &&
      (!scope?.matchId || room.matchId === scope.matchId),
    )
  },

  async setRoomAssignment(input) {
    await sleep(LATENCY)
    requireOrganiser()
    const state = loadState()
    const tournament = requireRoomTournament(state, input.tournamentId)
    if (input.scope === 'match') {
      if (!input.matchId) throw new Error('Select a match for a match-scoped room')
      const match = state.matches.find((item) => item.id === input.matchId)
      if (!match || match.tournamentId !== input.tournamentId) throw new Error('Match not found for this tournament')
    }
    validateRoomWindow(input.opensAt, input.closesAt)
    const duplicate = state.roomAssignments.some((room) =>
      room.scope === input.scope &&
      room.tournamentId === input.tournamentId &&
      (room.matchId ?? '') === (input.matchId ?? '') &&
      room.roomId === input.roomId,
    )
    if (duplicate) throw new Error('That room is already assigned for this scope')

    const room = makeRoom(input)
    state.roomAssignments = [...state.roomAssignments, room]
    pushAudit(state, {
      action: 'Room assigned',
      target: tournament.title,
      detail: `${room.roomId}${room.matchId ? ` · ${room.matchId}` : ' · tournament'}`,
      tone: 'aqua',
    })
    saveState(state)
    return clone(room)
  },

  async bulkAssignRooms(input) {
    await sleep(LATENCY)
    requireOrganiser()
    const state = loadState()
    const tournament = requireRoomTournament(state, input.tournamentId)
    const matchIds = [...new Set(input.matchIds)]
    if (!matchIds.length) throw new Error('Select at least one match')
    for (const matchId of matchIds) {
      const match = state.matches.find((item) => item.id === matchId)
      if (!match || match.tournamentId !== input.tournamentId) throw new Error('Match not found for this tournament')
    }
    validateRoomWindow(input.opensAt, input.closesAt)

    const desired = matchIds.map((matchId, index) => {
      const roomId = `${input.roomPrefix.trim()}-${index + 1}`
      return {
        scope: 'match' as const,
        tournamentId: input.tournamentId,
        matchId,
        roomId,
        joinLink: input.joinLinkBase ? `${input.joinLinkBase}${roomId}` : undefined,
        opensAt: input.opensAt,
        closesAt: input.closesAt,
      }
    })

    const unchanged = desired.every((item) => state.roomAssignments.some((room) =>
      room.scope === item.scope &&
      room.tournamentId === item.tournamentId &&
      room.matchId === item.matchId &&
      room.roomId === item.roomId &&
      (room.joinLink ?? '') === (item.joinLink ?? '') &&
      room.opensAt === item.opensAt &&
      room.closesAt === item.closesAt,
    ))
    if (unchanged) {
      return clone(desired.map((item) => state.roomAssignments.find((room) =>
        room.scope === item.scope &&
        room.tournamentId === item.tournamentId &&
        room.matchId === item.matchId &&
        room.roomId === item.roomId,
      )!))
    }

    const updated: RoomAssignment[] = []
    for (const item of desired) {
      const existing = state.roomAssignments.find((room) =>
        room.scope === 'match' && room.tournamentId === item.tournamentId && room.matchId === item.matchId,
      )
      if (existing) {
        Object.assign(existing, item)
        updated.push(existing)
      } else {
        const created = makeRoom(item)
        state.roomAssignments.push(created)
        updated.push(created)
      }
    }
    state.roomAssignments = state.roomAssignments.filter((room) =>
      room.scope !== 'match' ||
      room.tournamentId !== input.tournamentId ||
      !input.matchIds.includes(room.matchId ?? '') ||
      updated.includes(room),
    )
    pushAudit(state, {
      action: 'Rooms assigned',
      target: tournament.title,
      detail: `${updated.length} match ${updated.length === 1 ? 'room' : 'rooms'} · ${input.roomPrefix.trim()}`,
      tone: 'aqua',
    })
    saveState(state)
    return clone(updated)
  },

  async getJoinDetails(input) {
    await sleep(LATENCY / 2)
    const state = loadState()
    // The signed-in local session is the only trusted viewer. `input.isAdmin`
    // and even `input.playerId` cannot elevate access.
    const viewer = currentActorId()
    const rooms = state.roomAssignments
    const room = input.matchId
      ? rooms.find((item) => item.scope === 'match' && item.tournamentId === input.tournamentId && item.matchId === input.matchId)
        ?? rooms.find((item) => item.scope === 'tournament' && item.tournamentId === input.tournamentId)
      : rooms.find((item) => item.scope === 'tournament' && item.tournamentId === input.tournamentId)
    if (!room) {
      return {
        roomId: '',
        joinLink: '',
        opensAt: '',
        closesAt: '',
        available: false,
        unavailableReason: 'not-assigned',
      }
    }
    const window = {
      opensAt: room.opensAt,
      closesAt: room.closesAt,
    }
    const hide = (reason: NonNullable<JoinDetails['unavailableReason']>): JoinDetails => ({
      roomId: '',
      joinLink: '',
      ...window,
      available: false,
      unavailableReason: reason,
    })
    if (!canViewRoom(state, input.tournamentId, viewer)) return hide('not-eligible')
    const now = Date.now()
    if (now < Date.parse(room.opensAt) || now > Date.parse(room.closesAt)) return hide('outside-window')
    return {
      roomId: room.roomId,
      joinLink: room.joinLink ?? '',
      ...window,
      available: true,
    }
  },

  async getCheckInReceipt(tournamentId, playerId) {
    await sleep(LATENCY / 3)
    const receipt = loadState().checkInReceipts.find((row) =>
      row.tournamentId === tournamentId && row.playerId === playerId,
    )
    return receipt ? clone(receipt) : undefined
  },

  async getReminderPreferences(playerId) {
    await sleep(LATENCY / 3)
    const persisted = loadState().reminderPreferences.filter((row) => row.playerId === playerId)
    const byType = new Map(persisted.map((row) => [row.type, row.enabled]))
    return REMINDER_TYPES.map((type) => ({ playerId, type, enabled: byType.get(type) ?? true }))
  },

  async setReminderPreference(playerId, type, enabled) {
    await sleep(LATENCY / 3)
    const state = loadState()
    const preference: ReminderPreference = { playerId, type, enabled }
    state.reminderPreferences = [
      ...state.reminderPreferences.filter((row) => !(row.playerId === playerId && row.type === type)),
      preference,
    ]
    saveState(state)
    return clone(preference)
  },

  async scheduleReminders(tournamentId) {
    await sleep(LATENCY / 3)
    const state = loadState()
    const tournament = hydrateTournaments(state).find((item) => item.id === tournamentId)
    if (!tournament) throw new Error('Tournament not found')
    const preferences = new Map(state.reminderPreferences.map((row) => [`${row.playerId}|${row.type}`, row.enabled]))
    const players = state.registrations[tournamentId] ?? tournament.registeredPlayerIds
    const matches = state.matches.filter((match) => match.tournamentId === tournamentId)
    const createdAt = new Date().toISOString()
    const due: ScheduledReminder[] = state.scheduledReminders.filter((row) => row.tournamentId === tournamentId)
      .map((row) => ({ ...row }))
    const add = (type: ReminderType, playerId: string, dueAt: string | undefined, matchId?: string) => {
      if (!dueAt || !Number.isFinite(Date.parse(dueAt))) return
      const candidate: ScheduledReminder = {
        id: uid('rem'),
        type,
        tournamentId,
        ...(matchId ? { matchId } : {}),
        playerId,
        dueAt: new Date(dueAt).toISOString(),
        status: 'pending',
        createdAt,
      }
      if (due.some((row) => reminderKey(row) === reminderKey(candidate))) return
      due.push(candidate)
    }
    const enabled = (playerId: string, type: ReminderType) => preferences.get(`${playerId}|${type}`) ?? true
    for (const playerId of players) {
      if (enabled(playerId, 'registration-deadline')) add('registration-deadline', playerId, tournament.registrationDeadline)
      if (enabled(playerId, 'checkin-opens')) add('checkin-opens', playerId, tournament.registrationDeadline)
      if (enabled(playerId, 'checkin-closes')) add('checkin-closes', playerId, tournament.startDate)
      if (enabled(playerId, 'match-start')) {
        for (const match of matches) add('match-start', playerId, (match as any).scheduledAt, match.id)
      }
    }
    state.scheduledReminders = due
    saveState(state)
    return clone(due)
  },

  async getDueReminders(nowIso) {
    await sleep(LATENCY / 3)
    const now = Date.parse(nowIso ?? new Date().toISOString())
    return clone(loadState().scheduledReminders)
      .filter((row) => row.status === 'pending' && Date.parse(row.dueAt) <= now)
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
  },

  async markReminderSent(id) {
    await sleep(LATENCY / 3)
    const state = loadState()
    const reminder = state.scheduledReminders.find((row) => row.id === id)
    if (!reminder) throw new Error('Reminder not found')
    if (reminder.status !== 'sent') {
      reminder.status = 'sent'
      pushAudit(state, {
        action: 'Reminder sent',
        target: reminder.tournamentId,
        detail: `${reminder.type} · ${reminder.id}`,
        tone: 'aqua',
      })
      saveState(state)
    }
    return clone(reminder)
  },

  async isHandleAvailable(handle, excludePlayerId = currentActorId()) {
    const wanted = normaliseHandle(handle ?? '')
    if (!isValidHandle(wanted)) return false
    const state = loadState()
    const deletedHandles = state.deletedPlayerIds.map((id) => `deleted-${shortId(id)}`)
    if (deletedHandles.includes(wanted)) return false
    return !hydratePlayers(state).some((player) =>
      player.id !== excludePlayerId && normaliseHandle(player.handle) === wanted,
    )
  },

  async getVerificationRequests(status) {
    const requests = clone(loadState().verificationRequests)
    return status ? requests.filter((item) => item.status === status) : requests
  },

  async submitVerificationRequest(playerId, proofNote) {
    const note = proofNote.trim()
    if (!note) throw new Error('Add a proof reference before submitting')
    const state = loadState()
    if (!hydratePlayers(state).some((item) => item.id === playerId)) throw new Error('Player not found')
    if (state.verificationRequests.some((item) => item.playerId === playerId && item.status === 'pending')) {
      throw new Error('A verification request is already pending')
    }
    const request: VerificationRequest = {
      id: uid('vr'),
      playerId,
      proofNote: note,
      status: 'pending',
      submittedAt: new Date().toISOString(),
    }
    state.verificationRequests.unshift(request)
    pushAudit(state, {
      action: 'Verification requested',
      target: playerId,
      detail: `${request.id} · ${note}`,
      tone: 'violet',
    })
    saveState(state)
    await mockRepository.createNotification({
      playerId,
      type: 'verification',
      title: 'Verification request received',
      body: `Request ${request.id} is pending review.`,
    })
    return clone(request)
  },

  async reviewVerificationRequest(id, decision, reviewNote, reviewerId) {
    const role = currentActorRole()
    if (role !== 'admin' && role !== 'owner') {
      throw new Error('Only an organiser can review verification requests')
    }
    const note = reviewNote.trim()
    if (!note) throw new Error('Add a review note before deciding')
    const state = loadState()
    const request = state.verificationRequests.find((item) => item.id === id)
    if (!request) throw new Error('Verification request not found')
    if (request.status !== 'pending') throw new Error('Only pending requests can be reviewed')

    request.status = decision
    request.reviewedAt = new Date().toISOString()
    request.reviewNote = note
    request.reviewerId = reviewerId
    if (decision === 'approved') {
      state.playerPatches[request.playerId] = {
        ...(state.playerPatches[request.playerId] ?? {}),
        verified: true,
      }
    }
    pushAudit(state, {
      action: decision === 'approved' ? 'Verification approved' : 'Verification rejected',
      target: request.playerId,
      detail: `${request.id} · ${note}`,
      tone: decision === 'approved' ? 'volt' : 'ember',
    })
    saveState(state)
    await mockRepository.createNotification({
      playerId: request.playerId,
      type: 'verification',
      title: decision === 'approved' ? 'Verification approved' : 'Verification rejected',
      body: `Request ${request.id} was ${decision}. ${note}`,
    })
    return clone(request)
  },

  async exportOwnData(playerId, format) {
    const data = ownExportData(loadState(), playerId)
    return format === 'csv' ? ownDataCsv(data) : JSON.stringify(data, null, 2)
  },

  async requestAccountDeletion(playerId, confirmation) {
    if (confirmation !== 'DELETE') throw new Error('Type DELETE to confirm')
    const state = loadState()
    const player = hydratePlayers(state).find((item) => item.id === playerId)
    if (!player || player.deletedAt) return

    state.playerPatches[playerId] = {
      ...(state.playerPatches[playerId] ?? {}),
      handle: `deleted-${shortId(playerId)}`,
      bio: '',
      socialLinks: [],
      gameIds: [],
      teamIds: [],
      avatarUrl: undefined,
      deletedAt: new Date().toISOString(),
    }
    state.teams = state.teams.map((team) => ({
      ...team,
      memberIds: team.memberIds.filter((id) => id !== playerId),
      captainId: team.captainId === playerId ? '' : team.captainId,
    }))
    state.teamMemberships = state.teamMemberships.filter((row) => row.playerId !== playerId)
    state.registrationRecords = state.registrationRecords.filter((row) => row.playerId !== playerId)
    for (const tournament of hydrateTournaments(state)) {
      state.registrations[tournament.id] = (state.registrations[tournament.id] ?? tournament.registeredPlayerIds)
        .filter((id) => id !== playerId)
      state.checkIns[tournament.id] = (state.checkIns[tournament.id] ?? tournament.checkedInPlayerIds)
        .filter((id) => id !== playerId)
    }
    state.notifications = state.notifications.map((item) => ({ ...item, read: true, body: '' }))
    pushAudit(state, {
      action: 'Account deleted',
      target: playerId,
      detail: 'Player row anonymised; memberships and registrations removed',
      tone: 'ember',
    })
    state.deletedPlayerIds = [...new Set([...state.deletedPlayerIds, playerId])]
    saveState(state)
  },

  async getOnboardingProgress(playerId) {
    return deriveOnboardingProgress(loadState(), playerId)
  },

  async setOnboardingStep(playerId, step, done) {
    if (!ONBOARDING_STEPS.includes(step)) throw new Error('Unknown onboarding step')
    const state = loadState()
    const progress = { ...deriveOnboardingProgress(state, playerId), [step]: done, updatedAt: new Date().toISOString() }
    state.onboardingProgress = [
      ...state.onboardingProgress.filter((item) => item.playerId !== playerId),
      progress,
    ]
    saveState(state)
    return clone(progress)
  },
}

export const demoPlayerId = currentPlayerId
export { loadState, saveState, STORAGE_KEY }
