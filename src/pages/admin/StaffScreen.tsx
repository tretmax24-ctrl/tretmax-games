import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ShieldCheck, UserPlus } from 'lucide-react'
import { isSupabaseMode, repository } from '@/data'
import { hasPermission, primaryRole, roleMeta, type RoleCategory, type StaffAssignment, type StaffRole } from '@/lib/rbac'
import { useAccess } from '@/lib/access'
import { queryKeys } from '@/lib/query'
import { useAuth } from '@/store/useAuth'
import { ActionMessage, AdminPanel, DemoNote } from '@/components/admin/AdminPrimitives'
import { Badge, Button, EmptyState } from '@/components/ui/primitives'
import { formatDateTime } from '@/lib/utils'
import { useAdminInvalidate } from './useAdminInvalidate'

const staffRoles: StaffRole[] = ['tournament_manager', 'match_referee', 'finance_officer']
const categories = Object.keys(roleMeta) as RoleCategory[]

/** Owner-only staff assignments plus the role catalogue shared with Settings. */
export function StaffScreen() {
  const invalidate = useAdminInvalidate()
  const access = useAccess()
  const { demoRole, setDemoRole } = useAuth()
  const { data: assignments } = useQuery({
    queryKey: queryKeys.staffAssignments,
    queryFn: repository.getStaffAssignments,
  })
  const [userId, setUserId] = useState('')
  const [role, setRole] = useState<StaffRole>('match_referee')
  const [tournamentId, setTournamentId] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const canManage = hasPermission(access, 'admin.staff.manage')

  const assignMutation = useMutation({
    mutationFn: () => repository.setStaffAssignment({
      userId: userId.trim(),
      role,
      ...(tournamentId.trim() ? { tournamentId: tournamentId.trim() } : {}),
    }),
    onSuccess: () => {
      invalidate()
      setError(null)
      setMessage('Staff assignment saved.')
      setUserId('')
      setTournamentId('')
    },
    onError: (err: Error) => setError(err.message),
  })
  const removeMutation = useMutation({
    mutationFn: (assignment: StaffAssignment) => repository.removeStaffAssignment(
      assignment.userId,
      assignment.role,
      assignment.tournamentId,
    ),
    onSuccess: () => {
      invalidate()
      setError(null)
      setMessage('Staff role removed.')
    },
    onError: (err: Error) => setError(err.message),
  })

  return (
    <div className="space-y-6" data-admin-screen="staff">
      <DemoNote>
        {isSupabaseMode
          ? 'Role writes are restricted by owner-only RLS policies and every change is appended to the audit log.'
          : 'This is a local demo. The role preview below changes what you can see in this browser; it never grants server access.'}
      </DemoNote>

      <div className="grid gap-4 sm:grid-cols-2">
        <AdminPanel title="Current access" subtitle="How your permissions are derived">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={roleMeta[primaryRole(access)].tone} dot>{roleMeta[primaryRole(access)].label}</Badge>
            <Badge tone="neutral">{roleMeta[primaryRole(access)].accessLevel}</Badge>
          </div>
          {!isSupabaseMode && (
            <div className="mt-4">
              <label htmlFor="staff-role-preview" className="block text-[10px] font-bold uppercase tracking-wider text-white/40">
                Preview role (mock only)
              </label>
              <select
                id="staff-role-preview"
                aria-label="Preview role"
                className="mt-1.5 field"
                value={demoRole}
                onChange={(event) => setDemoRole(event.target.value as RoleCategory)}
              >
                {categories.map((category) => (
                  <option key={category} value={category}>{roleMeta[category].label}</option>
                ))}
              </select>
            </div>
          )}
        </AdminPanel>

        <AdminPanel title="Staff assignments" subtitle="Global and tournament-scoped roles" action={<ShieldCheck aria-hidden="true" className="h-4 w-4 text-white/40" />}>
          {(assignments ?? []).length === 0 ? (
            <EmptyState title="No staff assigned" description="Owners can assign managers, referees and finance officers." />
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {assignments?.map((assignment) => (
                <div key={`${assignment.userId}-${assignment.role}-${assignment.tournamentId ?? '*'}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="text-xs font-semibold text-white">{assignment.userId}</p>
                    <p className="text-[10px] text-white/40">{assignment.tournamentId ? `Scoped to ${assignment.tournamentId}` : 'Global assignment'}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone="violet">{assignment.role.replace('_', ' ')}</Badge>
                    <span className="text-[10px] text-white/35">{formatDateTime(assignment.createdAt)}</span>
                    {canManage && (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Remove role for ${assignment.userId}`}
                        loading={removeMutation.isPending}
                        onClick={() => removeMutation.mutate(assignment)}
                      >Remove</Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminPanel>
      </div>

      {canManage && (
        <AdminPanel title="Assign a staff role" subtitle="Owner-only: overwrite an existing assignment for the same scope" action={<UserPlus aria-hidden="true" className="h-4 w-4 text-white/40" />}>
          <ActionMessage message={message} error={error} />
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="staff-user-id" className="block text-[10px] font-bold uppercase tracking-wider text-white/40">User ID</label>
              <input
                id="staff-user-id"
                className="field mt-1.5"
                value={userId}
                onChange={(event) => setUserId(event.target.value)}
                placeholder="p_referee or auth user id"
              />
            </div>
            <div>
              <label htmlFor="staff-role" className="block text-[10px] font-bold uppercase tracking-wider text-white/40">Role</label>
              <select
                id="staff-role"
                className="field mt-1.5"
                value={role}
                onChange={(event) => setRole(event.target.value as StaffRole)}
              >
                {staffRoles.map((item) => <option key={item} value={item}>{roleMeta[item].label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="staff-scope" className="block text-[10px] font-bold uppercase tracking-wider text-white/40">Tournament scope</label>
              <input
                id="staff-scope"
                className="field mt-1.5"
                value={tournamentId}
                onChange={(event) => setTournamentId(event.target.value)}
                placeholder="Blank = global"
              />
            </div>
          </div>
          <div className="mt-4">
            <Button
              size="sm"
              loading={assignMutation.isPending}
              onClick={() => {
                if (!userId.trim()) {
                  setError('Enter a user ID before assigning a role.')
                  setMessage(null)
                  return
                }
                setMessage(null)
                assignMutation.mutate()
              }}
            >
              <UserPlus className="h-3.5 w-3.5" /> Assign role
            </Button>
          </div>
        </AdminPanel>
      )}
    </div>
  )
}
