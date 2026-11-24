import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Clock3, Download, Gamepad2, ListChecks } from 'lucide-react'
import { repository } from '@/data'
import { deriveAdminAnalytics } from '@/lib/adminAnalytics'
import { filterAudit } from '@/lib/auditExport'
import { modeNote } from '@/lib/modeCopy'
import { queryKeys } from '@/lib/query'
import { cn, formatDateTime } from '@/lib/utils'
import { AdminDistribution, AdminPanel, ControlNote, MetricText } from '@/components/admin/AdminPrimitives'
import { Button, EmptyState, ErrorState } from '@/components/ui/primitives'
import type { AuditFilter } from '@/types'

export function AuditScreen() {
  const { data: audit, isError, refetch } = useQuery({ queryKey: queryKeys.adminAudit, queryFn: repository.getAdminAudit })
  const [actorFilter, setActorFilter] = useState('all')
  const [actionFilter, setActionFilter] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [exportStatus, setExportStatus] = useState('')

  const exportFilter: AuditFilter = {
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(actorFilter === 'all' ? {} : { actor: actorFilter }),
    ...(actionFilter === 'all' ? {} : { action: actionFilter }),
  }
  const exportMutation = useMutation({
    mutationFn: ({ format }: { format: 'csv' | 'json' }) => repository.getAuditExport(exportFilter, format),
    onSuccess: (content, { format }) => {
      if (filterAudit(audit ?? [], exportFilter).length === 0) {
        setExportStatus('No entries match these filters')
        return
      }
      const url = URL.createObjectURL(new Blob([content], {
        type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json',
      }))
      const link = document.createElement('a')
      link.href = url
      link.download = `audit-${from || 'all'}-${to || 'all'}.${format}`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      setExportStatus('Export ready')
    },
    onError: (err: Error) => setExportStatus(err.message),
  })

  if (isError) {
    return (
      <div data-admin-screen="audit">
        <ErrorState message="Activity log could not be loaded." onRetry={() => void refetch()} />
      </div>
    )
  }

  const analytics = deriveAdminAnalytics({ audit })
  const actors = [...new Set((audit ?? []).map((item) => item.actor))].sort()
  const actions = [...new Set((audit ?? []).map((item) => item.action))].sort()
  const distribution = [...analytics.activitySummary].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
  const visible = (audit ?? []).filter(
    (item) => (actorFilter === 'all' || item.actor === actorFilter) && (actionFilter === 'all' || item.action === actionFilter),
  )

  return (
    <div className="space-y-6" data-admin-screen="audit">
      <ControlNote>
        {modeNote(
          'The activity log records operator actions in this local workspace.',
          'The activity log is written by database triggers on admin mutations.',
        )}
      </ControlNote>

      <AdminPanel
        title="Export audit"
        subtitle="Download the filtered, read-only trail. Audit entries cannot be edited."
        action={<Download aria-hidden="true" className="h-4 w-4 text-white/40" />}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">From</span>
            <input
              className="field mt-1"
              type="date"
              aria-label="From"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">To</span>
            <input
              className="field mt-1"
              type="date"
              aria-label="To"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">Filter activity by actor</span>
            <select
              className="field mt-1"
              data-admin-filter
              aria-label="Filter activity by actor"
              value={actorFilter}
              onChange={(event) => setActorFilter(event.target.value)}
            >
              <option value="all">All actors</option>
              {actors.map((actor) => <option key={actor} value={actor}>{actor}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">Filter activity by action</span>
            <select
              className="field mt-1"
              data-admin-filter
              aria-label="Filter activity by action"
              value={actionFilter}
              onChange={(event) => setActionFilter(event.target.value)}
            >
              <option value="all">All actions</option>
              {actions.map((action) => <option key={action} value={action}>{action}</option>)}
            </select>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button size="sm" loading={exportMutation.isPending} onClick={() => exportMutation.mutate({ format: 'csv' })}>
            Export CSV
          </Button>
          <Button size="sm" variant="secondary" loading={exportMutation.isPending} onClick={() => exportMutation.mutate({ format: 'json' })}>
            Export JSON
          </Button>
          <p data-testid="audit-export-status" role="status" aria-live="polite" className="text-xs text-white/50">
            {exportStatus}
          </p>
        </div>
      </AdminPanel>

      <AdminPanel
        title="Activity log"
        subtitle="Every recorded moderation and organiser action, newest first; shares the export filters above."
      >
        <div className="grid gap-6 xl:grid-cols-12">
          <div className="min-w-0 xl:col-span-9">
            {audit?.length === 0 ? (
              <EmptyState title="No activity yet" description="Admin actions will appear here." icon={<ListChecks className="h-6 w-6" />} />
            ) : visible.length === 0 ? (
              <EmptyState title="No matching activity" description="Try another actor or action filter." icon={<ListChecks className="h-6 w-6" />} />
            ) : (
              <div className="space-y-0">
                {visible.map((item, index) => (
                  <div key={item.id} data-admin-audit-entry className="relative flex gap-4 pb-6 last:pb-0">
                    {index < visible.length - 1 && <span aria-hidden="true" className="absolute left-[9px] top-5 h-full w-px bg-white/[0.08]" />}
                    <span
                      aria-hidden="true"
                      className={cn(
                        'relative z-10 mt-1 h-4 w-4 shrink-0 rounded-full border-2 border-ink-900',
                        item.tone === 'volt' ? 'bg-volt' : item.tone === 'ember' ? 'bg-ember' : item.tone === 'aqua' ? 'bg-aqua' : item.tone === 'violet' ? 'bg-violet' : 'bg-white/30',
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-white">{item.action}</p>
                        <span className="text-[10px] text-white/30">· {item.actor}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-white/55">{item.target}</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-white/40">{item.detail}</p>
                      <p className="mt-1.5 flex items-center gap-1 text-[10px] text-white/30">
                        <Clock3 aria-hidden="true" className="h-2.5 w-2.5" />{formatDateTime(item.at)}
                      </p>
                    </div>
                    <Gamepad2 aria-hidden="true" className="hidden h-4 w-4 text-white/10 sm:block" />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="xl:col-span-3 xl:border-l xl:border-white/[0.08] xl:pl-6">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h3 className="font-display text-sm font-semibold text-white">Event types</h3>
              <MetricText className="text-[10px] text-white/40">{distribution.length} kinds</MetricText>
            </div>
            <AdminDistribution data={distribution} tone="aqua" emptyLabel="No activity yet" />
          </div>
        </div>
      </AdminPanel>
    </div>
  )
}
