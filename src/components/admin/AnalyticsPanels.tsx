import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  Pie,
  PieChart,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from 'recharts'
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  FileCheck2,
  Flag,
  ShieldCheck,
  Timer,
  Trophy,
  Users,
} from 'lucide-react'
import { prefersReducedMotion } from '@/components/motion/Motion'
import { MetricText } from '@/components/admin/AdminPrimitives'
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives'
import { cn, formatDateTime, formatNumber } from '@/lib/utils'
import type {
  AdminKpi,
  CountDatum,
  FunnelStage,
  PriorityItem,
  ReviewLoad,
  TrendSummary,
} from '@/lib/adminAnalytics'
import type { AdminMetrics, AdminTrendPoint, AuditEntry } from '@/types'

const CHART_STYLE = { width: '100%', height: '100%' } as const
const GRID_STROKE = 'rgba(255,255,255,0.07)'
const AXIS_TICK = { fill: 'rgba(255,255,255,0.6)', fontSize: 11 }
const MIX_COLORS = ['#d9c6a5', '#7ee7ff', '#8b5cf6', '#ff6b6b', '#eef4ff']
const AUDIT_TONES: Record<AuditEntry['tone'], string> = {
  volt: 'bg-volt',
  aqua: 'bg-aqua',
  violet: 'bg-violet',
  ember: 'bg-ember',
  neutral: 'bg-white/40',
}

function PanelSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-3', className)} role="status" aria-label="Loading data">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className={cn('h-8 w-full', index === rows - 1 && 'w-2/3')} />
      ))}
    </div>
  )
}

/** Recharts tooltip chrome: deep glass with a champagne hairline. */
function ChartTooltip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null
  return (
    <div
      className="rounded-xl px-3 py-2 shadow-panel"
      style={{ background: 'var(--deep)', border: '1px solid rgba(217, 198, 165, 0.55)' }}
    >
      {label !== undefined && (
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-champagne">{String(label)}</p>
      )}
      {payload.map((entry, index) => (
        <p key={index} className="flex items-center gap-2 text-[11px] text-white/70">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ background: entry.color }} />
          <span>{entry.name}</span>
          <MetricText className="ml-4 font-semibold text-white">{formatNumber(Number(entry.value ?? 0))}</MetricText>
        </p>
      ))}
    </div>
  )
}

const KPI_ICONS = {
  players: Users,
  'active-tournaments': Trophy,
  'pending-results': FileCheck2,
  'open-disputes': Flag,
} as const

const KPI_ACCENTS: Record<AdminKpi['tone'], { text: string; line: string }> = {
  ice: { text: 'text-aqua', line: 'var(--ice)' },
  champagne: { text: 'text-champagne', line: 'var(--champagne)' },
  violet: { text: 'text-violet', line: '#8b5cf6' },
  coral: { text: 'text-ember', line: '#ff6b6b' },
}

export function KpiStrip({ kpis, loading }: { kpis: AdminKpi[]; loading: boolean }) {
  if (loading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="glass px-4 py-4"><PanelSkeleton rows={2} /></div>
        ))}
      </div>
    )
  }
  if (kpis.length === 0) {
    return <EmptyState title="Metrics unavailable" description="Operational counters will appear once admin data is available." />
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {kpis.map((kpi) => {
        const Icon = KPI_ICONS[kpi.id]
        const accent = KPI_ACCENTS[kpi.tone]
        return (
          <article key={kpi.id} className="glass relative min-w-0 overflow-hidden px-4 py-4">
            <span aria-hidden="true" className="absolute inset-x-4 top-0 h-px" style={{ background: accent.line }} />
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/55">{kpi.label}</p>
              <span className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/5', accent.text)}>
                <Icon aria-hidden="true" className="h-3.5 w-3.5" />
              </span>
            </div>
            <MetricText data-admin-kpi className="mt-3 block font-display text-2xl font-bold text-white sm:text-[1.7rem]">
              {kpi.value}
            </MetricText>
            <p className="mt-1 text-[11px] text-white/55">{kpi.detail}</p>
          </article>
        )
      })}
    </div>
  )
}

const PULSE_SERIES = [
  { key: 'registrations', label: 'Registrations', color: '#d9c6a5', gradient: 'opsRegistrations' },
  { key: 'submissions', label: 'Submissions', color: '#7ee7ff', gradient: 'opsSubmissions' },
  { key: 'disputes', label: 'Disputes', color: '#ff6b6b' },
] as const

type PulseKey = (typeof PULSE_SERIES)[number]['key']

export function PulseChart({ trend, summary, loading }: { trend: AdminTrendPoint[]; summary: TrendSummary; loading: boolean }) {
  const [visible, setVisible] = useState<Record<PulseKey, boolean>>({
    registrations: true,
    submissions: true,
    disputes: true,
  })
  const animation = !prefersReducedMotion()

  if (loading) return <PanelSkeleton rows={6} className="min-h-[280px]" />
  if (trend.length === 0) {
    return <EmptyState title="No trend data" description="Operational activity will appear here once events are recorded." />
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {PULSE_SERIES.map((series) => (
            <button
              key={series.key}
              type="button"
              aria-pressed={visible[series.key]}
              onClick={() => setVisible((current) => ({ ...current, [series.key]: !current[series.key] }))}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-transform duration-200 hover:-translate-y-0.5',
                visible[series.key]
                  ? 'border-white/15 bg-white/[0.06] text-white'
                  : 'border-white/[0.06] text-white/45',
              )}
            >
              <span aria-hidden="true" className="h-1.5 w-4 rounded-full" style={{ background: series.color }} />
              {series.label}
            </button>
          ))}
        </div>
        <Badge tone="neutral">Last {trend.length} days</Badge>
      </div>

      <div
        role="img"
        aria-label={`Chart: registrations, submissions and disputes over ${trend.length} days. ${summary.totalRegistrations} registrations, peak ${summary.peakRegistrations} on ${summary.peakDay}.`}
        className="h-[220px] w-full sm:h-[260px]"
      >
        <AreaChart width={720} height={260} style={CHART_STYLE} data={trend} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
          <defs>
            <linearGradient id="opsRegistrations" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#d9c6a5" stopOpacity={0.4} />
              <stop offset="100%" stopColor="#d9c6a5" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="opsSubmissions" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7ee7ff" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#7ee7ff" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID_STROKE} vertical={false} />
          <XAxis dataKey="day" tick={AXIS_TICK} axisLine={false} tickLine={false} />
          <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} />
          <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'rgba(217,198,165,0.35)' }} />
          {visible.registrations && (
            <Area
              type="monotone"
              dataKey="registrations"
              name="Registrations"
              stroke="#d9c6a5"
              strokeWidth={2}
              fill="url(#opsRegistrations)"
              isAnimationActive={animation}
            />
          )}
          {visible.submissions && (
            <Area
              type="monotone"
              dataKey="submissions"
              name="Submissions"
              stroke="#7ee7ff"
              strokeWidth={2}
              fill="url(#opsSubmissions)"
              isAnimationActive={animation}
            />
          )}
          {visible.disputes && (
            <Line
              type="monotone"
              dataKey="disputes"
              name="Disputes"
              stroke="#ff6b6b"
              strokeWidth={2}
              dot={false}
              isAnimationActive={animation}
            />
          )}
        </AreaChart>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3 border-t border-white/[0.08] pt-4">
        {[
          { label: 'Total registrations', value: formatNumber(summary.totalRegistrations) },
          { label: 'Peak day', value: summary.peakDay },
          { label: 'Daily average', value: formatNumber(Math.round(summary.averageRegistrations)) },
        ].map((stat) => (
          <div key={stat.label} className="min-w-0">
            <p className="truncate text-[10px] uppercase tracking-[0.12em] text-white/45">{stat.label}</p>
            <MetricText className="mt-1 block truncate font-display text-base font-bold text-white">{stat.value}</MetricText>
          </div>
        ))}
      </div>
    </>
  )
}

export function StatusMix({ data, loading }: { data: CountDatum[]; loading: boolean }) {
  if (loading) return <PanelSkeleton rows={5} className="min-h-[200px]" />
  if (data.length === 0) {
    return <EmptyState title="No tournaments" description="Event status mix appears once tournaments are available." />
  }
  const summary = data.map((item) => `${item.label}: ${item.value}`).join(', ')
  return (
    <div role="img" aria-label={`Chart: tournament status mix. ${summary}.`}>
      <div className="h-[168px] w-full">
        <PieChart width={320} height={168} style={CHART_STYLE}>
          <Pie
            data={data}
            dataKey="value"
            nameKey="label"
            innerRadius={48}
            outerRadius={72}
            paddingAngle={2}
            stroke="var(--deep)"
            strokeWidth={2}
            isAnimationActive={!prefersReducedMotion()}
          >
            {data.map((item, index) => <Cell key={item.key} fill={MIX_COLORS[index % MIX_COLORS.length]} />)}
          </Pie>
          <Tooltip content={<ChartTooltip />} />
        </PieChart>
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
        {data.map((item, index) => (
          <li key={item.key} className="flex min-w-0 items-center gap-2 text-[11px] text-white/65">
            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: MIX_COLORS[index % MIX_COLORS.length] }} />
            <span className="truncate">{item.label}</span>
            <MetricText className="ml-auto font-semibold text-white">{item.value}</MetricText>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function GameMix({ data, loading }: { data: CountDatum[]; loading: boolean }) {
  if (loading) return <PanelSkeleton rows={4} className="min-h-[190px]" />
  if (data.length === 0) {
    return <EmptyState title="No games yet" description="Game distribution appears once tournaments are available." />
  }
  const summary = data.map((item) => `${item.label}: ${item.value}`).join(', ')
  return (
    <div role="img" aria-label={`Chart: tournaments by game. ${summary}.`}>
      <div className="h-[190px] w-full">
        <BarChart width={420} height={190} style={CHART_STYLE} data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
          <CartesianGrid stroke={GRID_STROKE} vertical={false} />
          <XAxis dataKey="label" tick={{ fill: AXIS_TICK.fill, fontSize: 10 }} axisLine={false} tickLine={false} interval={0} />
          <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
          <Bar dataKey="value" name="Tournaments" fill="#8b5cf6" radius={[6, 6, 0, 0]} isAnimationActive={!prefersReducedMotion()} />
        </BarChart>
      </div>
    </div>
  )
}

export function FunnelPanel({ stages, loading }: { stages: FunnelStage[]; loading: boolean }) {
  if (loading) return <PanelSkeleton rows={4} className="min-h-[190px]" />
  if (stages.length === 0) {
    return <EmptyState title="No funnel data" description="Registrations and check-ins will populate the funnel." />
  }
  const first = stages[0].value || 1
  return (
    <div role="img" aria-label={`Chart: registration funnel. ${stages.map((stage) => `${stage.label} ${stage.value}`).join(', ')}.`}>
      <ol className="space-y-3">
        {stages.map((stage, index) => {
          const share = Math.round((stage.value / first) * 100)
          return (
            <li key={stage.label}>
              <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[11px]">
                <span className="truncate text-white/70">{stage.label}</span>
                <MetricText className="font-semibold text-white">{formatNumber(stage.value)}</MetricText>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.min(100, share)}%`, background: index === 0 ? 'var(--champagne)' : 'var(--ice-grad)' }}
                />
              </div>
              <p className="mt-1 text-[10px] text-white/45">{share}% of registered players</p>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export function ReviewLoadPanel({ reviewLoad, metrics, loading }: { reviewLoad: ReviewLoad; metrics?: AdminMetrics; loading: boolean }) {
  if (loading) return <PanelSkeleton rows={4} className="min-h-[190px]" />
  if (
    !metrics ||
    (reviewLoad.pendingResults === 0 &&
      reviewLoad.openDisputes === 0 &&
      reviewLoad.avgReviewMinutes === 0 &&
      reviewLoad.resolutionRate === 0)
  ) {
    return <EmptyState title="No review data" description="Queue and SLA signals will appear once review activity is available." />
  }
  const cells = [
    { label: 'Pending results', value: formatNumber(reviewLoad.pendingResults), icon: FileCheck2, tone: 'text-ember' },
    { label: 'Open disputes', value: formatNumber(reviewLoad.openDisputes), icon: Flag, tone: 'text-violet' },
    { label: 'Avg review', value: `${formatNumber(reviewLoad.avgReviewMinutes)} min`, icon: Timer, tone: 'text-aqua' },
    { label: 'Resolution rate', value: `${formatNumber(reviewLoad.resolutionRate)}%`, icon: ShieldCheck, tone: 'text-champagne' },
  ]
  return (
    <div>
      <dl className="grid grid-cols-2 gap-3">
        {cells.map((cell) => (
          <div key={cell.label} className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-3">
            <dt className="flex items-center gap-2 text-[10px] uppercase tracking-[0.1em] text-white/50">
              <cell.icon aria-hidden="true" className={cn('h-3.5 w-3.5', cell.tone)} />
              <span className="truncate">{cell.label}</span>
            </dt>
            <dd><MetricText className="mt-2 block font-display text-lg font-bold text-white">{cell.value}</MetricText></dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-white/[0.08] pt-3 text-[11px] text-white/55">
        <span className="flex items-center gap-1.5">
          <CalendarDays aria-hidden="true" className="h-3.5 w-3.5 text-champagne" />
          Registrations today <MetricText className="font-semibold text-white">{formatNumber(metrics?.registrationsToday ?? 0)}</MetricText>
        </span>
        <span className="flex items-center gap-1.5">
          <Check aria-hidden="true" className="h-3.5 w-3.5 text-aqua" />
          Check-ins today <MetricText className="font-semibold text-white">{formatNumber(metrics?.checkedInToday ?? 0)}</MetricText>
        </span>
      </div>
    </div>
  )
}

export function PriorityQueue({ items, loading }: { items: PriorityItem[]; loading: boolean }) {
  if (loading) return <PanelSkeleton rows={4} />
  if (items.length === 0) {
    return <EmptyState title="Queue clear" description="No pending results or open disputes need attention." />
  }
  return (
    <ul className="grid gap-2.5 lg:grid-cols-2">
      {items.map((item) => (
        <li key={`${item.kind}-${item.id}`}>
          <Link
            to={item.href}
            className="group flex h-full flex-col gap-1.5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 transition-transform duration-200 hover:-translate-y-0.5 hover:border-champagne/40"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={item.kind === 'dispute' ? 'ember' : 'violet'}>{item.kind}</Badge>
              <span className="text-[10px] text-white/45">{item.status.replace('-', ' ')}</span>
              <span className="text-[10px] text-white/45">· {formatDateTime(item.at)}</span>
              <ArrowRight aria-hidden="true" className="ml-auto h-3.5 w-3.5 text-white/30" />
            </div>
            <p className="truncate text-sm font-semibold text-white">{item.title}</p>
            <p className="truncate text-[11px] text-white/50">{item.detail}</p>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function ActivityStream({ audit, summary, loading }: { audit: AuditEntry[]; summary: CountDatum[]; loading: boolean }) {
  if (loading) return <PanelSkeleton rows={5} />
  if (audit.length === 0) {
    return <EmptyState title="No activity yet" description="Admin actions will appear here." />
  }
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {summary.slice(0, 4).map((item) => (
          <span key={item.key} className="chip !px-2.5 !py-1 !text-[10px]">
            {item.label} <MetricText className="font-semibold text-white">{item.value}</MetricText>
          </span>
        ))}
      </div>
      <ul className="space-y-3.5">
        {audit.slice(0, 5).map((item) => (
          <li key={item.id} className="flex gap-3">
            <span aria-hidden="true" className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', AUDIT_TONES[item.tone])} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-white/85">{item.action} · {item.target}</p>
              <p className="truncate text-[10px] text-white/45">{item.actor} · {formatDateTime(item.at)}</p>
            </div>
            <Clock3 aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0 text-white/30" />
          </li>
        ))}
      </ul>
      <Link to="/admin/audit" className="mt-4 inline-flex items-center gap-1 text-[11px] font-semibold text-volt hover:underline">
        View all →
      </Link>
    </div>
  )
}
