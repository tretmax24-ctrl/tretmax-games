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
        action={<ShieldCheck aria-hidden="true" className="h-4 w-4 text-white/40" />}
      >
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">Decision status</span>
            <select
              className="field"
              value={queueFilter}
              onChange={(event) => setQueueFilter(event.target.value as QueueFilter)}
            >
              <option value="all">All requests</option>
              <option value="pending">Pending</option>
              <option value="decided">Decided</option>
            </select>
          </label>
          <label className="min-w-[220px] flex-1 block">
            <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">Decision note</span>
            <input
              className="field"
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
                ? 'rounded-lg border border-ember/30 bg-ember/10 px-3 py-2 text-ember'
                : message
                  ? 'rounded-lg border border-volt/30 bg-volt/10 px-3 py-2 text-volt'
                  : 'text-white/50',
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
              <thead className="border-b border-white/[0.08] bg-white/[0.03] text-[10px] uppercase tracking-wider text-white/40">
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
                    <tr key={request.id} className="border-b border-white/[0.05] last:border-0">
                      <td className="px-4 py-3 text-white/75">{request.action}</td>
                      <td className="px-4 py-3 text-white/75">
                        <span className="font-semibold text-white">{request.detail}</span>
                        <span className="mt-0.5 block text-[10px] text-white/35">{request.id} · {request.targetRef}</span>
                      </td>
                      <td className="px-4 py-3 text-white/55">{request.requestedBy}</td>
                      <td className="px-4 py-3 text-white/45">{formatDateTime(request.createdAt)}</td>
                      <td className="px-4 py-3">
                        <Badge tone={request.status === 'approved' ? 'volt' : request.status === 'rejected' ? 'ember' : 'violet'}>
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
                                variant="ember"
                                loading={decisionMutation.isPending && decisionMutation.variables?.id === request.id}
                                onClick={() => decisionMutation.mutate({ id: request.id, decision: 'rejected' })}
                              >
                                Reject
                              </Button>
                            </>
                          ) : (
                            <span className="text-[11px] text-white/40">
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
                            <span className="text-[11px] text-white/40">Awaiting owner approval</span>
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
