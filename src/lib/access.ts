/**
 * Turns auth state + contextual memberships into the RBAC input used by every
 * permission check. Assignments and team memberships always come from the
 * selected repository: RLS-scoped in Supabase mode, local records in the
 * offline workspace. There is no client-side role preview or escalation path.
 */

import { useQuery } from '@tanstack/react-query'
import { repository } from '@/data'
import { queryKeys } from '@/lib/query'
import type { AccessContext } from '@/lib/rbac'
import { useAuth } from '@/store/useAuth'

export function useAccess(): AccessContext {
  const { playerId, role } = useAuth()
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

  return {
    accountRole: !playerId ? 'visitor' : role === 'admin' || role === 'owner' ? 'owner' : 'player',
    playerId,
    staffAssignments: assignments.data ?? [],
    teamMemberships: memberships.data ?? [],
    loading: enabled && role !== 'admin' && role !== 'owner' && (assignments.isLoading || memberships.isLoading),
  }
}
