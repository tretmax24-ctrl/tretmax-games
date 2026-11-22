import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Clock3, Gamepad2, ListChecks } from 'lucide-react'
import { repository } from '@/data'
import { deriveAdminAnalytics } from '@/lib/adminAnalytics'
import { modeNote } from '@/lib/modeCopy'
import { queryKeys } from '@/lib/query'
import { cn, formatDateTime } from '@/lib/utils'
import { AdminDistribution, AdminPanel, DemoNote, MetricText } from '@/components/admin/AdminPrimitives'
import { EmptyState } from '@/components/ui/primitives'

export function AuditScreen() {
  const { data: audit } = useQuery({ queryKey: queryKeys.adminAudit, queryFn: repository.getAdminAudit })
  const [actorFilter, setActorFilter] = useState('all')
  const [actionFilter, setActionFilter] = useState('all')

  const analytics = deriveAdminAnalytics({ audit })
  const actors = [...new Set((audit ?? []).map((item) => item.actor))].sort()
  const actions = [...new Set((audit ?? []).map((item) => item.action))].sort()
  const distribution = [...analytics.activitySummary].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
  const visible = (audit ?? []).filter(
    (item) => (actorFilter === 'all' || item.actor === actorFilter) && (actionFilter === 'all' || item.action === actionFilter),
  )

  return (
    <div className="space-y-6" data-admin-screen="audit">
      <DemoNote>
        {modeNote(
          'The audit trail records local admin actions from this browser plus sample seed events. It is not an immutable server-side log.',
          'The audit trail is written by database triggers on admin mutations. Seeded events are sample data; the log has no client update or delete path.',
        )}
      </DemoNote>

      <AdminPanel
        title="Activity log"
        subtitle={modeNote(
          'Every local moderation and organiser action, newest first.',
          'Every server-recorded moderation and organiser action, newest first.',
        )}
        action={
          <div className="flex flex-wrap gap-2">
            <label className="block">
              <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">Filter activity by actor</span>
              <select
                className="field min-w-[150px] py-1.5 text-[11px]"
                data-admin-filter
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
                className="field min-w-[170px] py-1.5 text-[11px]"
                data-admin-filter
                value={actionFilter}
                onChange={(event) => setActionFilter(event.target.value)}
              >
                <option value="all">All actions</option>
                {actions.map((action) => <option key={action} value={action}>{action}</option>)}
              </select>
            </label>
          </div>
        }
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
