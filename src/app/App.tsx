import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { QueryClientProvider } from '@tanstack/react-query'
import { configurationError, repository } from '@/data'
import { queryClient } from '@/lib/query'
import { runLocalReminderTick } from '@/lib/reminders'
import { AppShell } from '@/components/layout/AppShell'
import { useAuth } from '@/store/useAuth'
import { RequireAuth } from './RequireAuth'
import { RequireAdmin } from './RequireAdmin'
import { ErrorBoundary } from './ErrorBoundary'

/* Route-level code splitting: each screen ships as its own chunk so the
   initial bundle does not carry charts, admin tables or detail-page logic. */
const LandingPage = lazy(() => import('@/pages/LandingPage').then((m) => ({ default: m.LandingPage })))
const GamesPage = lazy(() => import('@/pages/GamesPage').then((m) => ({ default: m.GamesPage })))
const GameDetailPage = lazy(() => import('@/pages/GamesPage').then((m) => ({ default: m.GameDetailPage })))
const TournamentsPage = lazy(() => import('@/pages/TournamentsPage').then((m) => ({ default: m.TournamentsPage })))
const TournamentDetailPage = lazy(() =>
  import('@/pages/TournamentsPage').then((m) => ({ default: m.TournamentDetailPage })),
)
const StandingsPage = lazy(() => import('@/pages/StandingsPage').then((m) => ({ default: m.StandingsPage })))
const LeaderboardsPage = lazy(() => import('@/pages/LeaderboardsPage').then((m) => ({ default: m.LeaderboardsPage })))
const DashboardPage = lazy(() => import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const ProfilePage = lazy(() => import('@/pages/ProfilePage').then((m) => ({ default: m.ProfilePage })))
const SettingsPage = lazy(() => import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const TeamsPage = lazy(() => import('@/pages/TeamsPage').then((m) => ({ default: m.TeamsPage })))
const NotificationsPage = lazy(() =>
  import('@/pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })),
)
const WalletPage = lazy(() => import('@/pages/WalletPage').then((m) => ({ default: m.WalletPage })))
const AuthPage = lazy(() => import('@/pages/AuthPage').then((m) => ({ default: m.AuthPage })))
const HelpPage = lazy(() => import('@/pages/HelpPage').then((m) => ({ default: m.HelpPage })))
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })))
const AdminPage = lazy(() => import('@/pages/admin/AdminPage').then((m) => ({ default: m.AdminPage })))

function ScrollToTop() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1))
      if (target) {
        target.scrollIntoView()
        return
      }
    }
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname, hash])
  return null
}

function AuthBootstrap() {
  const initialize = useAuth((state) => state.initialize)
  const playerId = useAuth((state) => state.playerId)
  useEffect(() => {
    void initialize()
  }, [initialize])

  useEffect(() => {
    if (!playerId) return
    /* One local-tab ticker only. Reminders fire while this tab stays open;
       server-side pg_cron/Edge scheduling is explicitly deferred. */
    const timer = window.setInterval(() => {
      void runLocalReminderTick(repository)
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [playerId])
  return null
}

function RouteFallback() {
  return (
    <div className="mx-auto flex max-w-7xl items-center justify-center px-4 py-24" role="status" aria-label="Loading page">
      <div className="flex flex-col items-center gap-4 rounded-r5 border border-line bg-panel p-8 shadow-panel ring-offset-canvas">
        <span className="h-9 w-9 animate-spin rounded-full border-2 border-accent/20 border-t-accent motion-reduce:animate-none" />
        <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">Loading</span>
      </div>
    </div>
  )
}

function AppRoutes() {
  const location = useLocation()
  return (
    <AppShell>
      <AuthBootstrap />
      <ScrollToTop />
      <Suspense fallback={<RouteFallback />}>
        <Routes location={location} key={location.pathname}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/games" element={<GamesPage />} />
          <Route path="/games/:gameId" element={<GameDetailPage />} />
          <Route path="/tournaments" element={<TournamentsPage />} />
          <Route path="/tournaments/:tournamentId" element={<TournamentDetailPage />} />
          <Route path="/standings/:snapshotId" element={<StandingsPage />} />
          <Route path="/leaderboards" element={<LeaderboardsPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="/dashboard" element={<RequireAuth><DashboardPage /></RequireAuth>} />
          <Route path="/profile" element={<RequireAuth><ProfilePage /></RequireAuth>} />
          <Route path="/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
          <Route path="/teams" element={<RequireAuth><TeamsPage /></RequireAuth>} />
          <Route path="/notifications" element={<RequireAuth><NotificationsPage /></RequireAuth>} />
          <Route path="/wallet" element={<RequireAuth><WalletPage /></RequireAuth>} />
          <Route path="/admin/*" element={<RequireAdmin><AdminPage /></RequireAdmin>} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </AppShell>
  )
}

export function App() {
  if (configurationError) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl items-center px-6" role="alert">
        <div className="w-full rounded-r5 border border-line bg-panel p-8 shadow-panel ring-offset-canvas">
          <h1 className="font-display text-2xl font-semibold text-text">Configuration required</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">{configurationError}</p>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Add the missing values to your environment and reload. The offline workspace is not used when Supabase mode is requested.
          </p>
        </div>
      </main>
    )
  }

  return (
    <QueryClientProvider client={queryClient}>
      {/* Entrance hooks, number updates and Framer Motion all follow the OS
          reduced-motion preference. */}
      <MotionConfig reducedMotion="user">
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <ErrorBoundary>
            <AppRoutes />
          </ErrorBoundary>
        </BrowserRouter>
      </MotionConfig>
    </QueryClientProvider>
  )
}
