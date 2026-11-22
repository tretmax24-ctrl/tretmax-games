import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  Bell,
  ChevronDown,
  CircleUserRound,
  Gamepad2,
  Info,
  LogOut,
  Menu,
  Search,
  Shield,
  ShieldCheck,
  Swords,
  Trophy,
  X,
} from 'lucide-react'
import { isSupabaseMode, repository } from '@/data'
import { hasPermission, primaryRole, roleMeta, type RoleCategory } from '@/lib/rbac'
import { useAccess } from '@/lib/access'
import { modeNote } from '@/lib/modeCopy'
import { queryKeys } from '@/lib/query'
import { cn, formatDateTime } from '@/lib/utils'
import { useAuth } from '@/store/useAuth'
import { Avatar, Badge, Button } from '@/components/ui/primitives'
import { LivePulse } from '@/components/motion/Motion'
import type { AppNotification } from '@/types'

const navItems = [
  { to: '/', label: 'Home', icon: Gamepad2 },
  { to: '/games', label: 'Games', icon: Swords },
  { to: '/tournaments', label: 'Tournaments', icon: Trophy },
  { to: '/leaderboards', label: 'Leaderboards', icon: ShieldCheck },
]

const notificationIcon: Record<AppNotification['type'], string> = {
  tournament: '🏆',
  registration: '✅',
  match: '🎯',
  checkin: '⏰',
  bracket: '🌳',
  result: '📊',
  team: '👥',
  announcement: '📣',
}

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, onClose])
}

function Logo() {
  return (
    <Link to="/" className="group flex items-center gap-2.5" aria-label="TRETMAX Games home">
      <span className="relative grid h-9 w-9 place-items-center overflow-hidden rounded-xl bg-aurora text-ink-950 shadow-glow ring-1 ring-white/20 transition duration-300 group-hover:shadow-glow-aqua">
        <Swords className="relative h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
        <span className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/40 to-transparent opacity-0 transition duration-500 group-hover:opacity-100" aria-hidden="true" />
      </span>
      <span className="leading-none">
        <span className="block font-display text-lg font-bold tracking-tight gradient-text">TRETMAX</span>{' '}
        <span className="block text-[9px] font-bold uppercase tracking-[0.35em] text-white/50">Games</span>
      </span>
    </Link>
  )
}

function DemoBanner() {
  const [visible, setVisible] = useState(true)
  if (!visible) return null
  return (
    <div
      role="region"
      aria-label="Demo notice"
      className="relative z-[60] flex flex-wrap items-center justify-center gap-x-2 gap-y-1 bg-[linear-gradient(90deg,rgba(255,94,58,0.18),rgba(255,46,126,0.18),rgba(139,92,246,0.18))] px-4 py-1.5 text-center text-[11px] font-medium text-white/75 backdrop-blur-sm"
    >
      <Info className="h-3.5 w-3.5 text-ember" aria-hidden="true" />
      <span className="rounded-full border border-ember/30 bg-ember/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-ember">
        {modeNote('Local demo', 'Supabase demo')}
      </span>
      <span>{modeNote(
        'Sample data · no live payments or server-backed accounts.',
        'Seeded sample data · real Supabase rows, no live payments.',
      )}</span>
      <button
        onClick={() => setVisible(false)}
        className="ml-1 rounded-md p-1 text-white/45 transition hover:bg-white/10 hover:text-white"
        aria-label="Dismiss notice"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  )
}

function NotificationBell() {
  const [open, setOpen] = useState(false)
  const queryClient = useQueryClient()
  const { data } = useQuery({ queryKey: queryKeys.notifications, queryFn: repository.getNotifications })
  const unread = data?.filter((item) => !item.read).length ?? 0
  useEscape(open, () => setOpen(false))

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'relative grid h-10 w-10 place-items-center rounded-xl border bg-white/5 text-white/70 transition hover:border-volt/40 hover:text-volt',
          open ? 'border-volt/40 text-volt' : 'border-white/10',
        )}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-sunset px-1 text-[9px] font-bold text-white shadow-glow-ember">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="menu-panel gradient-border-soft absolute right-0 z-50 mt-3 w-[min(22rem,calc(100vw-2rem))] overflow-hidden shadow-panel" role="dialog" aria-label="Notifications">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-semibold text-white">Notifications</span>
                {unread > 0 && <Badge tone="volt">{unread} new</Badge>}
              </div>
              <button
                className="rounded-md px-1.5 py-1 text-[11px] font-medium text-volt/80 transition hover:bg-volt/10 hover:text-volt disabled:opacity-40"
                disabled={unread === 0}
                onClick={async () => {
                  await repository.markAllNotificationsRead()
                  queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
                }}
              >
                Mark all read
              </button>
            </div>
            <div className="max-h-[22rem] overflow-y-auto">
              {data?.length === 0 && (
                <p className="px-4 py-10 text-center text-xs text-white/55">You're all caught up.</p>
              )}
              {data?.slice(0, 5).map((item) => (
                <button
                  key={item.id}
                  onClick={async () => {
                    await repository.markNotificationRead(item.id)
                    queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
                  }}
                  className={cn(
                    'flex w-full gap-3 border-b border-white/5 px-4 py-3 text-left transition hover:bg-white/[0.06]',
                    !item.read && 'bg-volt/[0.05]',
                  )}
                >
                  <span className="text-lg">{notificationIcon[item.type]}</span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-xs font-semibold text-white">{item.title}</span>
                      {!item.read && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-volt shadow-[0_0_8px_currentColor]" />}
                    </span>
                    <span className="mt-0.5 block line-clamp-2 text-[11px] leading-relaxed text-white/60">{item.body}</span>
                    <span className="mt-1 block text-[10px] text-white/45">{formatDateTime(item.createdAt)}</span>
                  </span>
                </button>
              ))}
            </div>
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="block px-4 py-3 text-center text-xs font-semibold text-volt/85 transition hover:bg-white/5 hover:text-volt"
            >
              View all notifications
            </Link>
          </div>
        </>
      )}
    </div>
  )
}

function UserMenu() {
  const { playerId, email, handle, role, demoRole, setDemoRole, signOut, signInAsDemoAdmin, switchRole } = useAuth()
  const access = useAccess()
  const category = primaryRole(access)
  const meta = roleMeta[category]
  const canPreview = !isSupabaseMode && (role === 'admin' || role === 'owner')
  const [open, setOpen] = useState(false)
  const [menuError, setMenuError] = useState('')
  const navigate = useNavigate()
  useEscape(open, () => setOpen(false))

  if (!playerId) {
    return (
      <Button size="sm" onClick={() => navigate('/auth')}>
        Sign in
      </Button>
    )
  }

  const avatarGradient = role === 'admin' ? 'linear-gradient(135deg,#8B5CF6,#35E0FF)' : 'linear-gradient(135deg,#C6FF4A,#35E0FF)'

  return (
    <div className="relative">
      <button
        className={cn(
          'flex items-center gap-2 rounded-xl border bg-white/5 p-1 pr-2.5 transition',
          open ? 'border-volt/40' : 'border-white/10 hover:border-volt/40',
        )}
        aria-label="Open account menu"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => {
          setMenuError('')
          setOpen((value) => !value)
        }}
      >
        <Avatar name={handle ?? email ?? 'Player'} gradient={avatarGradient} size="sm" />
        <ChevronDown className={cn('h-3.5 w-3.5 text-white/50 transition', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="menu-panel gradient-border-soft absolute right-0 z-50 mt-3 w-60 overflow-hidden p-2 shadow-panel" role="menu">
            <div className="px-3 py-2">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-semibold text-white">@{handle}</p>
                <span data-role-label><Badge tone={meta.tone} dot>{meta.label}</Badge></span>
              </div>
              <p className="truncate text-[11px] text-white/50">{email}</p>
              <p className="mt-1 text-[10px] uppercase tracking-wider text-white/40">{meta.accessLevel} access</p>
              {canPreview && (
                <label className="mt-3 block">
                  <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">Preview role</span>
                  <select
                    className="field py-1.5 text-[11px]"
                    aria-label="Preview role"
                    value={demoRole}
                    onChange={(event) => setDemoRole(event.target.value as RoleCategory)}
                  >
                    {(Object.keys(roleMeta) as RoleCategory[]).map((value) => (
                      <option key={value} value={value}>{roleMeta[value].label}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="my-1 divider-gradient" />
            {[
              { to: '/dashboard', label: 'Dashboard', icon: Gamepad2 },
              { to: '/profile', label: 'My profile', icon: CircleUserRound },
              { to: '/teams', label: 'My teams', icon: Swords },
              { to: '/notifications', label: 'Notifications', icon: Bell },
            ].map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                onClick={() => setOpen(false)}
                role="menuitem"
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-white/70 transition hover:bg-white/[0.07] hover:text-white"
              >
                <Icon className="h-4 w-4 text-white/40" aria-hidden="true" />
                {label}
              </Link>
            ))}
            <div className="my-1 divider-gradient" />
            {(role === 'admin' || role === 'owner') && !isSupabaseMode && (
              <button
                onClick={() => {
                  switchRole('player')
                  setOpen(false)
                  navigate('/dashboard')
                }}
                role="menuitem"
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-aqua transition hover:bg-aqua/10"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Back to player view
              </button>
            )}
            {(role === 'admin' || role === 'owner') && isSupabaseMode && (
              <Link
                to="/admin/overview"
                onClick={() => setOpen(false)}
                role="menuitem"
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-aqua transition hover:bg-aqua/10"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Admin console
              </Link>
            )}
            {role === 'player' && !isSupabaseMode && (
              <button
                onClick={() => {
                  void signInAsDemoAdmin()
                    .then(() => {
                      setOpen(false)
                      navigate('/admin/overview')
                    })
                    .catch((caught: unknown) => {
                      setMenuError(caught instanceof Error ? caught.message : 'Could not open the demo command center.')
                    })
                }}
                role="menuitem"
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-violet transition hover:bg-violet/10"
              >
                <Shield className="h-4 w-4" aria-hidden="true" />
                Demo command center
              </button>
            )}
            <div className="my-1 divider-gradient" />
            <button
              onClick={() => {
                void signOut()
                  .then(() => {
                    setOpen(false)
                    navigate('/')
                  })
                  .catch((caught: unknown) => {
                    setMenuError(caught instanceof Error ? caught.message : 'Could not sign out. Please try again.')
                  })
              }}
              role="menuitem"
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-ember transition hover:bg-ember/10"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </button>
            {menuError && <p role="alert" className="px-3 pb-2 text-[11px] text-ember">{menuError}</p>}
          </div>
        </>
      )}
    </div>
  )
}

function Header() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const access = useAccess()
  const canViewAdmin = hasPermission(access, 'admin.view')

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-ink-950/85 backdrop-blur-xl">
      <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-volt/25 to-transparent" aria-hidden="true" />
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 pt-[env(safe-area-inset-top)] sm:px-6 lg:px-8">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
          {navItems.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'relative rounded-lg px-3.5 py-2 text-sm font-medium transition',
                  isActive ? 'text-white' : 'text-white/60 hover:text-white',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {label}
                  {isActive && (
                    <motion.span
                      layoutId="nav-active"
                      className="absolute inset-x-2 -bottom-[17px] h-0.5 rounded-full bg-aurora shadow-glow"
                    />
                  )}
                </>
              )}
            </NavLink>
          ))}
          {canViewAdmin && (
            <NavLink
              to="/admin/overview"
              className={({ isActive }) =>
                cn(
                  'relative flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition',
                  isActive ? 'bg-violet/15 text-violet' : 'text-violet/75 hover:bg-violet/10 hover:text-violet',
                )
              }
            >
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              Command center
            </NavLink>
          )}
        </nav>
        <div className="flex items-center gap-2">
          <Link
            to="/tournaments"
            className="hidden h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/5 text-white/55 transition hover:border-volt/40 hover:text-volt sm:grid"
            aria-label="Browse tournaments"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </Link>
          <NotificationBell />
          <UserMenu />
          <button
            onClick={() => setMobileOpen((value) => !value)}
            className={cn(
              'grid h-10 w-10 place-items-center rounded-xl border bg-white/5 text-white/75 transition md:hidden',
              mobileOpen ? 'border-volt/40 text-volt' : 'border-white/10',
            )}
            aria-label="Toggle navigation"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </div>
      {mobileOpen && (
        <nav className="overflow-hidden border-t border-white/[0.08] bg-ink-900/95 md:hidden" aria-label="Mobile navigation">
          <div className="space-y-1 px-4 py-4">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition',
                    isActive ? 'bg-volt/10 text-volt' : 'text-white/65 hover:bg-white/5 hover:text-white',
                  )
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
            <Link
              to="/dashboard"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-white/65 transition hover:bg-white/5 hover:text-white"
            >
              <CircleUserRound className="h-4 w-4" aria-hidden="true" />
              Dashboard
            </Link>
            {canViewAdmin && (
              <Link
                to="/admin/overview"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-xl bg-violet/10 px-4 py-3 text-sm font-medium text-violet"
              >
                <Shield className="h-4 w-4" aria-hidden="true" />
                Command center
              </Link>
            )}
          </div>
        </nav>
      )}
    </header>
  )
}

const footerColumns = [
  {
    title: 'Platform',
    links: [
      { label: 'Games', to: '/games' },
      { label: 'Tournaments', to: '/tournaments' },
      { label: 'Leaderboards', to: '/leaderboards' },
      { label: 'Dashboard', to: '/dashboard' },
    ],
  },
  {
    title: 'Account',
    links: [
      { label: 'Teams', to: '/teams' },
      { label: 'Notifications', to: '/notifications' },
      { label: 'Profile', to: '/profile' },
      { label: 'Sign in', to: '/auth' },
    ],
  },
]

function Footer() {
  return (
    <footer className="relative mt-24 border-t border-white/[0.08] bg-ink-950">
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-violet/25 to-transparent" aria-hidden="true" />
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/60">
              Uganda's competitive gaming ecosystem. Built for players, teams and the tournaments that bring them together.
            </p>
            <div className="mt-5 flex items-center gap-2">
              <span aria-hidden="true"><LivePulse /></span>
              <span className="text-xs text-white/55">Platform online · Season 3</span>
            </div>
          </div>
          {footerColumns.map((column) => (
            <div key={column.title}>
              <h2 className="mb-4 text-xs font-bold uppercase tracking-[0.18em] text-white/70">{column.title}</h2>
              <ul className="space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link to={link.to} className="text-sm text-white/55 transition hover:text-volt">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <h2 className="mb-4 text-xs font-bold uppercase tracking-[0.18em] text-white/70">
              {modeNote('Demo build', 'Supabase dev build')}
            </h2>
            <p className="text-sm leading-relaxed text-white/55">
              {modeNote(
                'Local preview with sample data. Payments, accounts and moderation are not connected to a server.',
                'Seeded sample data in Supabase. Accounts, registrations and moderation are server-backed; payments are not active.',
              )}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge tone="volt" dot>{modeNote('Local demo', 'Supabase dev')}</Badge>
              <Badge tone="neutral">v0.1</Badge>
            </div>
          </div>
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-white/[0.08] pt-6 text-xs text-white/45 sm:flex-row sm:items-center sm:justify-between">
          <span>© 2026 TRETMAX GAMES. All rights reserved.</span>
          <span>Built for the next generation of African esports.</span>
        </div>
      </div>
    </footer>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="aurora-mesh flex min-h-screen flex-col">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <DemoBanner />
      <Header />
      <div className="divider-gradient" aria-hidden="true" />
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none pb-[env(safe-area-inset-bottom)]">
        {children}
      </main>
      <div className="divider-gradient" aria-hidden="true" />
      <Footer />
    </div>
  )
}
