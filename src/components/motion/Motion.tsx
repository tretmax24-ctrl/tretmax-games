import { type ReactNode, useEffect, useState } from 'react'
import { Trophy } from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import { formatLabels } from '@/data/fixtures/games'
import type { Game, Tournament, TournamentStatus } from '@/types'

const ease = 'cubic-bezier(0.22, 1, 0.36, 1)'
const reducedMotionQuery = '(prefers-reduced-motion: reduce)'

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.(reducedMotionQuery).matches === true
}

export type MotionPreference = 'on' | 'off'

/**
 * Live OS reduced-motion preference. Motion is on by default; this is the only
 * fallback, and it never hides content.
 */
export function useMotionPreference(): MotionPreference {
  const [preference, setPreference] = useState<MotionPreference>(() =>
    typeof window !== 'undefined' && window.matchMedia?.(reducedMotionQuery).matches ? 'off' : 'on',
  )

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const query = window.matchMedia(reducedMotionQuery)
    const update = (matches: boolean) => setPreference(matches ? 'off' : 'on')
    update(query.matches)
    const onChange = (event: MediaQueryListEvent) => update(event.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  return preference
}

/**
 * Entrance transitions use a short React state flip rather than an ambient
 * timeline. Reduced-motion users start at the final frame.
 */
function useEntrance(delay = 0) {
  const [mounted, setMounted] = useState(() => prefersReducedMotion())
  const [finished, setFinished] = useState(() => prefersReducedMotion())
  useEffect(() => {
    if (prefersReducedMotion()) {
      setMounted(true)
      setFinished(true)
      return
    }
    const start = window.setTimeout(() => setMounted(true), 20)
    const end = window.setTimeout(() => setFinished(true), (delay + 0.16) * 1000 + 60)
    return () => {
      window.clearTimeout(start)
      window.clearTimeout(end)
    }
  }, [delay])
  return {
    mounted,
    transition: finished ? 'none' : undefined,
  }
}

export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode
  className?: string
  delay?: number
}) {
  const { mounted, transition } = useEntrance(delay)
  return (
    <div
      className={className}
      style={{
        opacity: mounted ? 1 : 0,
        transform: mounted ? 'translateY(0)' : 'translateY(8px)',
        transition: transition ?? `opacity 160ms ${ease} ${delay}s, transform 160ms ${ease} ${delay}s`,
      }}
    >
      {children}
    </div>
  )
}

export function Stagger({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className}>{children}</div>
}

export function StaggerItem({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode
  className?: string
  delay?: number
}) {
  return <Reveal className={className} delay={delay}>{children}</Reveal>
}

export function PageTransition({ children, className }: { children: ReactNode; className?: string }) {
  const motionState = useMotionPreference()
  const { mounted, transition } = useEntrance(0)
  return (
    <div
      data-motion={motionState}
      className={className}
      style={{
        opacity: mounted ? 1 : 0,
        transform: mounted ? 'translateY(0)' : 'translateY(8px)',
        transition: transition ?? `opacity 160ms ${ease}, transform 160ms ${ease}`,
      }}
    >
      {children}
    </div>
  )
}

/** Compatibility no-ops: the restrained design removes decorative overlays. */
export function ArenaLights(_props: { className?: string }) {
  return null
}

/** Compatibility no-op: the restrained design removes the scan sweep. */
export function CrystalScan(_props: { className?: string }) {
  return null
}

const tournamentStatusCopy: Record<TournamentStatus, string> = {
  live: 'Live now',
  registering: 'Registration open',
  'check-in': 'Check-in open',
  upcoming: 'Upcoming',
  completed: 'Completed',
}

export interface CrystalLiveCardProps {
  tournament: Tournament
  game?: Game
}

/**
 * Operational tournament panel for the hero. Every value is derived from the
 * repository records passed in — there is no hardcoded standings copy.
 */
export function CrystalLiveCard({ tournament, game }: CrystalLiveCardProps) {
  const capacity = Math.max(1, tournament.maxParticipants)
  const fill = Math.min(1, Math.max(0, tournament.currentParticipants / capacity))
  const full = tournament.currentParticipants >= tournament.maxParticipants

  return (
    <article data-crystal-live-card className="relative min-w-0">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-line bg-surface-raised text-accent">
            <Trophy className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
              {tournament.status === 'live' && <LivePulse />}
              <span className="truncate">{tournamentStatusCopy[tournament.status]}</span>
            </p>
            <p className="truncate text-sm font-semibold text-text">
              {game?.shortName ?? tournament.gameId}
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center rounded border border-line px-2 py-1 text-xs font-medium text-muted">
          {tournament.featured ? 'Featured' : 'Open'}
        </span>
      </div>

      <h2 className="mt-5 font-display text-2xl font-semibold leading-tight text-text">
        {tournament.title}
      </h2>
      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">{tournament.description}</p>

      <div className="mt-5">
        <div className="flex items-center justify-between gap-2 text-xs text-muted">
          <span>{full ? 'Bracket full' : 'Slots filled'}</span>
          <span className="numeric shrink-0 text-text">
            {tournament.currentParticipants}/{tournament.maxParticipants}
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-raised">
          <div
            className="origin-left rounded-full bg-accent"
            style={{ width: `${fill * 100}%` }}
          />
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4">
        <div className="min-w-0">
          <p className="text-xs text-muted">Prize pool</p>
          <p className="numeric mt-1 truncate font-display text-lg font-semibold text-text">
            {formatCurrency(tournament.prizePool, tournament.currency)}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-xs text-muted">Format</p>
          <p className="mt-1 truncate text-sm font-medium text-text">
            {formatLabels[tournament.format] ?? tournament.format}
          </p>
        </div>
      </div>
    </article>
  )
}

/** Regular card surface without tilt, springs, or cursor tracking. */
export function HoloCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('holo', className)}>{children}</div>
}

/** Static semantic status dot; “live” is a state, not an animation. */
export function LivePulse({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block h-2 w-2 shrink-0 rounded-full bg-danger', className)}
    />
  )
}

/** Static numeric compatibility wrapper for call sites not yet migrated. */
export function CountUp({ value, suffix = '', decimals = 0 }: { value: number; suffix?: string; decimals?: number }) {
  return (
    <span>
      {value.toLocaleString('en-UG', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }) + suffix}
    </span>
  )
}

/** Static content wrapper; the restrained design removes the ambient ticker. */
export function Ticker({ children }: { children: ReactNode }) {
  const motionState = useMotionPreference()
  return (
    <div data-motion={motionState} className="relative overflow-hidden">
      <div className="flex flex-wrap gap-4">{children}</div>
    </div>
  )
}
