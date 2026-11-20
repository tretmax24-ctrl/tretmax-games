import { type ReactNode, useEffect, useState } from 'react'
import { AnimatePresence, animate, motion, useSpring, type Variants } from 'framer-motion'
import { cn } from '@/lib/utils'

const ease = 'cubic-bezier(0.22, 1, 0.36, 1)'

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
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

export function HoloCard({ children, className }: { children: ReactNode; className?: string }) {
  const rotateX = useSpring(0, { stiffness: 220, damping: 24 })
  const rotateY = useSpring(0, { stiffness: 220, damping: 24 })

  return (
    <motion.div
      className={cn('holo', className)}
      style={{ rotateX, rotateY, transformPerspective: 900 }}
      onMouseMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        const px = (event.clientX - rect.left) / rect.width
        const py = (event.clientY - rect.top) / rect.height
        event.currentTarget.style.setProperty('--mx', `${px * 100}%`)
        event.currentTarget.style.setProperty('--my', `${py * 100}%`)
        rotateX.set((0.5 - py) * 5)
        rotateY.set((px - 0.5) * 5)
      }}
      onMouseLeave={() => {
        rotateX.set(0)
        rotateY.set(0)
      }}
      whileHover={{ y: -5 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22 }}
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
  return (
    <div className="relative overflow-hidden">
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
