import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react'
import { AlertTriangle, Inbox } from 'lucide-react'
import { cn, initials } from '@/lib/utils'

/* ---------------- Button ---------------- */
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'aurora' | 'ember' | 'outline-volt' | 'ice'
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: 'sm' | 'md' | 'lg' | 'icon'
  loading?: boolean
}

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'btn btn-aurora',
  secondary: 'btn border border-line bg-surface-raised text-text',
  ghost: 'btn btn-ghost',
  danger: 'btn border border-danger bg-danger/10 text-danger',
  aurora: 'btn btn-aurora',
  ember: 'btn border border-danger bg-danger/10 text-danger',
  'outline-volt': 'btn border border-line bg-surface-raised text-text',
  ice: 'btn border border-line bg-surface-raised text-text',
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2.5 text-sm',
    lg: 'px-5 py-3 text-base',
    icon: 'h-9 w-9 p-0',
  }
  return (
    <button
      className={cn(buttonVariants[variant], sizes[size], className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  )
}

/* ---------------- Badge ---------------- */
type BadgeTone =
  | 'neutral'
  | 'accent'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'volt'
  | 'aqua'
  | 'violet'
  | 'ember'
  | 'magenta'

const badgeStyles: Record<BadgeTone, string> = {
  neutral: 'border-line bg-surface-raised text-muted',
  accent: 'border-accent/40 bg-accent/10 text-accent',
  success: 'border-success/40 bg-success/10 text-success',
  warning: 'border-warning/40 bg-warning/10 text-warning',
  danger: 'border-danger/40 bg-danger/10 text-danger',
  info: 'border-info/40 bg-info/10 text-info',
  volt: 'border-accent/40 bg-accent/10 text-accent',
  aqua: 'border-info/40 bg-info/10 text-info',
  violet: 'border-line bg-surface-raised text-muted',
  ember: 'border-danger/40 bg-danger/10 text-danger',
  magenta: 'border-danger/40 bg-danger/10 text-danger',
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
        'inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium',
        badgeStyles[tone],
        className,
      )}
    >
      {dot && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

/* ---------------- Avatar ---------------- */
export function Avatar({
  name,
  size = 'md',
  ring,
}: {
  name: string
  gradient?: string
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
        'grid shrink-0 place-items-center rounded-full border border-line bg-surface-raised font-display font-semibold text-text',
        sizes[size],
        ring && 'ring-2 ring-accent/70 ring-offset-2 ring-offset-canvas',
      )}
      aria-label={name}
    >
      {initials(name)}
    </div>
  )
}

/* ---------------- Progress bar ---------------- */
export function Progress({ value, className }: { value: number; gradient?: string; className?: string }) {
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-sm bg-surface-raised', className)}>
      <div
        className="h-full rounded-sm bg-accent"
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  )
}

/** Compatibility no-op: decorative orbs are removed from the design system. */
export function GradientOrb(_props: {
  className?: string
  gradient?: string
  blur?: number
  opacity?: number
}) {
  return null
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
    <div className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-3xl">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-text sm:text-4xl">
          {title}
        </h1>
        {description && <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">{description}</p>}
        {badge && <div className="mt-3 flex flex-wrap gap-2">{badge}</div>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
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
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h2 className="font-display text-2xl font-semibold tracking-tight text-text sm:text-3xl">{title}</h2>
        {description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{description}</p>}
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
    <div className="surface flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-4 grid h-12 w-12 place-items-center rounded-md border border-line bg-surface-raised text-muted">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <h3 className="font-display text-lg font-semibold text-text">{title}</h3>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="surface flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-md border border-danger/40 bg-danger/10 text-danger">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h3 className="mt-4 font-display text-lg font-semibold text-text">Something went wrong</h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">{message}</p>
      {onRetry && (
        <Button variant="ghost" size="sm" className="mt-5" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

/* ---------------- Skeleton ---------------- */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton rounded-md', className)} />
}

export function CardSkeleton() {
  return (
    <div className="surface p-5">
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
  return (
    <div className="surface flex h-full flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-muted">{label}</span>
        {icon && (
          <span className="grid h-8 w-8 place-items-center rounded border border-line bg-surface-raised text-muted">
            {icon}
          </span>
        )}
      </div>
      <div className="mt-4 flex items-baseline gap-1.5">
        <span className="numeric font-display text-3xl font-semibold text-text">{value}</span>
        {suffix && <span className="numeric text-sm text-muted">{suffix}</span>}
      </div>
      {(trend || hint) && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          {trend && <span className="rounded-sm bg-accent/10 px-2 py-0.5 font-medium text-accent">{trend}</span>}
          {hint && <span className="text-muted">{hint}</span>}
        </div>
      )}
    </div>
  )
}

/** Compatibility wrapper with the same layout contract and no cursor glow. */
export function HoverGlow({ children, className, ...rest }: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  return (
    <div className={cn('holo', className)} {...rest}>
      {children}
    </div>
  )
}
