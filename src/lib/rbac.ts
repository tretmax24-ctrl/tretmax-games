/**
 * Role-based access control for Tretmax Games.
 *
 * The seven role categories in the platform spec are a mix of global account
 * roles, staff assignments and team membership. This module is the single
 * source of truth for turning those facts into permissions and dashboard
 * modules. UI code and repository guards must ask `hasPermission` rather than
 * comparing raw role strings.
 */

export type AccountRole = 'visitor' | 'player' | 'admin' | 'staff' | 'owner'
export type StaffRole = 'tournament_manager' | 'match_referee' | 'finance_officer'
export type TeamRole = 'captain' | 'member'

export type RoleCategory =
  | 'owner'
  | 'tournament_manager'
  | 'match_referee'
  | 'finance_officer'
  | 'team_captain'
  | 'player'
  | 'visitor'

export type Permission =
  | 'public.view'
  | 'match.checkin'
  | 'match.submitResult'
  | 'team.manage'
  | 'admin.view'
  | 'admin.tournaments.manage'
  | 'admin.players.manage'
  | 'admin.matches.manage'
  | 'admin.matches.referee'
  | 'admin.matches.checkin'
  | 'admin.finance.view'
  | 'admin.finance.manage'
  | 'admin.content.manage'
  | 'admin.staff.manage'
  | 'admin.settings.manage'

export type AdminModule =
  | 'overview'
  | 'tournaments'
  | 'players'
  | 'matches'
  | 'finance'
  | 'content'
  | 'staff'
  | 'settings'

export interface StaffAssignment {
  userId: string
  role: StaffRole
  tournamentId?: string
  /** UTC ISO timestamp; absent means the assignment is permanent. */
  expiresAt?: string
  createdAt: string
}

/** A retired assignment retained for the audit trail after expiry revocation. */
export interface RevokedRoleEntry {
  userId: string
  role: StaffRole
  tournamentId?: string
  revokedAt: string
}

export interface TeamMembership {
  teamId: string
  playerId: string
  role: TeamRole
}

export interface AccessContext {
  accountRole: AccountRole
  playerId: string | null
  staffAssignments: StaffAssignment[]
  teamMemberships: TeamMembership[]
  /** True while contextual assignments for a non-owner are still loading. */
  loading?: boolean
}

interface RoleMeta {
  label: string
  shortLabel: string
  description: string
  accessLevel: string
  tone: 'volt' | 'aqua' | 'violet' | 'ember' | 'magenta' | 'neutral'
}

export const roleMeta: Record<RoleCategory, RoleMeta> = {
  owner: {
    label: 'Owner / Super Admin',
    shortLabel: 'Owner',
    description: 'Full platform control, staff management, tournaments, settings, moderation and finance configuration.',
    accessLevel: 'Highest',
    tone: 'volt',
  },
  tournament_manager: {
    label: 'Tournament Manager / Organizer',
    shortLabel: 'Organizer',
    description: 'Organizes assigned tournaments, registrations, schedules and tournament operations.',
    accessLevel: 'Staff',
    tone: 'aqua',
  },
  match_referee: {
    label: 'Match Referee',
    shortLabel: 'Referee',
    description: 'Verifies match results, reviews evidence and handles assigned disputes.',
    accessLevel: 'Staff',
    tone: 'violet',
  },
  finance_officer: {
    label: 'Finance Officer',
    shortLabel: 'Finance',
    description: 'Oversees authorized financial records and reporting. Money movement stays disabled.',
    accessLevel: 'Staff',
    tone: 'magenta',
  },
  team_captain: {
    label: 'Team Captain',
    shortLabel: 'Captain',
    description: 'Creates or manages a team, invites members, registers the team and coordinates check-ins.',
    accessLevel: 'Team',
    tone: 'ember',
  },
  player: {
    label: 'Player / Registered Member',
    shortLabel: 'Player',
    description: 'Manages a gaming profile, joins competitions, checks schedules and submits authorized results.',
    accessLevel: 'Member',
    tone: 'aqua',
  },
  visitor: {
    label: 'Visitor / Guest',
    shortLabel: 'Visitor',
    description: 'Views public tournaments, games, standings and published matchups.',
    accessLevel: 'Public',
    tone: 'neutral',
  },
}

const ALL_PERMISSIONS: Permission[] = [
  'public.view',
  'match.checkin',
  'match.submitResult',
  'team.manage',
  'admin.view',
  'admin.tournaments.manage',
  'admin.players.manage',
  'admin.matches.manage',
  'admin.matches.referee',
  'admin.matches.checkin',
  'admin.finance.view',
  'admin.finance.manage',
  'admin.content.manage',
  'admin.staff.manage',
  'admin.settings.manage',
]

const MEMBER_PERMISSIONS: Permission[] = ['public.view', 'match.checkin', 'match.submitResult']

const STAFF_PERMISSIONS: Record<StaffRole, Permission[]> = {
  tournament_manager: [
    'admin.view',
    'admin.tournaments.manage',
    'admin.players.manage',
    'admin.matches.manage',
    'admin.matches.checkin',
  ],
  match_referee: ['admin.view', 'admin.matches.referee'],
  finance_officer: ['admin.view', 'admin.finance.view'],
}

const ROLE_PERMISSIONS: Record<RoleCategory, Permission[]> = {
  owner: ALL_PERMISSIONS,
  tournament_manager: STAFF_PERMISSIONS.tournament_manager,
  match_referee: STAFF_PERMISSIONS.match_referee,
  finance_officer: STAFF_PERMISSIONS.finance_officer,
  team_captain: [...MEMBER_PERMISSIONS, 'team.manage'],
  player: MEMBER_PERMISSIONS,
  visitor: ['public.view'],
}

const MODULE_ORDER: AdminModule[] = [
  'overview',
  'tournaments',
  'players',
  'matches',
  'finance',
  'content',
  'staff',
  'settings',
]

const MODULE_PERMISSIONS: Record<AdminModule, Permission[]> = {
  overview: ['admin.view'],
  tournaments: ['admin.tournaments.manage'],
  players: ['admin.players.manage'],
  matches: ['admin.matches.manage', 'admin.matches.referee', 'admin.matches.checkin'],
  finance: ['admin.finance.view'],
  content: ['admin.content.manage'],
  staff: ['admin.staff.manage'],
  settings: ['admin.settings.manage'],
}

/**
 * Expired assignments are retained for the audit trail but must not confer
 * authority. A missing or unparsable expiry means the assignment is permanent.
 */
const activeStaffAssignments = (assignments: StaffAssignment[]): StaffAssignment[] =>
  assignments.filter((assignment) => {
    if (!assignment.expiresAt) return true
    const expiresAt = Date.parse(assignment.expiresAt)
    return !Number.isFinite(expiresAt) || expiresAt > Date.now()
  })

/** Roles a person actually holds, highest authority first. */
export function roleCategories(context: AccessContext): RoleCategory[] {
  if (context.accountRole === 'owner' || context.accountRole === 'admin') return ['owner']

  const categories: RoleCategory[] = []
  for (const assignment of activeStaffAssignments(context.staffAssignments)) {
    if (!categories.includes(assignment.role)) categories.push(assignment.role)
  }
  if (context.teamMemberships.some((membership) => membership.role === 'captain')) {
    categories.push('team_captain')
  }
  if (context.playerId && (context.accountRole === 'player' || context.accountRole === 'staff')) {
    categories.push('player')
  }
  return categories.length ? categories : ['visitor']
}

/** The role shown in the UI when only one badge fits. */
export function primaryRole(context: AccessContext): RoleCategory {
  return roleCategories(context)[0] ?? 'visitor'
}

/** Static permission list for a category, used by the role matrix and docs. */
export function permissionsFor(role: RoleCategory): Permission[] {
  return [...ROLE_PERMISSIONS[role]]
}

/** Every permission implied by all roles the person actually holds. */
export function permissionsForContext(context: AccessContext): Permission[] {
  const categories = roleCategories({
    ...context,
    staffAssignments: activeStaffAssignments(context.staffAssignments),
  })
  if (categories.includes('owner')) return permissionsFor('owner')
  const granted = new Set<Permission>()
  for (const category of categories) {
    for (const permission of permissionsFor(category)) granted.add(permission)
  }
  return ALL_PERMISSIONS.filter((permission) => granted.has(permission))
}

/** Runtime permission check. Staff assignments may be scoped to one tournament. */
export function hasPermission(
  context: AccessContext,
  permission: Permission,
  scope: { tournamentId?: string } = {},
): boolean {
  const categories = roleCategories(context)
  const assignments = activeStaffAssignments(context.staffAssignments)
  if (permission === 'public.view') return true
  if (categories.includes('owner')) return ALL_PERMISSIONS.includes(permission)
  if (categories.includes('player') && MEMBER_PERMISSIONS.includes(permission)) return true
  if (categories.includes('team_captain') && permission === 'team.manage') return true
  if (permission === 'admin.view' && assignments.length > 0) return true

  for (const assignment of assignments) {
    if (!STAFF_PERMISSIONS[assignment.role].includes(permission)) continue
    if (assignment.tournamentId && scope.tournamentId !== '*' && assignment.tournamentId !== scope.tournamentId) continue
    return true
  }
  return false
}

/** Tournaments a scoped staff member may select; unscoped users see all. */
export function tournamentsInScope<T extends { id: string }>(context: AccessContext, tournaments: T[]): T[] {
  if (!activeStaffAssignments(context.staffAssignments).some((assignment) => Boolean(assignment.tournamentId))) return tournaments
  return tournaments.filter((tournament) =>
    hasPermission(context, 'admin.tournaments.manage', { tournamentId: tournament.id })
    || hasPermission(context, 'admin.matches.manage', { tournamentId: tournament.id })
    || hasPermission(context, 'admin.matches.referee', { tournamentId: tournament.id }),
  )
}

/** Dashboard sections a person is allowed to see, in canonical order. */
export function adminModulesFor(context: AccessContext): AdminModule[] {
  if (roleCategories(context).includes('owner')) return [...MODULE_ORDER]
  // Navigation is capability-based: a scoped assignment still reveals the
  // module, with the scope enforced again when data is read or written.
  return MODULE_ORDER.filter((module) =>
    MODULE_PERMISSIONS[module].some((permission) => hasPermission(context, permission, { tournamentId: '*' })),
  )
}
