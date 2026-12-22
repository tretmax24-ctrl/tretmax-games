import { NavLink } from 'react-router-dom'
import {
  Activity,
  ClipboardCheck,
  FileCheck2,
  Flag,
  Settings2,
  ListChecks,
  Radio,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
  Wallet,
  Newspaper,
} from 'lucide-react'
import { isSupabaseMode } from '@/data'
import type { AdminModule } from '@/lib/rbac'
import { cn } from '@/lib/utils'

export const adminModules = [
  { to: 'overview', label: 'Overview', icon: Activity },
  { to: 'tournaments', label: 'Tournaments', icon: Trophy },
  { to: 'players', label: 'Players', icon: Users },
  { to: 'matches', label: 'Matches', icon: Swords },
  { to: 'finance', label: 'Finance', icon: Wallet },
  { to: 'content', label: 'Content', icon: Newspaper },
  { to: 'staff', label: 'Staff', icon: ShieldCheck },
  { to: 'settings', label: 'Settings', icon: Settings2 },
] as const

/** Legacy operations screens remain reachable from the owner's rail. */
export const legacyAdminTabs = [
  { to: 'registrations', label: 'Registrations', icon: ClipboardCheck },
  { to: 'results', label: 'Result review', icon: FileCheck2 },
  { to: 'disputes', label: 'Disputes', icon: Flag },
  { to: 'audit', label: 'Activity log', icon: ListChecks },
  { to: 'approvals', label: 'Owner approvals', icon: ShieldCheck },
] as const

export const adminTabs = [...adminModules, ...legacyAdminTabs]

type RailItem = { to: string; label: string; icon: typeof Activity }

function RailLinks({ items }: { items: readonly RailItem[] }) {
  return (
    <>
      {items.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={`/admin/${to}`}
          className={({ isActive }) =>
            cn(
              'relative flex shrink-0 items-center gap-2 rounded-r4 border border-line px-3.5 py-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas',
              isActive
                ? 'bg-elevated text-text'
                : 'bg-surface text-muted hover:bg-elevated hover:text-text',
            )
          }
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3 bottom-0 h-px bg-muted lg:inset-y-2 lg:bottom-auto lg:left-0 lg:right-auto lg:h-auto lg:w-0.5"
                />
              )}
              <Icon aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </>
  )
}

export function AdminRail({
  className,
  visibleModules,
  showLegacy = true,
}: {
  className?: string
  visibleModules?: AdminModule[]
  showLegacy?: boolean
}) {
  const modules = visibleModules
    ? adminModules.filter((module) => visibleModules.includes(module.to))
    : adminModules

  return (
    <nav
      data-admin-rail
      aria-label="Admin sections"
      className={cn(
        'relative z-10 flex w-full shrink-0 gap-1 overflow-x-auto border-b border-line bg-surface px-3 py-2 shadow-panel',
        'lg:sticky lg:top-0 lg:h-screen lg:w-56 lg:flex-col lg:overflow-visible lg:border-b-0 lg:border-r lg:px-3 lg:py-6',
        className,
      )}
    >
      <div className="mb-7 hidden px-2 lg:block">
        <p className="flex items-center gap-2 font-display text-[11px] font-bold text-muted">
          <Radio aria-hidden="true" className="h-3.5 w-3.5" />
          Tretmax Ops
        </p>
        <p className="mt-1.5 text-[11px] text-muted">Competition control</p>
      </div>
      <RailLinks items={modules} />
      {showLegacy && (
        <div data-admin-legacy className="flex shrink-0 gap-1 border-l border-line pl-1 lg:mt-3 lg:flex-col lg:border-l-0 lg:border-t lg:pl-0 lg:pt-3">
          <RailLinks items={legacyAdminTabs} />
        </div>
      )}
      <p className="mt-auto hidden px-2 text-[10px] leading-relaxed text-muted lg:block">
        {isSupabaseMode ? 'Operations console · Supabase' : 'Operations console · local data'}
      </p>
    </nav>
  )
}
