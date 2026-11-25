import { lazy, Suspense } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Clock3 } from 'lucide-react'
import { isSupabaseMode, repository } from '@/data'
import { useAccess } from '@/lib/access'
import { queryKeys } from '@/lib/query'
import { adminModulesFor, primaryRole, roleMeta, type AdminModule } from '@/lib/rbac'
import { formatDateTime } from '@/lib/utils'
import { AdminRail } from '@/components/admin/AdminRail'
import { Badge, Button, ErrorState } from '@/components/ui/primitives'
import { PageTransition } from '@/components/motion/Motion'
const ApprovalsScreen = lazy(() => import('./ApprovalsScreen').then((m) => ({ default: m.ApprovalsScreen })))
const AuditScreen = lazy(() => import('./AuditScreen').then((m) => ({ default: m.AuditScreen })))
const ContentScreen = lazy(() => import('./ContentScreen').then((m) => ({ default: m.ContentScreen })))
const DisputesScreen = lazy(() => import('./DisputesScreen').then((m) => ({ default: m.DisputesScreen })))
const FinanceScreen = lazy(() => import('./FinanceScreen').then((m) => ({ default: m.FinanceScreen })))
const MatchesScreen = lazy(() => import('./MatchesScreen').then((m) => ({ default: m.MatchesScreen })))
const OverviewScreen = lazy(() => import('./OverviewScreen').then((m) => ({ default: m.OverviewScreen })))
const PlayersScreen = lazy(() => import('./PlayersScreen').then((m) => ({ default: m.PlayersScreen })))
const RegistrationsScreen = lazy(() => import('./RegistrationsScreen').then((m) => ({ default: m.RegistrationsScreen })))
const ResultsScreen = lazy(() => import('./ResultsScreen').then((m) => ({ default: m.ResultsScreen })))
const SettingsScreen = lazy(() => import('./SettingsScreen').then((m) => ({ default: m.SettingsScreen })))
const StaffScreen = lazy(() => import('./StaffScreen').then((m) => ({ default: m.StaffScreen })))
const TournamentsScreen = lazy(() => import('./TournamentsScreen').then((m) => ({ default: m.TournamentsScreen })))

/** Shared Suspense fallback while a lazily loaded admin module resolves. */
function ModuleFallback() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-24 text-center text-sm text-muted" role="status">
      Loading module
    </div>
  )
}

/** Direct URLs are gated with the same permissions that hide the rail links. */
function ModuleRoute({
  module,
  modules,
  children,
}: {
  module: AdminModule
  modules: AdminModule[]
  children: React.ReactNode
}) {
  return modules.includes(module) ? <>{children}</> : <Navigate to="/admin/overview" replace />
}

/** Legacy tools stay owner-only even when a direct URL is used. */
function OwnerRoute({ owner, children }: { owner: boolean; children: React.ReactNode }) {
  return owner ? <>{children}</> : <Navigate to="/admin/overview" replace />
}

export function AdminPage() {
  const { data: metrics, dataUpdatedAt, isError, refetch } = useQuery({ queryKey: queryKeys.adminMetrics, queryFn: repository.getAdminMetrics })
  const access = useAccess()
  if (access.loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center text-sm text-muted" role="status">
        Checking your access…
      </div>
    )
  }
  if (isError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24">
        <ErrorState message="Admin metrics could not be loaded." onRetry={() => void refetch()} />
      </div>
    )
  }
  const modules = adminModulesFor(access)
  const role = roleMeta[primaryRole(access)]
  const isOwner = modules.length === 8
  const refreshedAt = metrics
    ? `Updated ${formatDateTime(new Date(dataUpdatedAt).toISOString())}`
    : 'Waiting for data'

  return (
    <PageTransition>
      <div className="flex min-h-screen flex-col bg-surface lg:flex-row">
        <AdminRail visibleModules={modules} showLegacy={isOwner} />
        <div className="min-w-0 flex-1 px-4 pb-12 pt-6 sm:px-6 lg:px-8 lg:pt-8">
          <header className="mb-7 rounded-r5 border border-line bg-panel p-5 shadow-panel">
            <div className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <Badge tone="violet" dot>Command center</Badge>
                  <Badge tone={role.tone}>{role.shortLabel}</Badge>
                  <Badge tone="neutral">{isSupabaseMode ? 'Supabase workspace' : 'Local workspace'}</Badge>
                </div>
                <h1 className="font-display text-3xl font-bold tracking-tight text-text sm:text-4xl">
                  Operations overview
                </h1>
                <p className="mt-2 max-w-2xl text-xs leading-relaxed text-muted">
                  {isSupabaseMode
                    ? 'Monitor tournaments, confirm registrations, review submitted results and triage disputes. Every action is written to Supabase with a server-side audit trail.'
                    : 'Monitor tournaments, confirm registrations, review submitted results and triage disputes. Every action is stored in this browser workspace.'}
                </p>
                <p data-admin-refreshed-at className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  <Clock3 aria-hidden="true" className="h-3 w-3" />
                  {refreshedAt}
                </p>
              </div>
              <Link to="/dashboard">
                <Button variant="ghost" size="sm">Back to player view <ArrowRight aria-hidden="true" className="h-4 w-4" /></Button>
              </Link>
            </div>
          </header>

          <Suspense fallback={<ModuleFallback />}>
            <Routes>
              <Route index element={<Navigate to="/admin/overview" replace />} />
              <Route path="overview" element={<ModuleRoute module="overview" modules={modules}><OverviewScreen /></ModuleRoute>} />
              <Route path="tournaments" element={<ModuleRoute module="tournaments" modules={modules}><TournamentsScreen /></ModuleRoute>} />
              <Route path="players" element={<ModuleRoute module="players" modules={modules}><PlayersScreen /></ModuleRoute>} />
              <Route path="matches" element={<ModuleRoute module="matches" modules={modules}><MatchesScreen /></ModuleRoute>} />
              <Route path="finance" element={<ModuleRoute module="finance" modules={modules}><FinanceScreen /></ModuleRoute>} />
              <Route path="content" element={<ModuleRoute module="content" modules={modules}><ContentScreen /></ModuleRoute>} />
              <Route path="staff" element={<ModuleRoute module="staff" modules={modules}><StaffScreen /></ModuleRoute>} />
              <Route path="settings" element={<ModuleRoute module="settings" modules={modules}><SettingsScreen /></ModuleRoute>} />
              <Route path="registrations" element={<OwnerRoute owner={isOwner}><RegistrationsScreen /></OwnerRoute>} />
              <Route path="results" element={<OwnerRoute owner={isOwner}><ResultsScreen /></OwnerRoute>} />
              <Route path="disputes" element={<OwnerRoute owner={isOwner}><DisputesScreen /></OwnerRoute>} />
              <Route path="audit" element={<OwnerRoute owner={isOwner}><AuditScreen /></OwnerRoute>} />
              <Route path="approvals" element={<OwnerRoute owner={isOwner}><ApprovalsScreen /></OwnerRoute>} />
              <Route path="*" element={<Navigate to="/admin/overview" replace />} />
            </Routes>
          </Suspense>
        </div>
      </div>
    </PageTransition>
  )
}
