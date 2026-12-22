import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bell,
  ChevronDown,
  CircleHelp,
  CircleUserRound,
  Gamepad2,
  LogOut,
  Menu,
  Search,
  Shield,
  ShieldCheck,
  Settings,
  Swords,
  Trophy,
  Wallet,
  X,
} from 'lucide-react'
import { isSupabaseMode, repository } from '@/data'
import { hasPermission, primaryRole, roleMeta } from '@/lib/rbac'
import { useAccess } from '@/lib/access'
import { queryKeys } from '@/lib/query'
import { cn, formatDateTime } from '@/lib/utils'
import { useAuth } from '@/store/useAuth'
import { Avatar, Badge, Button } from '@/components/ui/primitives'
import { notificationIcons } from '@/components/ui/notificationIcons'

const navItems = [
  { to: '/', label: 'Home', icon: Gamepad2 },
  { to: '/games', label: 'Games', icon: Swords },
  { to: '/tournaments', label: 'Tournaments', icon: Trophy },
  { to: '/leaderboards', label: 'Leaderboards', icon: ShieldCheck },
  { to: '/help', label: 'Help', icon: CircleHelp },
]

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
      <span className="grid h-9 w-9 place-items-center rounded-r4 border border-accent bg-accent text-accent-ink">
        <Swords className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="leading-tight">
        <span className="block font-display text-base font-semibold tracking-tight text-text">TRETMAX</span>{' '}
        <span className="block text-xs font-medium text-muted">Games</span>
      </span>
    </Link>
  )
}

function NotificationBell() {
  const [open, setOpen] = useState(false)
  const queryClient = useQueryClient()
  const { playerId } = useAuth()
  const { data } = useQuery({
    queryKey: queryKeys.notifications,
    queryFn: repository.getNotifications,
    enabled: Boolean(playerId),
    staleTime: 45_000,
  })
  const unread = data?.filter((item) => !item.read).length ?? 0
  useEscape(open, () => setOpen(false))

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'relative grid h-9 w-9 place-items-center rounded-md border border-line bg-surface-raised text-muted transition-opacity hover:text-text',
          open ? 'border-accent text-accent' : '',
        )}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="menu-panel absolute right-0 z-50 mt-3 w-[min(22rem,calc(100vw-2rem))] overflow-hidden border-line bg-elevated shadow-dialog" role="dialog" aria-label="Notifications">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-text">Notifications</span>
                {unread > 0 && <Badge tone="accent">{unread} new</Badge>}
              </div>
              <button
                className="rounded px-1.5 py-1 text-xs font-medium text-accent transition-opacity hover:opacity-80 disabled:opacity-40"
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
                <p className="px-4 py-10 text-center text-xs text-muted">You're all caught up.</p>
              )}
              {data?.slice(0, 5).map((item) => (
                <button
                  key={item.id}
                  onClick={async () => {
                    await repository.markNotificationRead(item.id)
                    queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
                  }}
                  className={cn(
                    'flex w-full gap-3 border-b border-line px-4 py-3 text-left transition-opacity hover:opacity-80',
                    !item.read && 'bg-surface-raised',
                  )}
                >
                  {(() => {
                    const Icon = notificationIcons[item.type]
                    return (
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded border border-line bg-surface text-muted">
                        <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </span>
                    )
                  })()}
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-xs font-semibold text-text">{item.title}</span>
                      {!item.read && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />}
                    </span>
                    <span className="mt-0.5 block line-clamp-2 text-[11px] leading-relaxed text-muted">{item.body}</span>
                    <span className="mt-1 block text-[10px] text-muted">{formatDateTime(item.createdAt)}</span>
                  </span>
                </button>
              ))}
            </div>
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="block px-4 py-3 text-center text-xs font-semibold text-accent transition-opacity hover:opacity-80"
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
  const { playerId, email, handle, signOut } = useAuth()
  const access = useAccess()
  const canViewAdmin = Boolean(playerId) && hasPermission(access, 'admin.view')
  const category = primaryRole(access)
  const meta = roleMeta[category]
  const [open, setOpen] = useState(false)
  const [menuError, setMenuError] = useState('')
  const navigate = useNavigate()
  useEscape(open, () => setOpen(false))
  const { data: currentPlayer } = useQuery({
    queryKey: queryKeys.player(playerId ?? 'anonymous'),
    queryFn: () => repository.getPlayer(playerId!),
    enabled: Boolean(playerId),
    staleTime: 60_000,
  })

  if (!playerId) {
    return (
      <Button size="sm" onClick={() => navigate('/auth')}>
        Sign in
      </Button>
    )
  }

  return (
    <div className="relative">
      <button
        className={cn(
          'flex items-center gap-2 rounded-md border border-line bg-surface-raised p-1 pr-2.5 transition-opacity',
          open ? 'border-accent' : 'hover:opacity-80',
        )}
        aria-label="Open account menu"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => {
          setMenuError('')
          setOpen((value) => !value)
        }}
      >
        <Avatar name={handle ?? email ?? 'Player'} avatarUrl={currentPlayer?.avatarUrl} size="sm" />
        <ChevronDown className={cn('h-3.5 w-3.5 text-muted', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="menu-panel absolute right-0 z-50 mt-3 w-60 overflow-hidden border-line bg-elevated p-2 shadow-dialog" role="menu">
            <div className="px-3 py-2">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-semibold text-text">@{handle}</p>
                <span data-role-label><Badge tone={meta.tone} dot>{meta.label}</Badge></span>
              </div>
              <p className="truncate text-xs text-muted">{email}</p>
              <p className="mt-1 text-xs text-muted">{meta.accessLevel} access</p>
            </div>
            <div className="my-1 divider-gradient" />
            {[
              { to: '/dashboard', label: 'Dashboard', icon: Gamepad2 },
              { to: '/profile', label: 'My profile', icon: CircleUserRound },
              { to: '/settings', label: 'Account settings', icon: Settings },
              { to: '/teams', label: 'My teams', icon: Swords },
              { to: '/notifications', label: 'Notifications', icon: Bell },
              { to: '/wallet', label: 'Wallet (demo)', icon: Wallet },
            ].map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                onClick={() => setOpen(false)}
                role="menuitem"
                className="flex items-center gap-2.5 rounded-md px-3 py-2 text-xs text-muted transition-opacity hover:text-text"
              >
                <Icon className="h-4 w-4 text-muted" aria-hidden="true" />
                {label}
              </Link>
            ))}
            <div className="my-1 divider-gradient" />
            {canViewAdmin && (
              <Link
                to="/admin/overview"
                onClick={() => setOpen(false)}
                role="menuitem"
                className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-xs text-info transition-opacity hover:opacity-80"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Admin dashboard
              </Link>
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
              className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-xs text-danger transition-opacity hover:opacity-80"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </button>
            {menuError && <p role="alert" className="px-3 pb-2 text-xs text-danger">{menuError}</p>}
          </div>
        </>
      )}
    </div>
  )
}

function Header() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const { playerId } = useAuth()
  const access = useAccess()
  const canViewAdmin = Boolean(playerId) && hasPermission(access, 'admin.view')

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  return (
    <header data-shell-header className="sticky top-0 z-50 border-b border-line bg-panel">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 pt-[env(safe-area-inset-top)] sm:px-6 lg:px-8">
        <Logo />
        <nav data-shell-nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
          {navItems.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'rounded-md px-3 py-2 text-sm font-normal transition-opacity',
                  isActive ? 'bg-accent-dim text-text' : 'text-muted hover:text-text',
                )
              }
            >
              {label}
            </NavLink>
          ))}
          {canViewAdmin && (
            <NavLink
              to="/admin/overview"
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-normal transition-opacity',
                  isActive ? 'bg-accent-dim text-text' : 'text-muted hover:text-text',
                )
              }
            >
              <Shield className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              Admin dashboard
            </NavLink>
          )}
        </nav>
        <div className="flex items-center gap-2">
          <Link
            to="/tournaments"
            className="hidden h-9 w-9 place-items-center rounded-md border border-line bg-surface-raised text-muted transition-opacity hover:text-text sm:grid"
            aria-label="Browse tournaments"
          >
            <Search className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>
          <NotificationBell />
          <UserMenu />
          <button
            onClick={() => setMobileOpen((value) => !value)}
            className={cn(
              'grid h-9 w-9 place-items-center rounded-md border border-line bg-surface-raised text-muted transition-opacity md:hidden',
              mobileOpen && 'border-accent text-accent',
            )}
            aria-label="Toggle navigation"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </div>
      {mobileOpen && (
        <nav data-mobile-nav className="overflow-hidden border-t border-line bg-panel md:hidden" aria-label="Mobile navigation">
          <div className="space-y-1 px-4 py-4">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-11 items-center gap-3 rounded-md px-4 py-3 text-sm font-normal transition-opacity',
                    isActive ? 'bg-accent-dim text-text' : 'text-muted hover:text-text',
                  )
                }
              >
                <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                {label}
              </NavLink>
            ))}
            <Link
              to="/dashboard"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-11 items-center gap-3 rounded-md px-4 py-3 text-sm font-normal text-muted transition-opacity hover:text-text"
            >
              <CircleUserRound className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              Dashboard
            </Link>
            {canViewAdmin && (
              <Link
                to="/admin/overview"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-11 items-center gap-3 rounded-md bg-accent-dim px-4 py-3 text-sm font-normal text-text"
              >
                <Shield className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                Admin dashboard
              </Link>
            )}
          </div>
        </nav>
      )}
    </header>
  )
}

const platformFooterLinks = [
  { label: 'Games', to: '/games' },
  { label: 'Tournaments', to: '/tournaments' },
  { label: 'Leaderboards', to: '/leaderboards' },
  { label: 'Dashboard', to: '/dashboard' },
]

function Footer() {
  const { playerId } = useAuth()
  const footerColumns = [
    { title: 'Platform', links: platformFooterLinks },
    {
      title: 'Account',
      links: [
        { label: 'Teams', to: '/teams' },
        { label: 'Notifications', to: '/notifications' },
        { label: 'Profile', to: '/profile' },
        playerId ? { label: 'Account settings', to: '/settings' } : { label: 'Sign in', to: '/auth' },
      ],
    },
  ]

  return (
    <footer className="mt-24 border-t border-line bg-canvas">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">
              Uganda's competitive gaming ecosystem. Built for players, teams and the tournaments that bring them together.
            </p>
          </div>
          {footerColumns.map((column) => (
            <div key={column.title}>
              <h2 className="mb-4 text-xs font-semibold text-text">{column.title}</h2>
              <ul className="space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link to={link.to} className="text-sm text-muted transition-opacity hover:text-text">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <h2 className="mb-4 text-xs font-semibold text-text">
              {isSupabaseMode ? 'Server workspace' : 'Local workspace'}
            </h2>
            <p className="text-sm leading-relaxed text-muted">
              {isSupabaseMode
                ? 'Accounts, registrations and competition records are server-backed. Payments are not active in this release.'
                : 'Competition records are stored in this browser. Connect Supabase to use a server-backed workspace.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge tone="accent" dot>{isSupabaseMode ? 'Supabase' : 'Offline'}</Badge>
            </div>
          </div>
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-line pt-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} TRETMAX GAMES. All rights reserved.</span>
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
