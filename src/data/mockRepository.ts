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
import { buildPlayerLeaderboard } from '@/lib/ranking'
import { sleep, uid } from '@/lib/utils'
import type {
  AdminMetrics,
  AppNotification,
  AuditEntry,
  Dispute,
  Player,
  ResultSubmission,
  Team,
  Tournament,
  TournamentStatus,
} from '@/types'

const STORAGE_KEY = 'tretmax:demo-state:v1'

interface PersistedState {
  registrations: Record<string, string[]>
  checkIns: Record<string, string[]>
  playerPatches: Record<string, Partial<Player>>
  notifications: AppNotification[]
  teams: Team[]
  /* Local demo admin state */
  adminTournaments: Tournament[]
  tournamentStatusPatches: Record<string, TournamentStatus>
  submissions: ResultSubmission[]
  disputes: Dispute[]
  audit: AuditEntry[]
}

const defaultState = (): PersistedState => ({
  registrations: {},
  checkIns: {},
  playerPatches: {},
  notifications: seedNotifications.map((item) => ({ ...item })),
  teams: seedTeams.map((item) => ({ ...item })),
  adminTournaments: [],
  tournamentStatusPatches: {},
  submissions: seedSubmissions.map((item) => ({ ...item })),
  disputes: seedDisputes.map((item) => ({ ...item })),
  audit: seedAudit.map((item) => ({ ...item })),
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
  return [...seedTournaments.map((item) => clone(item)), ...state.adminTournaments.map((item) => clone(item))].map(
    (tournament) => {
      const registeredCount = state.registrations[tournament.id]?.length ?? tournament.registeredPlayerIds.length
      return {
        ...tournament,
        registeredPlayerIds: state.registrations[tournament.id] ?? tournament.registeredPlayerIds,
        checkedInPlayerIds: state.checkIns[tournament.id] ?? tournament.checkedInPlayerIds,
        currentParticipants: tournament.currentParticipants + (registeredCount - tournament.registeredPlayerIds.length),
        status: state.tournamentStatusPatches[tournament.id] ?? tournament.status,
      }
    },
  )
}

function hydratePlayers(state: PersistedState): Player[] {
  return seedPlayers.map((player) => ({ ...clone(player), ...(state.playerPatches[player.id] ?? {}) }))
}

function pushNotification(state: PersistedState, notification: Omit<AppNotification, 'id' | 'createdAt' | 'read'>) {
  state.notifications.unshift({
    ...notification,
    id: uid('n'),
    createdAt: new Date().toISOString(),
    read: false,
  })
}

function pushAudit(
  state: PersistedState,
  entry: Pick<AuditEntry, 'action' | 'target' | 'detail' | 'tone'>,
) {
  state.audit.unshift({
    ...entry,
    id: uid('au'),
    at: new Date().toISOString(),
    actor: 'Demo Admin',
  })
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
      type: 'registration',
      title: 'Registration confirmed',
      body: `You are in for ${tournament.title}. Watch your check-in deadline.`,
    })
    saveState(state)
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
    pushNotification(state, {
      type: 'checkin',
      title: 'Check-in complete',
      body: `Your spot at ${tournament.title} is confirmed.`,
    })
    saveState(state)
    return hydrateTournaments(state).find((item) => item.id === id)!
  },

  async getPlayers() {
    await sleep(LATENCY / 2)
    return hydratePlayers(loadState())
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
    state.playerPatches[input.captainId] = {
      ...(state.playerPatches[input.captainId] ?? {}),
      teamIds: [...(hydratePlayers(state).find((p) => p.id === input.captainId)?.teamIds ?? []), team.id],
    }
    pushNotification(state, {
      type: 'team',
      title: 'Team created',
      body: `${team.name} is ready. Invite your teammates to get started.`,
    })
    saveState(state)
    return team
  },

  async getLeaderboards(gameId) {
    await sleep(LATENCY / 2)
    return buildPlayerLeaderboard(hydratePlayers(loadState()), gameId)
  },

  async getNotifications() {
    await sleep(LATENCY / 2)
    return clone(loadState().notifications)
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
      createdAt: now,
    } as Tournament
    state.adminTournaments.unshift(tournament)
    pushAudit(state, {
      action: 'Tournament created',
      target: tournament.title,
      detail: `${game?.shortName ?? input.gameId} · ${input.format} · ${tournament.region}`,
      tone: 'aqua',
    })
    saveState(state)
    return clone(tournament)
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
    const player = hydratePlayers(state).find((item) => item.id === playerId)
    pushAudit(state, {
      action: 'Check-in confirmed',
      target: tournament.title,
      detail: `${player?.handle ?? playerId} checked in by demo admin`,
      tone: 'aqua',
    })
    pushNotification(state, {
      type: 'checkin',
      title: 'Check-in confirmed by organiser',
      body: `Your spot at ${tournament.title} is confirmed.`,
    })
    saveState(state)
    return hydrateTournaments(state).find((item) => item.id === tournamentId)!
  },
}

export const demoPlayerId = currentPlayerId
export { loadState, saveState, STORAGE_KEY }
