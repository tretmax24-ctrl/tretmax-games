/**
 * Turns auth state + contextual memberships into the RBAC input used by every
 * permission check. In mock mode a local role preview lets the whole team walk
 * through admin screens; in Supabase mode assignments come from RLS-scoped
 * repository reads and the preview is ignored.
 */

import { useQuery } from '@tanstack/react-query'
import { isSupabaseMode, repository } from '@/data'
import { queryKeys } from '@/lib/query'
import type { AccessContext, RoleCategory, StaffRole } from '@/lib/rbac'
import { useAuth } from '@/store/useAuth'

const STAFF_CATEGORIES: Partial<Record<RoleCategory, StaffRole>> = {
  tournament_manager: 'tournament_manager',
  match_referee: 'match_referee',
  finance_officer: 'finance_officer',
}

/** Mock-only: synthesize a complete context from the selected preview role. */
export function demoAccessContext(role: RoleCategory, playerId: string | null): AccessContext {
  if (role === 'visitor') {
    return { accountRole: 'visitor', playerId: null, staffAssignments: [], teamMemberships: [] }
  }
  if (role === 'owner') {
    return { accountRole: 'owner', playerId, staffAssignments: [], teamMemberships: [] }
  }
  const staffRole = STAFF_CATEGORIES[role]
  if (staffRole) {
    return {
      accountRole: 'staff',
      playerId,
      staffAssignments: [{ userId: playerId ?? '', role: staffRole, createdAt: '' }],
      teamMemberships: [],
    }
  }
  if (role === 'team_captain') {
    return {
      accountRole: 'player',
      playerId,
      staffAssignments: [],
      teamMemberships: playerId
        ? [{ teamId: 'demo-team', playerId, role: 'captain' }]
        : [],
    }
  }
  return { accountRole: 'player', playerId, staffAssignments: [], teamMemberships: [] }
}

export function useAccess(): AccessContext {
  const { playerId, role, demoRole } = useAuth()
  const enabled = Boolean(playerId)
  const assignments = useQuery({
    queryKey: queryKeys.staffAssignments,
    queryFn: () => repository.getStaffAssignments(),
    enabled,
  })
  const memberships = useQuery({
    queryKey: queryKeys.teamMemberships,
    queryFn: () => repository.getTeamMemberships(),
    enabled,
  })

  if (!isSupabaseMode && playerId) return demoAccessContext(demoRole, playerId)

  return {
    accountRole: !playerId ? 'visitor' : role === 'admin' || role === 'owner' ? 'owner' : 'player',
    playerId,
    staffAssignments: assignments.data ?? [],
    teamMemberships: memberships.data ?? [],
  }
}
