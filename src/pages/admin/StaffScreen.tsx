import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ShieldCheck, UserPlus } from 'lucide-react'
import { repository } from '@/data'
import { hasPermission, primaryRole, roleMeta, type StaffAssignment, type StaffRole } from '@/lib/rbac'
import { useAccess } from '@/lib/access'
import { queryKeys } from '@/lib/query'
import { AdminPanel, ControlNote } from '@/components/admin/AdminPrimitives'
import { Badge, Button, EmptyState, ErrorState } from '@/components/ui/primitives'
import { formatDate, formatDateTime } from '@/lib/utils'
import { useAdminInvalidate } from './useAdminInvalidate'

const staffRoles: StaffRole[] = ['tournament_manager', 'match_referee', 'finance_officer']

/** Owner-only staff assignments plus the role catalogue shared with Settings. */
export function StaffScreen() {
  const invalidate = useAdminInvalidate()
  const access = useAccess()
  const { data: assignments, isError, refetch } = useQuery({
    queryKey: queryKeys.staffAssignments,
    queryFn: () => repository.getStaffAssignments(),
  })
  const [userId, setUserId] = useState('')
  const [role, setRole] = useState<StaffRole>('match_referee')
  const [tournamentId, setTournamentId] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const canManage = hasPermission(access, 'admin.staff.manage')
  const isExpired = (assignment: StaffAssignment) =>
    Boolean(assignment.expiresAt && Date.parse(assignment.expiresAt) <= Date.now())

  const assignMutation = useMutation({
    mutationFn: () => repository.setStaffAssignment({
      userId: userId.trim(),
      role,
      ...(tournamentId.trim() ? { tournamentId: tournamentId.trim() } : {}),
      ...(expiresAt ? { expiresAt: new Date(expiresAt).toISOString() } : {}),
    }),
    onSuccess: () => {
      invalidate()
      setError(null)
      setMessage('Staff assignment saved.')
      setUserId('')
      setTournamentId('')
      setExpiresAt('')
    },
    onError: (err: Error) => setError(err.message),
  })
  const revokeMutation = useMutation({
    mutationFn: () => repository.revokeExpiredStaffAssignments(),
    onSuccess: (revoked) => {
      invalidate()
      setError(null)
      setMessage(revoked.length ? `Removed ${revoked.length} expired staff role${revoked.length === 1 ? '' : 's'}.` : 'No expired roles to remove.')
    },
    onError: (err: Error) => setError(err.message),
  })
  const approvalMutation = useMutation({
    mutationFn: () => repository.createApprovalRequest({
      action: 'role-grant',
      targetRef: userId.trim() || 'staff-assignment',
      detail: `${role} for ${userId.trim() || 'unassigned'}`,
      requestedBy: access.playerId ?? 'owner',
    }),
    onSuccess: (request) => {
      invalidate()
      setError(null)
      setMessage(`${request.id} · role-grant approval requested.`)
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

  if (isError) {
    return (
      <div data-admin-screen="staff">
        <ErrorState message="Staff assignments could not be loaded." onRetry={() => void refetch()} />
      </div>
    )
  }

  return (
    <div className="space-y-6" data-admin-screen="staff">
      <ControlNote>Staff assignments determine operations access. Owner-only changes are recorded in the activity log.</ControlNote>

      <div className="grid gap-4 sm:grid-cols-2">
        <AdminPanel title="Current access" subtitle="How your permissions are derived" className="rounded-r5 border-line bg-panel shadow-panel">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={roleMeta[primaryRole(access)].tone} dot>{roleMeta[primaryRole(access)].label}</Badge>
            <Badge tone="neutral">{roleMeta[primaryRole(access)].accessLevel}</Badge>
          </div>
        </AdminPanel>

        <AdminPanel title="Staff assignments" subtitle="Global and tournament-scoped roles" action={<ShieldCheck aria-hidden="true" className="h-4 w-4 text-muted" />}>
          {(assignments ?? []).length === 0 ? (
            <EmptyState title="No staff assigned" description="Owners can assign managers, referees and finance officers." />
          ) : (
            <div className="divide-y divide-line">
              {assignments?.map((assignment) => (
                <div key={`${assignment.userId}-${assignment.role}-${assignment.tournamentId ?? '*'}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="text-xs font-semibold text-text">{assignment.userId}</p>
                    <p className="text-[10px] text-muted">{assignment.tournamentId ? `Scoped to ${assignment.tournamentId}` : 'Global assignment'}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">{assignment.role.replace('_', ' ')}</Badge>
                    {assignment.expiresAt && (
                      <Badge tone={isExpired(assignment) ? 'danger' : 'info'}>
                        {isExpired(assignment) ? 'Expired' : `Expires ${formatDate(assignment.expiresAt)}`}
                      </Badge>
                    )}
                    <span className="text-[10px] text-muted">{formatDateTime(assignment.createdAt)}</span>
                    {canManage && isExpired(assignment) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Remove expired role for ${assignment.userId}`}
                        loading={revokeMutation.isPending}
                        onClick={() => revokeMutation.mutate()}
                      >Remove</Button>
                    )}
                    {canManage && !isExpired(assignment) && (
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
        <AdminPanel title="Assign a staff role" subtitle="Owner-only: overwrite an existing assignment for the same scope" action={<UserPlus aria-hidden="true" className="h-4 w-4 text-muted" />}>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="staff-user-id" className="block text-[10px] font-semibold text-muted">User ID</label>
              <input
                id="staff-user-id"
                className="field mt-1.5 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
                value={userId}
                onChange={(event) => setUserId(event.target.value)}
                placeholder="p_referee or auth user id"
              />
            </div>
            <div>
              <label htmlFor="staff-role" className="block text-[10px] font-semibold text-muted">Role</label>
              <select
                id="staff-role"
                className="field mt-1.5 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
                value={role}
                onChange={(event) => setRole(event.target.value as StaffRole)}
              >
                {staffRoles.map((item) => <option key={item} value={item}>{roleMeta[item].label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="staff-scope" className="block text-[10px] font-semibold text-muted">Tournament scope</label>
              <input
                id="staff-scope"
                className="field mt-1.5 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
                value={tournamentId}
                onChange={(event) => setTournamentId(event.target.value)}
                placeholder="Blank = global"
              />
            </div>
            <div>
              <label htmlFor="staff-expires-at" className="block text-[10px] font-semibold text-muted">Expires at</label>
              <input
                id="staff-expires-at"
                className="field mt-1.5 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
                type="datetime-local"
                aria-label="Expires at"
                value={expiresAt}
                onChange={(event) => setExpiresAt(event.target.value)}
              />
              <p className="mt-1 text-[10px] text-muted">Blank = permanent</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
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
            <Button
              size="sm"
              variant="ghost"
              loading={approvalMutation.isPending}
              onClick={() => {
                setMessage(null)
                approvalMutation.mutate()
              }}
            >
              Request owner approval
            </Button>
            <p data-testid="staff-governance-status" role="status" aria-live="polite" className="text-xs text-muted">
              {message ?? error ?? ''}
            </p>
          </div>
        </AdminPanel>
      )}
    </div>
  )
}
