import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ShieldCheck } from 'lucide-react'
import { repository } from '@/data'
import { useAccess } from '@/lib/access'
import { queryKeys } from '@/lib/query'
import { cn, formatDateTime } from '@/lib/utils'
import { AdminPanel, ControlNote } from '@/components/admin/AdminPrimitives'
import { Badge, Button, EmptyState, ErrorState } from '@/components/ui/primitives'
import { useAdminInvalidate } from './useAdminInvalidate'

type QueueFilter = 'all' | 'pending' | 'decided'

/** Owner-only approval queue; execution of an approved deletion stays explicit. */
export function ApprovalsScreen() {
  const invalidate = useAdminInvalidate()
  const access = useAccess()
  const { data: requests, isError, refetch } = useQuery({
    queryKey: queryKeys.approvals(),
    queryFn: () => repository.getApprovalRequests(),
  })
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all')
  const [note, setNote] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const decisionMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approved' | 'rejected' }) =>
      repository.decideApprovalRequest(id, decision, note, access.playerId ?? 'owner'),
    onSuccess: (request) => {
      invalidate()
      setNote('')
      setError(null)
      setMessage(`${request.id} ${request.status}.`)
    },
    onError: (err: Error) => {
      setMessage(null)
      setError(err.message)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: ({ tournamentId, approvalId }: { tournamentId: string; approvalId: string }) =>
      repository.deleteTournamentAsOwner(tournamentId, approvalId),
    onSuccess: (_result, variables) => {
      invalidate()
      setError(null)
      setMessage(`Tournament ${variables.tournamentId} deleted with approval ${variables.approvalId}.`)
    },
    onError: (err: Error) => {
      setMessage(null)
      setError(err.message)
    },
  })

  if (isError) {
    return (
      <div data-admin-screen="approvals">
        <ErrorState message="Approval requests could not be loaded." onRetry={() => void refetch()} />
      </div>
    )
  }

  const visible = (requests ?? []).filter((request) =>
    queueFilter === 'all' || (queueFilter === 'pending' ? request.status === 'pending' : request.status !== 'pending'),
  )
  return (
    <div className="space-y-6" data-admin-screen="approvals">
      <ControlNote>
        Owners review sensitive requests here. Decisions are recorded in the activity log; deleting a tournament is a
        separate explicit action that requires its matching approval.
      </ControlNote>

      <AdminPanel
        title="Owner approvals"
        subtitle="Pending and decided requests from operators"
        className="rounded-r5 border-line bg-panel shadow-panel"
        action={<ShieldCheck aria-hidden="true" className="h-4 w-4 text-muted" />}
      >
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1.5 block text-[10px] font-semibold text-muted">Decision status</span>
            <select
              className="field rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
              value={queueFilter}
              onChange={(event) => setQueueFilter(event.target.value as QueueFilter)}
            >
              <option value="all">All requests</option>
              <option value="pending">Pending</option>
              <option value="decided">Decided</option>
            </select>
          </label>
          <label className="min-w-[220px] flex-1 block">
            <span className="mb-1.5 block text-[10px] font-semibold text-muted">Decision note</span>
            <input
              className="field rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
              aria-label="Decision note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Required when rejecting"
            />
          </label>
        </div>
        <div className="mt-4">
          <p
            data-testid="approval-status"
            role="status"
            aria-live="polite"
            className={cn(
              'text-xs',
              error
                ? 'rounded-r4 border border-danger bg-danger/10 px-3 py-2 text-danger text-ember'
                : message
                  ? 'rounded-r4 border border-success bg-success/10 px-3 py-2 text-success text-volt'
                  : 'text-muted',
            )}
          >
            {message ?? error ?? ''}
          </p>
        </div>

        {visible.length === 0 ? (
          <EmptyState title="No approval requests" description="Requests from operators appear here." icon={<ShieldCheck className="h-6 w-6" />} />
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[800px] text-left text-xs">
              <thead className="border-b border-line bg-surface text-[10px] text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Target</th>
                  <th className="px-4 py-3 font-semibold">Requested by</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Decision</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((request) => {
                  const canDelete = request.action === 'tournament-deletion' && request.status === 'approved'
                  return (
                    <tr key={request.id} className="border-b border-line last:border-0">
                      <td className="px-4 py-3 text-muted">{request.action}</td>
                      <td className="px-4 py-3 text-muted">
                        <span className="font-semibold text-text">{request.detail}</span>
                        <span className="mt-0.5 block text-[10px] text-muted">{request.id} · {request.targetRef}</span>
                      </td>
                      <td className="px-4 py-3 text-muted">{request.requestedBy}</td>
                      <td className="px-4 py-3 text-muted">{formatDateTime(request.createdAt)}</td>
                      <td className="px-4 py-3">
                        <Badge tone={request.status === 'approved' ? 'success' : request.status === 'rejected' ? 'danger' : 'warning'}>
                          {request.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {request.status === 'pending' ? (
                            <>
                              <Button
                                size="sm"
                                loading={decisionMutation.isPending && decisionMutation.variables?.id === request.id}
                                onClick={() => decisionMutation.mutate({ id: request.id, decision: 'approved' })}
                              >
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="danger"
                                loading={decisionMutation.isPending && decisionMutation.variables?.id === request.id}
                                onClick={() => decisionMutation.mutate({ id: request.id, decision: 'rejected' })}
                              >
                                Reject
                              </Button>
                            </>
                          ) : (
                            <span className="text-[11px] text-muted">
                              {request.decisionNote || `Decided by ${request.decidedBy ?? 'owner'}`}
                            </span>
                          )}
                          {request.action === 'tournament-deletion' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={!canDelete}
                              loading={deleteMutation.isPending && deleteMutation.variables?.tournamentId === request.targetRef}
                              onClick={() => deleteMutation.mutate({
                                tournamentId: request.targetRef,
                                approvalId: request.id,
                              })}
                            >
                              Delete tournament
                            </Button>
                          )}
                          {request.action === 'tournament-deletion' && !canDelete && (
                            <span className="text-[11px] text-muted">Awaiting owner approval</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </AdminPanel>
    </div>
  )
}
