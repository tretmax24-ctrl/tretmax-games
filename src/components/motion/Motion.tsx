import { type ReactNode, useEffect, useState } from 'react'
import { AnimatePresence, animate, motion, useSpring, type Variants } from 'framer-motion'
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
 * Live OS reduced-motion preference. Motion is always on by default; this is
 * the only fallback, and it never hides content.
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

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] } },
}

/**
 * Entrance animations are driven by a React state flip plus a CSS transition,
 * not by Framer Motion's rAF loop or CSS keyframes. This keeps content visible
 * in environments where no animation timeline runs (embedded preview panes,
 * throttled background tabs) while still animating smoothly in normal browsers.
 */
function useEntrance(delay = 0, duration = 0.6) {
  const [mounted, setMounted] = useState(() => prefersReducedMotion())
  const [finished, setFinished] = useState(() => prefersReducedMotion())
  useEffect(() => {
    if (prefersReducedMotion()) {
      setMounted(true)
      setFinished(true)
      return
    }
    const start = window.setTimeout(() => setMounted(true), 20)
    const end = window.setTimeout(() => setFinished(true), (delay + duration) * 1000 + 120)
    return () => {
      window.clearTimeout(start)
      window.clearTimeout(end)
    }
  }, [delay, duration])
  return {
    mounted,
    // Removing the transition after the window forces the final style to apply
    // even when the browser's animation timeline is frozen.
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
  const { mounted, transition } = useEntrance(delay, 0.6)
  return (
    <div
      className={className}
      style={{
        opacity: mounted ? 1 : 0,
        transform: mounted ? 'translateY(0)' : 'translateY(28px)',
        transition: transition ?? `opacity 0.6s ${ease} ${delay}s, transform 0.6s ${ease} ${delay}s`,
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
  delay = 0.04,
}: {
  children: ReactNode
  className?: string
  delay?: number
}) {
  return <Reveal className={className} delay={delay}>{children}</Reveal>
}

export function PageTransition({ children, className }: { children: ReactNode; className?: string }) {
  const { mounted, transition } = useEntrance(0, 0.35)
  return (
    <div
      className={className}
      style={{
        opacity: mounted ? 1 : 0,
        transform: mounted ? 'translateY(0)' : 'translateY(12px)',
        transition: transition ?? `opacity 0.35s ${ease}, transform 0.35s ${ease}`,
      }}
    >
      {children}
    </div>
  )
}

const arenaOrbs = [
  { value: 'ice', className: 'left-[6%] top-[10%] h-72 w-72 bg-ice/25 blur-3xl', delay: '-2s' },
  { value: 'violet', className: 'right-[4%] top-[28%] h-80 w-80 bg-violet/25 blur-3xl', delay: '-9s' },
  { value: 'champagne', className: 'bottom-[10%] left-[26%] h-72 w-72 bg-champagne/20 blur-3xl', delay: '-15s' },
] as const

/**
 * Three independently drifting light orbs behind the hero glass card. Purely
 * decorative: the whole layer is hidden from assistive technology.
 */
export function ArenaLights({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}>
      {arenaOrbs.map((orb) => (
        <span
          key={orb.value}
          data-crystal-orb={orb.value}
          aria-hidden="true"
          className={cn('absolute rounded-full motion-safe:animate-crift', orb.className)}
          style={{ animationDelay: orb.delay }}
        />
      ))}
    </div>
  )
}

/** A single decorative scan band that sweeps down its positioned parent. */
export function CrystalScan({ className }: { className?: string }) {
  return (
    <span
      data-crystal-scan
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-transparent via-ice/15 to-transparent motion-safe:animate-scan',
        className,
      )}
    />
  )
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
 * Glass live card for the hero. Every value is derived from the real
 * tournament/game records passed in — nothing here is hardcoded copy.
 */
export function CrystalLiveCard({ tournament, game }: CrystalLiveCardProps) {
  const motionState = useMotionPreference()
  const capacity = Math.max(1, tournament.maxParticipants)
  const fill = Math.min(1, Math.max(0, tournament.currentParticipants / capacity))
  const full = tournament.currentParticipants >= tournament.maxParticipants

  return (
    <article data-crystal-live-card className="relative min-w-0">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white shadow-glow-violet"
            style={{ background: game?.gradient ?? 'var(--aurora)' }}
          >
            <Trophy className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-champagne/80">
              {tournament.status === 'live' && <LivePulse />}
              <span className="truncate">{tournamentStatusCopy[tournament.status]}</span>
            </p>
            <p className="truncate font-display text-sm font-bold text-white">
              {game?.shortName ?? tournament.gameId}
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-white/70">
          {tournament.featured ? 'Featured' : 'Open'}
        </span>
      </div>

      <h2 className="mt-5 font-display text-2xl font-bold leading-tight text-white sm:text-[1.7rem]">
        {tournament.title}
      </h2>
      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-white/55">{tournament.description}</p>

      <div className="mt-5">
        <div className="flex items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-white/40">
          <span>{full ? 'Bracket full' : 'Slots filled'}</span>
          <span className="numeric shrink-0 text-white/70">
            {tournament.currentParticipants}/{tournament.maxParticipants}
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          {motionState === 'on' ? (
            <motion.div
              className="h-full origin-left rounded-full bg-[var(--aurora)]"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: fill }}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            />
          ) : (
            <div
              className="h-full origin-left rounded-full bg-[var(--aurora)]"
              style={{ transform: `scaleX(${fill})` }}
            />
          )}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-4">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">Prize pool</p>
          <p className="numeric mt-1 truncate font-display text-lg font-bold text-champagne">
            {formatCurrency(tournament.prizePool, tournament.currency)}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">Format</p>
          <p className="mt-1 truncate font-display text-sm font-bold text-white">
            {formatLabels[tournament.format] ?? tournament.format}
          </p>
        </div>
      </div>
    </article>
  )
}

export function HoloCard({ children, className }: { children: ReactNode; className?: string }) {
  const motionState = useMotionPreference()
  const reduce = motionState === 'off'
  const rotateX = useSpring(0, { stiffness: 220, damping: 24 })
  const rotateY = useSpring(0, { stiffness: 220, damping: 24 })

  return (
    <motion.div
      data-motion={motionState}
      className={cn('holo', className)}
      style={reduce ? undefined : { rotateX, rotateY, transformPerspective: 900 }}
      onMouseMove={
        reduce
          ? undefined
          : (event) => {
              const rect = event.currentTarget.getBoundingClientRect()
              const px = (event.clientX - rect.left) / rect.width
              const py = (event.clientY - rect.top) / rect.height
              event.currentTarget.style.setProperty('--mx', `${px * 100}%`)
              event.currentTarget.style.setProperty('--my', `${py * 100}%`)
              rotateX.set((0.5 - py) * 5)
              rotateY.set((px - 0.5) * 5)
            }
      }
      onMouseLeave={
        reduce
          ? undefined
          : () => {
              rotateX.set(0)
              rotateY.set(0)
            }
      }
      whileHover={reduce ? undefined : { y: -5 }}
      transition={reduce ? undefined : { type: 'spring', stiffness: 260, damping: 22 }}
    >
      {children}
    </motion.div>
  )
}

export function LivePulse({ className }: { className?: string }) {
  return (
    <span className={cn('relative flex h-2.5 w-2.5', className)}>
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ember opacity-75" />
      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-ember" />
    </span>
  )
}

export function CountUp({ value, suffix = '', decimals = 0 }: { value: number; suffix?: string; decimals?: number }) {
  const [display, setDisplay] = useState('0')

  useEffect(() => {
    const duration = 1200
    const started = Date.now()
    const format = (current: number) =>
      current.toLocaleString('en-UG', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix
    if (prefersReducedMotion()) {
      setDisplay(format(value))
      return
    }
    const timer = window.setInterval(() => {
      const progress = Math.min(1, (Date.now() - started) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplay(format(value * eased))
      if (progress >= 1) window.clearInterval(timer)
    }, 32)
    return () => window.clearInterval(timer)
  }, [value, suffix, decimals])

  return <span>{display}</span>
}

export function Ticker({ children }: { children: ReactNode }) {
  const motionState = useMotionPreference()

  if (motionState === 'off') {
    return (
      <div className="relative overflow-hidden" data-motion="off">
        <div className="flex flex-wrap gap-10">{children}</div>
      </div>
    )
  }

  return (
    <div className="relative overflow-hidden" data-motion="on">
      <motion.div
        className="flex w-max gap-10"
        animate={{ x: ['0%', '-50%'] }}
        transition={{ duration: 32, ease: 'linear', repeat: Infinity }}
      >
        {children}
        {children}
      </motion.div>
    </div>
  )
}

export { AnimatePresence, motion, animate }
