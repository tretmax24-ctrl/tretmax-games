import { NavLink } from 'react-router-dom'
import { Activity, FileCheck2, Flag, ListChecks, Radio, Trophy, Users } from 'lucide-react'
import { cn } from '@/lib/utils'

export const adminTabs = [
  { to: 'overview', label: 'Overview', icon: Activity },
  { to: 'tournaments', label: 'Tournaments', icon: Trophy },
  { to: 'registrations', label: 'Registrations', icon: Users },
  { to: 'results', label: 'Result review', icon: FileCheck2 },
  { to: 'disputes', label: 'Disputes', icon: Flag },
  { to: 'audit', label: 'Activity log', icon: ListChecks },
] as const

export function AdminRail({ className }: { className?: string }) {
  return (
    <nav
      data-admin-rail
      aria-label="Admin sections"
      className={cn(
        'relative z-10 flex w-full shrink-0 gap-1 overflow-x-auto border-b border-white/[0.08] bg-obsidian-900/80 px-3 py-2 backdrop-blur-xl',
        'lg:sticky lg:top-0 lg:h-screen lg:w-56 lg:flex-col lg:overflow-visible lg:border-b-0 lg:border-r lg:px-3 lg:py-6',
        className,
      )}
    >
      <div className="mb-7 hidden px-2 lg:block">
        <p className="flex items-center gap-2 font-display text-[11px] font-bold uppercase tracking-[0.2em] text-champagne">
          <Radio aria-hidden="true" className="h-3.5 w-3.5" />
          Crystal Ops
        </p>
        <p className="mt-1.5 text-[11px] text-white/50">Command center</p>
      </div>
      {adminTabs.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={`/admin/${to}`}
          className={({ isActive }) =>
            cn(
              'relative flex shrink-0 items-center gap-2 overflow-hidden rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-transform duration-200',
              isActive
                ? 'bg-white/[0.07] text-white'
                : 'text-white/55 hover:-translate-y-0.5 hover:bg-white/5 hover:text-white',
            )
          }
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3 bottom-0 h-px bg-champagne lg:inset-y-2 lg:bottom-auto lg:left-0 lg:right-auto lg:h-auto lg:w-0.5"
                />
              )}
              <Icon aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{label}</span>
            </>
          )}
        </NavLink>
      ))}
      <p className="mt-auto hidden px-2 text-[10px] leading-relaxed text-white/35 lg:block">
        Operations console · local data
      </p>
    </nav>
  )
}
