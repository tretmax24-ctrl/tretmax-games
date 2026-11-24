import { describe, expect, it } from 'vitest'
import {
  adminModulesFor,
  hasPermission,
  permissionsFor,
  permissionsForContext,
  primaryRole,
  roleCategories,
  roleMeta,
  tournamentsInScope,
  type AccessContext,
} from '@/lib/rbac'

const context = (overrides: Partial<AccessContext> = {}): AccessContext => ({
  accountRole: 'visitor',
  playerId: null,
  staffAssignments: [],
  teamMemberships: [],
  ...overrides,
})

describe('RBAC role categories', () => {
  it('treats an unauthenticated visitor as public-only', () => {
    const visitor = context()
    expect(roleCategories(visitor)).toEqual(['visitor'])
    expect(primaryRole(visitor)).toBe('visitor')
    expect(hasPermission(visitor, 'public.view')).toBe(true)
    expect(hasPermission(visitor, 'admin.view')).toBe(false)
    expect(hasPermission(visitor, 'match.submitResult')).toBe(false)
  })

  it('gives registered members player and match actions but no admin access', () => {
    const player = context({ accountRole: 'player', playerId: 'p_you' })
    expect(roleCategories(player)).toEqual(['player'])
    expect(primaryRole(player)).toBe('player')
    expect(hasPermission(player, 'match.checkin')).toBe(true)
    expect(hasPermission(player, 'match.submitResult')).toBe(true)
    expect(hasPermission(player, 'admin.view')).toBe(false)
    expect(hasPermission(player, 'admin.matches.referee')).toBe(false)
  })

  it('maps both legacy admin and owner accounts to Owner / Super Admin', () => {
    for (const accountRole of ['admin', 'owner'] as const) {
      const account = context({ accountRole, playerId: 'p_you' })
      expect(roleCategories(account)).toEqual(['owner'])
      expect(primaryRole(account)).toBe('owner')
      expect(hasPermission(account, 'admin.staff.manage')).toBe(true)
      expect(hasPermission(account, 'admin.settings.manage')).toBe(true)
      expect(adminModulesFor(account)).toHaveLength(8)
    }
  })

  it('adds a team-captain category from team membership', () => {
    const captain = context({
      accountRole: 'player',
      playerId: 'p_you',
      teamMemberships: [{ teamId: 't_1', playerId: 'p_you', role: 'captain' }],
    })
    expect(roleCategories(captain)).toContain('team_captain')
    expect(hasPermission(captain, 'team.manage')).toBe(true)
    expect(hasPermission(captain, 'admin.staff.manage')).toBe(false)
    expect(adminModulesFor(captain)).toEqual([])
  })

  it('does not treat a plain team member as a captain', () => {
    const member = context({
      accountRole: 'player',
      playerId: 'p_you',
      teamMemberships: [{ teamId: 't_1', playerId: 'p_you', role: 'member' }],
    })
    expect(roleCategories(member)).not.toContain('team_captain')
    expect(hasPermission(member, 'team.manage')).toBe(false)
  })
})

describe('RBAC staff assignments', () => {
  it('scopes a tournament manager to assigned tournaments', () => {
    const manager = context({
      accountRole: 'staff',
      playerId: 'p_staff',
      staffAssignments: [{ userId: 'p_staff', role: 'tournament_manager', tournamentId: 't_1', createdAt: '' }],
    })
    expect(roleCategories(manager)).toContain('tournament_manager')
    expect(hasPermission(manager, 'admin.tournaments.manage', { tournamentId: 't_1' })).toBe(true)
    expect(hasPermission(manager, 'admin.tournaments.manage', { tournamentId: 't_2' })).toBe(false)
    expect(hasPermission(manager, 'admin.tournaments.manage')).toBe(false)
    expect(hasPermission(manager, 'admin.staff.manage', { tournamentId: 't_1' })).toBe(false)
    expect(adminModulesFor(manager)).toEqual(['overview', 'tournaments', 'players', 'matches'])
  })

  it('gives a global manager every tournament scope', () => {
    const manager = context({
      accountRole: 'staff',
      playerId: 'p_staff',
      staffAssignments: [{ userId: 'p_staff', role: 'tournament_manager', createdAt: '' }],
    })
    expect(hasPermission(manager, 'admin.tournaments.manage', { tournamentId: 'any' })).toBe(true)
    expect(hasPermission(manager, 'admin.tournaments.manage')).toBe(true)
  })

  it('lets a referee verify results without managing tournaments or staff', () => {
    const referee = context({
      accountRole: 'staff',
      playerId: 'p_ref',
      staffAssignments: [{ userId: 'p_ref', role: 'match_referee', createdAt: '' }],
    })
    expect(hasPermission(referee, 'admin.matches.referee')).toBe(true)
    expect(hasPermission(referee, 'admin.matches.manage')).toBe(false)
    expect(hasPermission(referee, 'admin.staff.manage')).toBe(false)
    expect(adminModulesFor(referee)).toEqual(['overview', 'matches'])
  })

  it('gives a finance officer read-only finance access', () => {
    const finance = context({
      accountRole: 'staff',
      playerId: 'p_fin',
      staffAssignments: [{ userId: 'p_fin', role: 'finance_officer', createdAt: '' }],
    })
    expect(hasPermission(finance, 'admin.finance.view')).toBe(true)
    expect(hasPermission(finance, 'admin.finance.manage')).toBe(false)
    expect(hasPermission(finance, 'admin.staff.manage')).toBe(false)
    expect(adminModulesFor(finance)).toEqual(['overview', 'finance'])
  })

  it('unions modules across multiple staff assignments', () => {
    const combined = context({
      accountRole: 'staff',
      playerId: 'p_staff',
      staffAssignments: [
        { userId: 'p_staff', role: 'match_referee', createdAt: '' },
        { userId: 'p_staff', role: 'finance_officer', createdAt: '' },
      ],
    })
    expect(adminModulesFor(combined)).toEqual(['overview', 'matches', 'finance'])
    expect(permissionsForContext(combined)).toContain('admin.matches.referee')
    expect(permissionsForContext(combined)).toContain('admin.finance.view')
    expect(permissionsForContext(combined)).toContain('match.submitResult')
  })

  it('hides out-of-scope tournaments from scoped staff selectors', () => {
    const scoped = context({
      accountRole: 'staff',
      playerId: 'p_staff',
      staffAssignments: [{ userId: 'p_staff', role: 'match_referee', tournamentId: 't_1', createdAt: '' }],
    })
    const tournaments = [{ id: 't_1' }, { id: 't_2' }]
    expect(tournamentsInScope(scoped, tournaments)).toEqual([{ id: 't_1' }])

    const global = context({ accountRole: 'owner', playerId: 'p_you' })
    expect(tournamentsInScope(global, tournaments)).toEqual(tournaments)
  })

  it('treats a staff account with no assignment as a player', () => {
    const unassigned = context({ accountRole: 'staff', playerId: 'p_staff' })
    expect(roleCategories(unassigned)).toEqual(['player'])
    expect(adminModulesFor(unassigned)).toEqual([])
  })
})

describe('RBAC staff assignment expiry', () => {
  const past = new Date(Date.now() - 60_000).toISOString()
  const future = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()

  it('denies admin.view to an expired staff assignment', () => {
    const expired = context({
      accountRole: 'staff',
      playerId: 'p_staff',
      staffAssignments: [{ userId: 'p_staff', role: 'match_referee', expiresAt: past, createdAt: '' }],
    })
    expect(hasPermission(expired, 'admin.view')).toBe(false)
  })

  it('does not grant a role category to an expired staff assignment', () => {
    const expired = context({
      accountRole: 'staff',
      playerId: 'p_staff',
      staffAssignments: [{ userId: 'p_staff', role: 'match_referee', expiresAt: past, createdAt: '' }],
    })
    expect(roleCategories(expired)).not.toContain('match_referee')
    expect(primaryRole(expired)).toBe('player')
  })

  it('omits expired assignment permissions from permissionsForContext and adminModulesFor', () => {
    const expired = context({
      accountRole: 'staff',
      playerId: 'p_staff',
      staffAssignments: [{ userId: 'p_staff', role: 'match_referee', expiresAt: past, createdAt: '' }],
    })
    expect(permissionsForContext(expired)).not.toContain('admin.matches.referee')
    expect(adminModulesFor(expired)).toEqual([])
  })

  it('does not apply tournament scoping from an expired assignment', () => {
    const expired = context({
      accountRole: 'staff',
      playerId: 'p_staff',
      staffAssignments: [{
        userId: 'p_staff', role: 'tournament_manager', tournamentId: 't_1', expiresAt: past, createdAt: '',
      }],
    })
    const tournaments = [{ id: 't_1' }, { id: 't_2' }]
    expect(tournamentsInScope(expired, tournaments)).toEqual(tournaments)
    expect(hasPermission(expired, 'admin.tournaments.manage', { tournamentId: 't_1' })).toBe(false)
  })

  it('keeps future and permanent assignments authoritative', () => {
    for (const expiresAt of [future, undefined]) {
      const active = context({
        accountRole: 'staff',
        playerId: 'p_staff',
        staffAssignments: [{
          userId: 'p_staff', role: 'tournament_manager', tournamentId: 't_1', createdAt: '',
          ...(expiresAt ? { expiresAt } : {}),
        }],
      })
      expect(roleCategories(active)).toContain('tournament_manager')
      expect(hasPermission(active, 'admin.view')).toBe(true)
      expect(hasPermission(active, 'admin.tournaments.manage', { tournamentId: 't_1' })).toBe(true)
    }
  })

  it('treats an invalid expiry timestamp as active', () => {
    const invalid = context({
      accountRole: 'staff',
      playerId: 'p_staff',
      staffAssignments: [{ userId: 'p_staff', role: 'match_referee', expiresAt: 'not-a-date', createdAt: '' }],
    })
    expect(hasPermission(invalid, 'admin.matches.referee')).toBe(true)
  })
})

describe('RBAC catalogue', () => {
  it('describes all seven identified role categories', () => {
    expect(Object.keys(roleMeta).sort()).toEqual([
      'finance_officer', 'match_referee', 'owner', 'player',
      'team_captain', 'tournament_manager', 'visitor',
    ])
    for (const meta of Object.values(roleMeta)) {
      expect(meta.label.length).toBeGreaterThan(0)
      expect(meta.accessLevel.length).toBeGreaterThan(0)
      expect(meta.tone.length).toBeGreaterThan(0)
    }
  })

  it('gives the owner the full permission set', () => {
    const ownerPermissions = permissionsFor('owner')
    for (const role of ['tournament_manager', 'match_referee', 'finance_officer', 'team_captain', 'player', 'visitor'] as const) {
      for (const permission of permissionsFor(role)) {
        expect(ownerPermissions).toContain(permission)
      }
    }
    expect(ownerPermissions).toContain('admin.staff.manage')
  })
})
