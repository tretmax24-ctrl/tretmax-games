import type { HTMLAttributes, ReactNode } from 'react'
import { Info } from 'lucide-react'
import { cn } from '@/lib/utils'

type AdminPanelProps = Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  title: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
  span?: string
}

/** Section chrome for the command-center grid. */
export function AdminPanel({ title, subtitle, action, children, className, span, ...rest }: AdminPanelProps) {
  return (
    <section {...rest} className={cn('glass relative overflow-hidden p-5 sm:p-6', span, className)}>
      <div className="relative mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold tracking-tight text-white">{title}</h2>
          {subtitle && <p className="mt-1 text-[11px] leading-relaxed text-white/55">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="relative">{children}</div>
    </section>
  )
}

export function DemoNote({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-aqua/20 bg-aqua/[0.05] px-4 py-3 text-[11px] leading-relaxed text-white/50">
      <Info aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-aqua" />
      <p>{children}</p>
    </div>
  )
}

export function ActionMessage({ message, error }: { message?: string | null; error?: string | null }) {
  if (!message && !error) return null
  return (
    <p
      className={cn(
        'rounded-lg border px-3 py-2 text-xs',
        error ? 'border-ember/30 bg-ember/10 text-ember' : 'border-volt/30 bg-volt/10 text-volt',
      )}
    >
      {error ?? message}
    </p>
  )
}

/** All command-center figures share tabular numerals. */
export function MetricText({ className, children, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span {...rest} className={cn('numeric tabular-nums', className)}>
      {children}
    </span>
  )
}

type DistributionDatum = { label: string; value: number }
type DistributionTone = 'violet' | 'aqua' | 'ember' | 'volt'

const distributionToneClass: Record<DistributionTone, string> = {
  violet: 'bg-violet',
  aqua: 'bg-aqua',
  ember: 'bg-ember',
  volt: 'bg-volt',
}

/** Compact count distribution shared by the operational screens. */
export function AdminDistribution({
  data,
  tone = 'violet',
  emptyLabel = 'No distribution yet',
}: {
  data: DistributionDatum[]
  tone?: DistributionTone
  emptyLabel?: string
}) {
  const max = Math.max(1, ...data.map((datum) => datum.value))
  return (
    <div data-admin-distribution className="space-y-3">
      {data.length === 0 ? (
        <p className="text-xs text-white/40">{emptyLabel}</p>
      ) : (
        data.map((datum) => (
          <div key={datum.label} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-[11px]">
              <span className="truncate text-white/60">{datum.label}</span>
              <MetricText className="font-semibold text-white/80">{datum.value}</MetricText>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <div
                aria-hidden="true"
                className={cn('h-full rounded-full', distributionToneClass[tone])}
                style={{ width: `${Math.max(3, (datum.value / max) * 100)}%` }}
              />
            </div>
          </div>
        ))
      )}
    </div>
  )
}
