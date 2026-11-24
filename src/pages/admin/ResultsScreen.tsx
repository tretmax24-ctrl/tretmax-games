import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Check, CheckCircle2, Clock3, FileCheck2, XCircle } from 'lucide-react'
import { repository } from '@/data'
import { gameById } from '@/data/fixtures/games'
import { deriveAdminAnalytics } from '@/lib/adminAnalytics'
import { modeNote } from '@/lib/modeCopy'
import { queryKeys } from '@/lib/query'
import { cn, formatDateTime } from '@/lib/utils'
import {
  AdminDistribution,
  AdminPanel,
  ActionMessage,
  ControlNote,
  MetricText,
} from '@/components/admin/AdminPrimitives'
import { Badge, Button, EmptyState, ErrorState } from '@/components/ui/primitives'
import { useAdminInvalidate } from './useAdminInvalidate'
import type { ReviewStatus } from '@/types'

const statusTabs = ['pending', 'approved', 'rejected', 'all'] as const

export function ResultsScreen() {
  const invalidate = useAdminInvalidate()
  const {
    data: submissions,
    isError: submissionsError,
    refetch: refetchSubmissions,
  } = useQuery({ queryKey: queryKeys.submissions, queryFn: repository.getResultSubmissions })
  const {
    data: metrics,
    isError: metricsError,
    refetch: refetchMetrics,
  } = useQuery({ queryKey: queryKeys.adminMetrics, queryFn: repository.getAdminMetrics })
  const [filter, setFilter] = useState<ReviewStatus | 'all'>('pending')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const reviewMutation = useMutation({
    mutationFn: ({ id, decision, note }: { id: string; decision: 'approved' | 'rejected'; note: string }) =>
      repository.reviewResultSubmission(id, decision, note),
    onSuccess: (result) => {
      invalidate()
      setError(null)
      setMessage(`Result ${result.status} for ${result.tournamentTitle}.`)
    },
    onError: (err: Error) => setError(err.message),
  })

  if (submissionsError || metricsError) {
    return (
      <div data-admin-screen="results">
        <ErrorState
          message="Result submissions could not be loaded."
          onRetry={() => {
            if (submissionsError) void refetchSubmissions()
            if (metricsError) void refetchMetrics()
          }}
        />
      </div>
    )
  }

  const analytics = deriveAdminAnalytics({ submissions, metrics })
  const statusMix = (['pending', 'approved', 'rejected'] as const).map((status) => ({
    label: status,
    value: submissions?.filter((item) => item.status === status).length ?? 0,
  }))
  const visible = submissions?.filter((item) => filter === 'all' || item.status === filter) ?? []

  const workload = [
    { label: 'Pending review', value: analytics.reviewLoad.pendingResults, tone: 'ember' as const },
    { label: 'Average review', value: `${analytics.reviewLoad.avgReviewMinutes}m`, tone: 'violet' as const },
    { label: 'Resolution rate', value: `${Math.round(analytics.reviewLoad.resolutionRate)}%`, tone: 'volt' as const },
  ]

  return (
    <div className="space-y-6" data-admin-screen="results">
      <ControlNote>
        {modeNote(
          'Review decisions are recorded in this local workspace and appended to the activity log.',
          'Review decisions are written to Supabase and appended to the server activity log.',
        )}
      </ControlNote>

      <AdminPanel title="Review workload" subtitle="Current queue pressure and service context">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          {workload.map((item) => (
            <div key={item.label} data-admin-stat className="flex items-baseline gap-2.5">
              <MetricText className={cn('font-display text-2xl font-bold', item.tone === 'ember' ? 'text-ember' : item.tone === 'violet' ? 'text-violet' : 'text-volt')}>
                {item.value}
              </MetricText>
              <span className="text-[11px] font-medium text-white/50">{item.label}</span>
            </div>
          ))}
        </div>
      </AdminPanel>

      <ActionMessage message={message} error={error} />

      <div className="grid gap-4 xl:grid-cols-12">
        <AdminPanel
          title="Review queue"
          subtitle="Evidence and score reports for each submission"
          span="xl:col-span-9"
          action={
            <div
              className="flex flex-wrap gap-1 rounded-xl border border-white/[0.08] bg-white/[0.03] p-1"
              role="group"
              aria-label="Filter result submissions by status"
            >
              {statusTabs.map((option) => {
                const count = option === 'all'
                  ? submissions?.length ?? 0
                  : submissions?.filter((item) => item.status === option).length ?? 0
                return (
                  <button
                    key={option}
                    type="button"
                    data-admin-filter
                    aria-pressed={filter === option}
                    onClick={() => setFilter(option)}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-[11px] font-semibold capitalize',
                      filter === option ? 'bg-[var(--aurora)] text-ink-950' : 'text-white/50 hover:text-white',
                    )}
                  >
                    {option} <MetricText className="opacity-60">{count}</MetricText>
                  </button>
                )
              })}
            </div>
          }
        >
          {visible.length === 0 ? (
            <EmptyState title="Nothing here" description="No result submissions match this filter." icon={<FileCheck2 className="h-6 w-6" />} />
          ) : (
            <div className="space-y-4">
              {visible.map((item) => {
                const noteReady = Boolean(notes[item.id]?.trim())
                return (
                <article key={item.id} className="glass-gradient p-5" data-admin-result-card>
                  <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
                    <div className="min-w-0 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-volt/80">{gameById[item.gameId]?.shortName} · {item.matchLabel}</p>
                          <h3 className="mt-1 font-display text-base font-bold text-white">{item.tournamentTitle}</h3>
                        </div>
                        <Badge tone={item.status === 'pending' ? 'ember' : item.status === 'approved' ? 'volt' : 'neutral'}>
                          {item.status}
                        </Badge>
                      </div>

                      <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-4 py-3">
                        <span className="flex-1 text-right text-sm font-semibold text-white">{item.submittedBy}</span>
                        <span className="rounded-lg bg-[var(--aurora)] px-2.5 py-1 font-display text-xs font-bold text-ink-950">{item.submittedScore}</span>
                        <span className="flex-1 text-sm font-semibold text-white">{item.opponent}</span>
                      </div>

                      <div className="space-y-2 text-[11px] leading-relaxed text-white/45">
                        <p className="flex gap-2"><FileCheck2 aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-aqua" />{item.evidenceNote}</p>
                        <p className="flex gap-2"><Clock3 aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/30" />Submitted {formatDateTime(item.submittedAt)}</p>
                        {item.reviewNote && (
                          <p className="flex gap-2"><CheckCircle2 aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-volt" />Review: {item.reviewNote}</p>
                        )}
                      </div>
                    </div>

                    {item.status === 'pending' ? (
                      <div className="flex flex-col justify-between gap-4 border-t border-white/[0.08] pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
                        <div>
                          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">Review decision</p>
                          <textarea
                            className="field min-h-[92px] resize-y text-xs"
                            placeholder="Review note (required) — what did you check?"
                            aria-invalid={!noteReady}
                            aria-describedby={noteReady ? undefined : `review-note-required-${item.id}`}
                            value={notes[item.id] ?? ''}
                            onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                          />
                          {!noteReady && (
                            <p id={`review-note-required-${item.id}`} role="alert" className="mt-1.5 text-[11px] text-ember">
                              A review note is required.
                            </p>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            disabled={!noteReady}
                            loading={reviewMutation.isPending}
                            onClick={() => {
                              setMessage(null)
                              reviewMutation.mutate({ id: item.id, decision: 'approved', note: notes[item.id] ?? '' })
                            }}
                          >
                            <Check aria-hidden="true" className="h-3.5 w-3.5" /> Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={!noteReady}
                            loading={reviewMutation.isPending}
                            onClick={() => {
                              setMessage(null)
                              reviewMutation.mutate({ id: item.id, decision: 'rejected', note: notes[item.id] ?? '' })
                            }}
                          >
                            <XCircle aria-hidden="true" className="h-3.5 w-3.5" /> Reject
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center border-t border-white/[0.08] pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
                        <p className="text-[11px] text-white/40">Decision recorded. No further review is required.</p>
                      </div>
                    )}
                  </div>
                </article>
                )
              })}
            </div>
          )}
        </AdminPanel>

        <AdminPanel title="Submission mix" subtitle="Status distribution across all submissions" span="xl:col-span-3">
          <AdminDistribution data={statusMix} tone="violet" emptyLabel="No submissions yet" />
        </AdminPanel>
      </div>
    </div>
  )
}
