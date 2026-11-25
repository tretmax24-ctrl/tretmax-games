import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Check, CheckCircle2, Clock3, Shield, ShieldCheck, X } from 'lucide-react'
import { repository } from '@/data'
import { deriveAdminAnalytics } from '@/lib/adminAnalytics'
import { queryKeys } from '@/lib/query'
import { formatDateTime } from '@/lib/utils'
import {
  AdminDistribution,
  AdminPanel,
  ActionMessage,
  ControlNote,
  MetricText,
} from '@/components/admin/AdminPrimitives'
import { Badge, Button, EmptyState, ErrorState } from '@/components/ui/primitives'
import { useAdminInvalidate } from './useAdminInvalidate'
import type { DisputeStatus } from '@/types'

const disputeTone: Record<DisputeStatus, 'success' | 'warning' | 'danger' | 'info' | 'neutral'> = {
  open: 'danger',
  'in-review': 'info',
  resolved: 'success',
  dismissed: 'neutral',
}

export function DisputesScreen() {
  const invalidate = useAdminInvalidate()
  const { data: disputes, isError, refetch } = useQuery({ queryKey: queryKeys.disputes, queryFn: repository.getDisputes })
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const updateMutation = useMutation({
    mutationFn: ({ id, status, note }: { id: string; status: DisputeStatus; note?: string }) =>
      repository.updateDisputeStatus(id, status, note),
    onSuccess: (dispute) => {
      invalidate()
      setError(null)
      setMessage(`Dispute ${dispute.id} moved to ${dispute.status}.`)
    },
    onError: (err: Error) => setError(err.message),
  })

  if (isError) {
    return (
      <div data-admin-screen="disputes">
        <ErrorState message="Disputes could not be loaded." onRetry={() => void refetch()} />
      </div>
    )
  }

  const analytics = deriveAdminAnalytics({ disputes })
  const statusBuckets = [
    { label: 'Needs triage', value: disputes?.filter((item) => item.status === 'open').length ?? 0, tone: 'danger' as const },
    { label: 'In review', value: disputes?.filter((item) => item.status === 'in-review').length ?? 0, tone: 'info' as const },
    {
      label: 'Closed',
      value: disputes?.filter((item) => item.status === 'resolved' || item.status === 'dismissed').length ?? 0,
      tone: 'success' as const,
    },
  ]
  const reasonCounts = Object.entries(
    (disputes ?? []).reduce<Record<string, number>>((counts, item) => {
      counts[item.reason] = (counts[item.reason] ?? 0) + 1
      return counts
    }, {}),
  )
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))

  return (
    <div className="space-y-6" data-admin-screen="disputes">
      <ControlNote>Decisions are recorded here and appended to the activity log. Evidence review is manual in this release.</ControlNote>

      <AdminPanel title="Queue health" subtitle="Status buckets and resolution signal" className="rounded-r5 border-line bg-panel shadow-panel">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <div data-admin-stat className="flex items-baseline gap-2.5">
            <MetricText className="font-display text-2xl font-bold text-danger">{analytics.reviewLoad.openDisputes}</MetricText>
            <span className="text-[11px] font-medium text-muted">Open or in review</span>
          </div>
          <div data-admin-stat className="flex items-baseline gap-2.5">
            <MetricText className="font-display text-2xl font-bold text-success">{Math.round(analytics.reviewLoad.resolutionRate)}%</MetricText>
            <span className="text-[11px] font-medium text-muted">Resolved</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {statusBuckets.map((bucket) => (
              <div key={bucket.label} data-admin-stat className="flex items-center gap-2">
                <Badge tone={bucket.tone} dot>{bucket.label}</Badge>
                <MetricText className="font-display text-base font-bold text-text">{bucket.value}</MetricText>
              </div>
            ))}
          </div>
        </div>
      </AdminPanel>

      <ActionMessage message={message} error={error} />

      <div className="grid gap-4 xl:grid-cols-12">
        <AdminPanel title="Dispute queue" subtitle="Triage reported issues and record the resolution" span="xl:col-span-9">
          {disputes?.length === 0 ? (
            <EmptyState title="Queue clear" description="No disputes are currently open." icon={<ShieldCheck className="h-6 w-6" />} />
          ) : (
            <div className="space-y-4">
              {disputes?.map((item) => (
                <article key={item.id} className="rounded-r5 border border-line bg-surface p-5 shadow-panel" data-admin-dispute-card>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={disputeTone[item.status]} dot>{item.status.replace('-', ' ')}</Badge>
                        <span className="text-[10px] text-muted">{item.id}</span>
                      </div>
                      <h3 className="mt-2 font-display text-base font-bold text-text">{item.reason} · {item.tournamentTitle}</h3>
                      <p className="mt-1 text-xs text-muted">{item.openedBy} reported {item.against} · opened {formatDateTime(item.createdAt)}</p>
                    </div>
                    <span className="flex items-center gap-1.5 text-[10px] text-muted">
                      <Clock3 aria-hidden="true" className="h-3 w-3" /> updated {formatDateTime(item.updatedAt)}
                    </span>
                  </div>

                  <p className="mt-4 rounded-r4 border border-line bg-elevated px-4 py-3 text-xs leading-relaxed text-muted">{item.detail}</p>
                  {item.resolutionNote && (
                    <p className="mt-2 flex gap-2 text-[11px] leading-relaxed text-success">
                      <CheckCircle2 aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Resolution: {item.resolutionNote}
                    </p>
                  )}

                  {item.status !== 'resolved' && item.status !== 'dismissed' ? (
                    <div className="mt-5 space-y-3 border-t border-line pt-4">
                      <textarea
                        className="field min-h-[64px] resize-y rounded-r4 border-line bg-elevated text-xs focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
                        placeholder="Resolution note (required to close) — what did you verify?"
                        value={notes[item.id] ?? ''}
                        onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                      />
                      <div className="flex flex-wrap gap-2">
                        {item.status === 'open' && (
                          <Button size="sm" variant="ghost" loading={updateMutation.isPending} onClick={() => updateMutation.mutate({ id: item.id, status: 'in-review' })}>
                            <Shield aria-hidden="true" className="h-3.5 w-3.5" /> Start review
                          </Button>
                        )}
                        <Button size="sm" loading={updateMutation.isPending} onClick={() => updateMutation.mutate({ id: item.id, status: 'resolved', note: notes[item.id] ?? '' })}>
                          <Check aria-hidden="true" className="h-3.5 w-3.5" /> Resolve
                        </Button>
                        <Button size="sm" variant="ghost" loading={updateMutation.isPending} onClick={() => updateMutation.mutate({ id: item.id, status: 'dismissed', note: notes[item.id] ?? '' })}>
                          <X aria-hidden="true" className="h-3.5 w-3.5" /> Dismiss
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 border-t border-line pt-4">
                      <Button size="sm" variant="ghost" loading={updateMutation.isPending} onClick={() => updateMutation.mutate({ id: item.id, status: 'open' })}>
                        Reopen case
                      </Button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </AdminPanel>

        <AdminPanel title="Reason distribution" subtitle="Raw dispute reasons, highest count first" span="xl:col-span-3">
          <AdminDistribution data={reasonCounts} tone="danger" emptyLabel="No dispute reasons yet" />
        </AdminPanel>
      </div>
    </div>
  )
}
