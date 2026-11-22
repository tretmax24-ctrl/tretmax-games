import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react'
import { AlertTriangle, ArrowUpRight, Inbox } from 'lucide-react'
import { cn, initials } from '@/lib/utils'

/* ---------------- Button ---------------- */
type ButtonVariant = 'aurora' | 'ghost' | 'ember' | 'outline-volt' | 'ice'
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: 'sm' | 'md' | 'lg' | 'icon'
  loading?: boolean
}

export function Button({
  variant = 'aurora',
  size = 'md',
  loading,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  const sizes = {
    sm: 'px-3.5 py-2 text-xs',
    md: 'px-5 py-3 text-sm',
    lg: 'px-7 py-3.5 text-base',
    icon: 'h-10 w-10 p-0',
  }
  const variants: Record<ButtonVariant, string> = {
    aurora: 'btn btn-aurora',
    ghost: 'btn btn-ghost',
    ember: 'btn text-white',
    'outline-volt': 'btn border border-volt/40 text-volt hover:bg-volt/10',
    ice: 'btn text-ink-950 bg-ice hover:brightness-110 shadow-glow-aqua',
  }
  return (
    <button
      className={cn(
        variants[variant],
        sizes[size],
        className,
        variant === 'ember' && 'bg-sunset shadow-glow-ember hover:brightness-110',
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  )
}

/* ---------------- Badge ---------------- */
type BadgeTone = 'volt' | 'aqua' | 'violet' | 'ember' | 'magenta' | 'neutral'
const badgeStyles: Record<BadgeTone, string> = {
  volt: 'border-volt/30 bg-volt/10 text-volt',
  aqua: 'border-aqua/30 bg-aqua/10 text-aqua',
  violet: 'border-violet/40 bg-violet/15 text-violet',
  ember: 'border-ember/40 bg-ember/15 text-ember',
  magenta: 'border-magenta/40 bg-magenta/15 text-magenta',
  neutral: 'border-white/10 bg-white/5 text-white/60',
}

export function Badge({
  tone = 'neutral',
  children,
  className,
  dot,
}: {
  tone?: BadgeTone
  children: ReactNode
  className?: string
  dot?: boolean
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide backdrop-blur-sm',
        badgeStyles[tone],
        className,
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current shadow-[0_0_8px_currentColor]" />}
      {children}
    </span>
  )
}

/* ---------------- Avatar ---------------- */
export function Avatar({
  name,
  gradient,
  size = 'md',
  ring,
}: {
  name: string
  gradient: string
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  ring?: boolean
}) {
  const sizes = {
    xs: 'h-7 w-7 text-[10px]',
    sm: 'h-9 w-9 text-xs',
    md: 'h-11 w-11 text-sm',
    lg: 'h-16 w-16 text-lg',
    xl: 'h-24 w-24 text-2xl',
  }
  return (
    <div
      className={cn(
        'grid shrink-0 place-items-center rounded-full font-display font-bold text-white shadow-lg ring-1 ring-white/10',
        sizes[size],
        ring && 'ring-2 ring-volt/60 ring-offset-2 ring-offset-ink-950',
      )}
      style={{ background: gradient }}
      aria-label={name}
    >
      {initials(name)}
    </div>
  )
}

/* ---------------- Progress bar ---------------- */
export function Progress({ value, gradient, className }: { value: number; gradient?: string; className?: string }) {
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-white/8', className)}>
      <div
        className="h-full rounded-full"
        style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: gradient ?? 'var(--aurora)' }}
      />
    </div>
  )
}

/* ---------------- Decorative gradient orb ---------------- */
export function GradientOrb({
  className,
  gradient = 'var(--aurora)',
  blur = 90,
  opacity = 0.18,
}: {
  className?: string
  gradient?: string
  blur?: number
  opacity?: number
}) {
  return (
    <span
      aria-hidden="true"
      className={cn('pointer-events-none absolute rounded-full', className)}
      style={{ background: gradient, filter: `blur(${blur}px)`, opacity }}
    />
  )
}

/* ---------------- Page header ---------------- */
export function PageHeader({
  eyebrow,
  title,
  description,
  action,
  badge,
}: {
  eyebrow?: string
  title: ReactNode
  description?: string
  action?: ReactNode
  badge?: ReactNode
}) {
  return (
    <div className="relative mb-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
      <GradientOrb className="-left-24 -top-24 h-64 w-64" gradient="var(--aurora)" blur={100} opacity={0.12} />
      <div className="relative max-w-3xl">
        {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
        <h1 className="font-display text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl">{title}</h1>
        {description && <p className="mt-4 text-sm leading-relaxed text-white/60 sm:text-base">{description}</p>}
        {badge && <div className="mt-4 flex flex-wrap gap-2">{badge}</div>}
      </div>
      {action && <div className="relative flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  )
}

/* ---------------- Section heading ---------------- */
export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string
  title: ReactNode
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
        <h2 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">{title}</h2>
        {description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/55">{description}</p>}
      </div>
      {action}
    </div>
  )
}

/* ---------------- Empty / error states ---------------- */
export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string
  description: string
  action?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className="glass relative flex flex-col items-center justify-center overflow-hidden px-6 py-16 text-center">
      <GradientOrb className="-top-24 left-1/2 h-56 w-56 -translate-x-1/2" gradient="var(--ice-grad)" blur={80} opacity={0.12} />
      <div className="relative mb-5 grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-white/5 text-white/60 shadow-panel">
        {icon ?? <Inbox className="h-6 w-6" />}
      </div>
      <h3 className="relative font-display text-lg font-semibold text-white">{title}</h3>
      <p className="relative mt-2 max-w-sm text-sm leading-relaxed text-white/60">{description}</p>
      {action && <div className="relative mt-6">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="glass relative flex flex-col items-center justify-center overflow-hidden px-6 py-14 text-center">
      <GradientOrb className="-top-20 left-1/2 h-52 w-52 -translate-x-1/2" gradient="var(--ember-grad)" blur={80} opacity={0.16} />
      <div className="relative grid h-14 w-14 place-items-center rounded-2xl bg-ember/10 text-ember">
        <AlertTriangle className="h-7 w-7" />
      </div>
      <h3 className="relative mt-4 font-display text-lg font-semibold text-white">Something went wrong</h3>
      <p className="relative mt-2 max-w-md text-sm leading-relaxed text-white/60">{message}</p>
      {onRetry && (
        <Button variant="ghost" size="sm" className="relative mt-5" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

/* ---------------- Skeleton ---------------- */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton rounded-xl', className)} />
}

export function CardSkeleton() {
  return (
    <div className="glass p-5">
      <Skeleton className="h-36 w-full" />
      <Skeleton className="mt-5 h-4 w-2/3" />
      <Skeleton className="mt-3 h-3 w-full" />
      <Skeleton className="mt-2 h-3 w-4/5" />
    </div>
  )
}

/* ---------------- Stat tile ---------------- */
export function StatTile({
  label,
  value,
  suffix,
  gradient,
  icon,
  trend,
  hint,
}: {
  label: string
  value: string | number
  suffix?: string
  gradient?: string
  icon?: ReactNode
  trend?: string
  hint?: string
}) {
  const fill = gradient ?? 'var(--aurora)'
  return (
    <div
      className="glass-gradient gradient-border-soft holo interactive group relative h-full overflow-hidden p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-champagne/70"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full opacity-20 blur-3xl transition-opacity duration-300 group-hover:opacity-35"
        style={{ background: fill }}
      />
      <div className="relative flex items-start justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/55">{label}</span>
        {icon && (
          <span className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/5 text-white/45 transition group-hover:border-volt/30 group-hover:text-volt">
            {icon}
          </span>
        )}
      </div>
      <div className="relative mt-4 flex items-baseline gap-1.5">
        <span className="numeric font-display text-3xl font-bold text-white sm:text-[2rem]">{value}</span>
        {suffix && <span className="numeric text-sm font-medium text-white/50">{suffix}</span>}
      </div>
      {(trend || hint) && (
        <div className="relative mt-2 flex flex-wrap items-center gap-2 text-[11px]">
          {trend && (
            <span className="inline-flex items-center gap-1 rounded-full bg-volt/10 px-2 py-0.5 font-semibold text-volt">
              <ArrowUpRight className="h-3 w-3" />
              {trend}
            </span>
          )}
          {hint && <span className="text-white/45">{hint}</span>}
        </div>
      )}
      <div className="relative mt-5 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className="h-full rounded-full group-hover:brightness-125"
          style={{ width: '100%', background: fill }}
        />
      </div>
    </div>
  )
}

/* ---------------- Misc ---------------- */
export function HoverGlow({ children, className, ...rest }: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  return (
    <div
      className={cn('holo', className)}
      onMouseMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        event.currentTarget.style.setProperty('--mx', `${event.clientX - rect.left}px`)
        event.currentTarget.style.setProperty('--my', `${event.clientY - rect.top}px`)
      }}
      {...rest}
    >
      {children}
    </div>
  )
}
