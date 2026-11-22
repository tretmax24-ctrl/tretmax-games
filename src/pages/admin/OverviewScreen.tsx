import { useQuery } from '@tanstack/react-query'
import {
  ActivityStream,
  FunnelPanel,
  GameMix,
  KpiStrip,
  PriorityQueue,
  PulseChart,
  ReviewLoadPanel,
  StatusMix,
} from '@/components/admin/AnalyticsPanels'
import { AdminPanel, DemoNote } from '@/components/admin/AdminPrimitives'
import { repository } from '@/data'
import { deriveAdminAnalytics } from '@/lib/adminAnalytics'
import { modeNote } from '@/lib/modeCopy'
import { queryKeys } from '@/lib/query'

export function OverviewScreen() {
  const metrics = useQuery({ queryKey: queryKeys.adminMetrics, queryFn: repository.getAdminMetrics })
  const trend = useQuery({ queryKey: queryKeys.adminTrend, queryFn: repository.getAdminTrend })
  const audit = useQuery({ queryKey: queryKeys.adminAudit, queryFn: repository.getAdminAudit })
  const submissions = useQuery({ queryKey: queryKeys.submissions, queryFn: repository.getResultSubmissions })
  const disputes = useQuery({ queryKey: queryKeys.disputes, queryFn: repository.getDisputes })
  const tournaments = useQuery({ queryKey: queryKeys.tournaments({}), queryFn: () => repository.getTournaments() })

  const loading =
    metrics.isPending ||
    trend.isPending ||
    audit.isPending ||
    submissions.isPending ||
    disputes.isPending ||
    tournaments.isPending

  const analytics = deriveAdminAnalytics({
    metrics: metrics.data,
    trend: trend.data,
    tournaments: tournaments.data,
    submissions: submissions.data,
    disputes: disputes.data,
    audit: audit.data,
  })

  return (
    <div className="space-y-5">
      <DemoNote>
        {modeNote(
          'Operational counters combine sample fixtures with your local demo actions. They are not live platform statistics.',
          'Operational counters are computed from Supabase rows. Seeded content is sample data; no payments are processed.',
        )}
      </DemoNote>

      <KpiStrip kpis={analytics.kpis} loading={loading} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <AdminPanel
          data-admin-panel="pulse"
          title="Activity pulse"
          subtitle="Registrations, submissions and disputes from the same seven-day series"
          span="lg:col-span-8"
          className="border-t-champagne/50"
        >
          <PulseChart trend={trend.data ?? []} summary={analytics.trendSummary} loading={loading} />
        </AdminPanel>

        <AdminPanel
          data-admin-panel="status-mix"
          title="Status mix"
          subtitle="Tournament stages in the current catalogue"
          span="lg:col-span-4"
        >
          <StatusMix data={analytics.statusMix} loading={loading} />
        </AdminPanel>

        <AdminPanel
          data-admin-panel="game-mix"
          title="Game distribution"
          subtitle="Events by title"
          span="lg:col-span-4"
        >
          <GameMix data={analytics.gameMix} loading={loading} />
        </AdminPanel>

        <AdminPanel
          data-admin-panel="funnel"
          title="Registration funnel"
          subtitle="Unique players across the catalogue"
          span="lg:col-span-4"
        >
          <FunnelPanel stages={analytics.funnel} loading={loading} />
        </AdminPanel>

        <AdminPanel
          data-admin-panel="review-load"
          title="Review load & SLA"
          subtitle="What the queues need right now"
          span="lg:col-span-4"
        >
          <ReviewLoadPanel reviewLoad={analytics.reviewLoad} metrics={metrics.data} loading={loading} />
        </AdminPanel>

        <AdminPanel
          data-admin-panel="priority-queue"
          title="Priority queue"
          subtitle="Disputes first, then pending results"
          span="lg:col-span-12"
        >
          <PriorityQueue items={analytics.priorityQueue} loading={loading} />
        </AdminPanel>

        <AdminPanel
          data-admin-panel="activity-stream"
          title="Activity stream"
          subtitle="Latest administrative events"
          span="lg:col-span-12"
        >
          <ActivityStream audit={audit.data ?? []} summary={analytics.activitySummary} loading={loading} />
        </AdminPanel>
      </div>
    </div>
  )
}
