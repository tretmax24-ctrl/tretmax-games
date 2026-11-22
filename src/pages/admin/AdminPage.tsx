import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Clock3 } from 'lucide-react'
import { repository } from '@/data'
import { modeNote } from '@/lib/modeCopy'
import { queryKeys } from '@/lib/query'
import { formatDateTime } from '@/lib/utils'
import { AdminRail } from '@/components/admin/AdminRail'
import { Badge, Button } from '@/components/ui/primitives'
import { PageTransition } from '@/components/motion/Motion'
import { AuditScreen } from './AuditScreen'
import { DisputesScreen } from './DisputesScreen'
import { OverviewScreen } from './OverviewScreen'
import { RegistrationsScreen } from './RegistrationsScreen'
import { ResultsScreen } from './ResultsScreen'
import { TournamentsScreen } from './TournamentsScreen'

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
