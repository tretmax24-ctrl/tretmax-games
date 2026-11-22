import { useState } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  FileCheck2,
  Gamepad2,
  ListChecks,
  Shield,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react'
import { repository } from '@/data'
import { gameById } from '@/data/fixtures/games'
import { modeNote } from '@/lib/modeCopy'
import { queryKeys } from '@/lib/query'
import { cn, formatDateTime } from '@/lib/utils'
import { AdminRail } from '@/components/admin/AdminRail'
import { ActionMessage, DemoNote } from '@/components/admin/AdminPrimitives'
import { Badge, Button, EmptyState } from '@/components/ui/primitives'
import { PageTransition } from '@/components/motion/Motion'
import { OverviewScreen } from './OverviewScreen'
import { RegistrationsScreen } from './RegistrationsScreen'
import { TournamentsScreen } from './TournamentsScreen'
import { useAdminInvalidate } from './useAdminInvalidate'
import type { DisputeStatus, ReviewStatus } from '@/types'

export function AdminPage() {
  const { data: metrics, dataUpdatedAt } = useQuery({ queryKey: queryKeys.adminMetrics, queryFn: repository.getAdminMetrics })
  const refreshedAt = metrics
    ? `Updated ${formatDateTime(new Date(dataUpdatedAt).toISOString())}`
    : 'Waiting for data'

  return (
    <PageTransition>
      <div className="flex min-h-screen flex-col bg-obsidian-950 lg:flex-row">
        <AdminRail />
        <div className="min-w-0 flex-1 px-4 pb-12 pt-6 sm:px-6 lg:px-8 lg:pt-8">
          <header className="relative mb-7 overflow-hidden border-b border-white/[0.08] pb-6">
            <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-violet/20 blur-[80px]" />
            <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <Badge tone="violet" dot>Command center</Badge>
                  <Badge tone="ember">{modeNote('Local demo · no server RBAC', 'Supabase dev · server RBAC')}</Badge>
                </div>
                <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                  Operations <span className="gradient-text">overview</span>
                </h1>
                <p className="mt-2 max-w-2xl text-xs leading-relaxed text-white/55">
                  {modeNote(
                    'Monitor tournaments, confirm registrations, review submitted results and triage disputes. Every action here is local to your browser.',
                    'Monitor tournaments, confirm registrations, review submitted results and triage disputes. Every action here is written to Supabase with a server-side audit trail.',
                  )}
                </p>
                <p data-admin-refreshed-at className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">
                  <Clock3 aria-hidden="true" className="h-3 w-3" />
                  {refreshedAt}
                </p>
              </div>
              <Link to="/dashboard">
                <Button variant="ghost" size="sm">Back to player view <ArrowRight aria-hidden="true" className="h-4 w-4" /></Button>
              </Link>
            </div>
          </header>

          <Routes>
            <Route index element={<Navigate to="/admin/overview" replace />} />
            <Route path="overview" element={<OverviewScreen />} />
            <Route path="tournaments" element={<TournamentsScreen />} />
            <Route path="registrations" element={<RegistrationsScreen />} />
            <Route path="results" element={<ResultsScreen />} />
            <Route path="disputes" element={<DisputesScreen />} />
            <Route path="audit" element={<AuditScreen />} />
            <Route path="*" element={<Navigate to="/admin/overview" replace />} />
          </Routes>
        </div>
      </div>
    </PageTransition>
  )
}

/* -------------------------------------------------------------------------- */
/* Result review                                                              */
/* -------------------------------------------------------------------------- */

function ResultsScreen() {
  const invalidate = useAdminInvalidate()
  const { data: submissions } = useQuery({ queryKey: queryKeys.submissions, queryFn: repository.getResultSubmissions })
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

  const visible = submissions?.filter((item) => filter === 'all' || item.status === filter) ?? []

  return (
    <div className="space-y-6">
      <DemoNote>
        {modeNote(
          'Submitted scores and evidence notes are sample data. Approving or rejecting writes a local decision and an audit entry — no standings are published to a server.',
          'Submitted scores and evidence notes are seeded sample data. Approving or rejecting writes a Supabase decision and appends a server-side audit entry — no standings are published publicly.',
        )}
      </DemoNote>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Result submissions</h2>
          <p className="mt-1 text-xs text-white/45">Review score reports against the supplied evidence metadata.</p>
        </div>
        <div className="flex gap-1 rounded-xl border border-white/[0.08] bg-white/[0.03] p-1">
          {(['pending', 'approved', 'rejected', 'all'] as const).map((option) => (
            <button
              key={option}
              onClick={() => setFilter(option)}
              className={cn('rounded-lg px-3 py-1.5 text-[11px] font-semibold capitalize transition', filter === option ? 'bg-[var(--aurora)] text-ink-950' : 'text-white/50 hover:text-white')}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      <ActionMessage message={message} error={error} />

      {visible.length === 0 ? (
        <EmptyState title="Nothing here" description="No result submissions match this filter." icon={<FileCheck2 className="h-6 w-6" />} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {visible.map((item) => (
            <div key={item.id} className="glass-gradient flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-volt/80">{gameById[item.gameId]?.shortName} · {item.matchLabel}</p>
                  <h3 className="mt-1 font-display text-base font-bold text-white">{item.tournamentTitle}</h3>
                </div>
                <Badge tone={item.status === 'pending' ? 'ember' : item.status === 'approved' ? 'volt' : 'neutral'}>
                  {item.status}
                </Badge>
              </div>

              <div className="mt-4 flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-4 py-3">
                <span className="flex-1 text-right text-sm font-semibold text-white">{item.submittedBy}</span>
                <span className="rounded-lg bg-[var(--aurora)] px-2.5 py-1 font-display text-xs font-bold text-ink-950">{item.submittedScore}</span>
                <span className="flex-1 text-sm font-semibold text-white">{item.opponent}</span>
              </div>

              <div className="mt-4 space-y-2 text-[11px] leading-relaxed text-white/45">
                <p className="flex gap-2"><FileCheck2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-aqua" />{item.evidenceNote}</p>
                <p className="flex gap-2"><Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/30" />Submitted {formatDateTime(item.submittedAt)}</p>
                {item.reviewNote && <p className="flex gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-volt" />Review: {item.reviewNote}</p>}
              </div>

              {item.status === 'pending' && (
                <div className="mt-5 space-y-3 border-t border-white/[0.08] pt-4">
                  <textarea
                    className="field min-h-[68px] resize-y text-xs"
                    placeholder="Review note (required) — what did you check?"
                    value={notes[item.id] ?? ''}
                    onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      loading={reviewMutation.isPending}
                      onClick={() => {
                        setMessage(null)
                        reviewMutation.mutate({ id: item.id, decision: 'approved', note: notes[item.id] ?? '' })
                      }}
                    >
                      <Check className="h-3.5 w-3.5" /> Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={reviewMutation.isPending}
                      onClick={() => {
                        setMessage(null)
                        reviewMutation.mutate({ id: item.id, decision: 'rejected', note: notes[item.id] ?? '' })
                      }}
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Disputes                                                                   */
/* -------------------------------------------------------------------------- */

const disputeTone: Record<DisputeStatus, 'volt' | 'aqua' | 'violet' | 'ember' | 'neutral'> = {
  open: 'ember',
  'in-review': 'violet',
  resolved: 'volt',
  dismissed: 'neutral',
}

function DisputesScreen() {
  const invalidate = useAdminInvalidate()
  const { data: disputes } = useQuery({ queryKey: queryKeys.disputes, queryFn: repository.getDisputes })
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

  return (
    <div className="space-y-6">
      <DemoNote>
        This is a sample moderation queue. There is no automated anti-cheat, evidence upload or binding ruling system — decisions are local demo state only.
      </DemoNote>

      <div>
        <h2 className="font-display text-xl font-bold text-white">Dispute queue</h2>
        <p className="mt-1 text-xs text-white/45">Triage reported issues and record a sample resolution.</p>
      </div>

      <ActionMessage message={message} error={error} />

      {disputes?.length === 0 ? (
        <EmptyState title="Queue clear" description="No sample disputes are currently open." icon={<ShieldCheck className="h-6 w-6" />} />
      ) : (
        <div className="space-y-4">
          {disputes?.map((item) => (
            <div key={item.id} className="glass-gradient p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={disputeTone[item.status]} dot>{item.status.replace('-', ' ')}</Badge>
                    <span className="text-[10px] text-white/30">{item.id}</span>
                  </div>
                  <h3 className="mt-2 font-display text-base font-bold text-white">{item.reason} · {item.tournamentTitle}</h3>
                  <p className="mt-1 text-xs text-white/50">{item.openedBy} reported {item.against} · opened {formatDateTime(item.createdAt)}</p>
                </div>
                <span className="flex items-center gap-1.5 text-[10px] text-white/35"><Clock3 className="h-3 w-3" /> updated {formatDateTime(item.updatedAt)}</span>
              </div>

              <p className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.03] px-4 py-3 text-xs leading-relaxed text-white/60">{item.detail}</p>
              {item.resolutionNote && (
                <p className="mt-2 flex gap-2 text-[11px] leading-relaxed text-volt/80"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Resolution: {item.resolutionNote}</p>
              )}

              {item.status !== 'resolved' && item.status !== 'dismissed' && (
                <div className="mt-5 space-y-3 border-t border-white/[0.08] pt-4">
                  <textarea
                    className="field min-h-[64px] resize-y text-xs"
                    placeholder="Resolution note (required to close) — what did you verify?"
                    value={notes[item.id] ?? ''}
                    onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                  />
                  <div className="flex flex-wrap gap-2">
                    {item.status === 'open' && (
                      <Button size="sm" variant="ghost" loading={updateMutation.isPending} onClick={() => updateMutation.mutate({ id: item.id, status: 'in-review' })}>
                        <Shield className="h-3.5 w-3.5" /> Start review
                      </Button>
                    )}
                    <Button size="sm" loading={updateMutation.isPending} onClick={() => updateMutation.mutate({ id: item.id, status: 'resolved', note: notes[item.id] ?? '' })}>
                      <Check className="h-3.5 w-3.5" /> Resolve
                    </Button>
                    <Button size="sm" variant="ghost" loading={updateMutation.isPending} onClick={() => updateMutation.mutate({ id: item.id, status: 'dismissed', note: notes[item.id] ?? '' })}>
                      <X className="h-3.5 w-3.5" /> Dismiss
                    </Button>
                  </div>
                </div>
              )}

              {(item.status === 'resolved' || item.status === 'dismissed') && (
                <div className="mt-4 border-t border-white/[0.08] pt-4">
                  <Button size="sm" variant="ghost" loading={updateMutation.isPending} onClick={() => updateMutation.mutate({ id: item.id, status: 'open' })}>
                    Reopen case
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Activity log                                                               */
/* -------------------------------------------------------------------------- */

function AuditScreen() {
  const { data: audit } = useQuery({ queryKey: queryKeys.adminAudit, queryFn: repository.getAdminAudit })

  return (
    <div className="space-y-6">
      <DemoNote>
        {modeNote(
          'The audit trail records local admin actions from this browser plus sample seed events. It is not an immutable server-side log.',
          'The audit trail is written by database triggers on admin mutations. Seeded events are sample data; the log has no client update or delete path.',
        )}
      </DemoNote>

      <div>
        <h2 className="font-display text-xl font-bold text-white">Activity log</h2>
        <p className="mt-1 text-xs text-white/45">
          {modeNote('Every local moderation and organiser action, newest first.', 'Every server-recorded moderation and organiser action, newest first.')}
        </p>
      </div>

      <div className="glass p-6">
        {audit?.length === 0 ? (
          <EmptyState title="No activity yet" description="Admin actions will appear here." icon={<ListChecks className="h-6 w-6" />} />
        ) : (
          <div className="space-y-0">
            {audit?.map((item, index) => (
              <div key={item.id} className="relative flex gap-4 pb-6 last:pb-0">
                {index < (audit?.length ?? 0) - 1 && <span className="absolute left-[9px] top-5 h-full w-px bg-white/[0.08]" />}
                <span className={cn(
                  'relative z-10 mt-1 h-4 w-4 shrink-0 rounded-full border-2 border-ink-900',
                  item.tone === 'volt' ? 'bg-volt' : item.tone === 'ember' ? 'bg-ember' : item.tone === 'aqua' ? 'bg-aqua' : item.tone === 'violet' ? 'bg-violet' : 'bg-white/30',
                )} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-white">{item.action}</p>
                    <span className="text-[10px] text-white/30">· {item.actor}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-white/55">{item.target}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-white/40">{item.detail}</p>
                  <p className="mt-1.5 flex items-center gap-1 text-[10px] text-white/30"><Clock3 className="h-2.5 w-2.5" />{formatDateTime(item.at)}</p>
                </div>
                <Gamepad2 className="hidden h-4 w-4 text-white/10 sm:block" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
