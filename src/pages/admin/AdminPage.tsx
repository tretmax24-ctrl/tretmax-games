import { useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Area, AreaChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  Activity,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FileCheck2,
  Flag,
  Gamepad2,
  Info,
  ListChecks,
  Plus,
  Radio,
  Shield,
  ShieldCheck,
  Timer,
  Trophy,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import { repository } from '@/data'
import { gameById } from '@/data/fixtures/games'
import { modeNote } from '@/lib/modeCopy'
import { queryKeys } from '@/lib/query'
import { cn, formatDateTime, formatNumber } from '@/lib/utils'
import { Badge, Button, EmptyState, StatTile } from '@/components/ui/primitives'
import { PageTransition, prefersReducedMotion } from '@/components/motion/Motion'
import type {
  CompetitionScope,
  DisputeStatus,
  GameId,
  ReviewStatus,
  TournamentFormat,
  TournamentStatus,
} from '@/types'

/* -------------------------------------------------------------------------- */
/* Shared shell                                                               */
/* -------------------------------------------------------------------------- */

const adminTabs = [
  { to: 'overview', label: 'Overview', icon: Activity },
  { to: 'tournaments', label: 'Tournaments', icon: Trophy },
  { to: 'registrations', label: 'Registrations', icon: Users },
  { to: 'results', label: 'Result review', icon: FileCheck2 },
  { to: 'disputes', label: 'Disputes', icon: Flag },
  { to: 'audit', label: 'Activity log', icon: ListChecks },
] as const

function useAdminInvalidate() {
  const queryClient = useQueryClient()
  return () => {
    queryClient.invalidateQueries({ queryKey: ['admin'] })
    queryClient.invalidateQueries({ queryKey: ['tournaments'] })
    queryClient.invalidateQueries({ queryKey: ['notifications'] })
  }
}

function DemoNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-aqua/20 bg-aqua/[0.05] px-4 py-3 text-[11px] leading-relaxed text-white/50">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-aqua" />
      <p>{children}</p>
    </div>
  )
}

function ActionMessage({ message, error }: { message?: string | null; error?: string | null }) {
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

const tournamentStatuses: TournamentStatus[] = ['registering', 'check-in', 'upcoming', 'live', 'completed']

export function AdminPage() {
  return (
    <PageTransition>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="relative mb-8 overflow-hidden">
          <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-violet/20 blur-[90px]" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <Badge tone="violet" dot>Command center</Badge>
                <Badge tone="ember">{modeNote('Local demo · no server RBAC', 'Supabase dev · server RBAC')}</Badge>
              </div>
              <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
                Operations <span className="gradient-text">overview</span>
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/50">
                {modeNote(
                  'Monitor tournaments, confirm registrations, review submitted results and triage disputes. Every action here is local to your browser.',
                  'Monitor tournaments, confirm registrations, review submitted results and triage disputes. Every action here is written to Supabase with a server-side audit trail.',
                )}
              </p>
            </div>
            <Link to="/dashboard">
              <Button variant="ghost" size="sm">Back to player view <ArrowRight className="h-4 w-4" /></Button>
            </Link>
          </div>
        </div>

        <nav className="mb-8 flex gap-1 overflow-x-auto rounded-2xl border border-white/[0.08] bg-white/[0.03] p-1.5">
          {adminTabs.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={`/admin/${to}`}
              className={({ isActive }) =>
                cn(
                  'flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition',
                  isActive ? 'bg-[var(--aurora)] text-ink-950' : 'text-white/55 hover:bg-white/5 hover:text-white',
                )
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </NavLink>
          ))}
        </nav>

        <Routes>
          <Route index element={<Navigate to="/admin/overview" replace />} />
          <Route path="overview" element={<OverviewScreen />} />
          <Route path="tournaments" element={<TournamentsScreen />} />
          <Route path="registrations" element={<RegistrationsScreen />} />
          <Route path="results" element={<ResultsScreen />} />
          <Route path="disputes" element={<DisputesScreen />} />
          <Route path="audit" element={<AuditScreen />} />
          <Route path="*" element={<Navigate to="/admin/overview" replace />} />
        </Routes>
      </div>
    </PageTransition>
  )
}

/* -------------------------------------------------------------------------- */
/* Overview                                                                   */
/* -------------------------------------------------------------------------- */

function OverviewScreen() {
  const { data: metrics } = useQuery({ queryKey: queryKeys.adminMetrics, queryFn: repository.getAdminMetrics })
  const { data: trend } = useQuery({ queryKey: queryKeys.adminTrend, queryFn: repository.getAdminTrend })
  const { data: audit } = useQuery({ queryKey: queryKeys.adminAudit, queryFn: repository.getAdminAudit })
  const { data: submissions } = useQuery({ queryKey: queryKeys.submissions, queryFn: repository.getResultSubmissions })
  const { data: disputes } = useQuery({ queryKey: queryKeys.disputes, queryFn: repository.getDisputes })

  const pending = submissions?.filter((item) => item.status === 'pending') ?? []
  const openDisputes = disputes?.filter((item) => item.status === 'open' || item.status === 'in-review') ?? []

  return (
    <div className="space-y-8">
      <DemoNote>
        {modeNote(
          'Operational counters combine sample fixtures with your local demo actions. They are not live platform statistics.',
          'Operational counters are computed from Supabase rows. Seeded content is sample data; no payments are processed.',
        )}
      </DemoNote>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Registered players" value={formatNumber(metrics?.totalPlayers ?? 0)} icon={<Users className="h-4 w-4" />} gradient="var(--aurora)" />
        <StatTile label="Active tournaments" value={metrics?.activeTournaments ?? 0} icon={<Trophy className="h-4 w-4" />} gradient="linear-gradient(90deg,#35E0FF,#8B5CF6)" />
        <StatTile label="Pending results" value={metrics?.pendingResults ?? 0} icon={<FileCheck2 className="h-4 w-4" />} gradient="linear-gradient(90deg,#8B5CF6,#FF2E7E)" />
        <StatTile label="Open disputes" value={metrics?.openDisputes ?? 0} icon={<Flag className="h-4 w-4" />} gradient="linear-gradient(90deg,#FF5E3A,#FF2E7E)" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Registrations today" value={metrics?.registrationsToday ?? 0} icon={<CalendarDays className="h-4 w-4" />} gradient="linear-gradient(90deg,#C6FF4A,#22C55E)" />
        <StatTile label="Check-ins today" value={metrics?.checkedInToday ?? 0} icon={<ClipboardCheck className="h-4 w-4" />} gradient="linear-gradient(90deg,#35E0FF,#22C55E)" />
        <StatTile label="Dispute resolution" value={`${metrics?.resolutionRate ?? 100}%`} icon={<ShieldCheck className="h-4 w-4" />} gradient="linear-gradient(90deg,#8B5CF6,#C6FF4A)" />
        <StatTile label="Avg review time" value={`${metrics?.avgReviewMinutes ?? 0} min`} icon={<Timer className="h-4 w-4" />} gradient="linear-gradient(90deg,#FF2E7E,#8B5CF6)" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="glass p-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-white">Weekly activity</h2>
              <p className="mt-0.5 text-[11px] text-white/40">Sample operational trend · demo data</p>
            </div>
            <Badge tone="neutral">Last 7 days</Badge>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend ?? []} margin={{ top: 8, right: 8, bottom: 0, left: -22 }}>
                <defs>
                  <linearGradient id="adminRegistrations" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#C6FF4A" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="#C6FF4A" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="adminSubmissions" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#35E0FF" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#35E0FF" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="day" tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'rgba(255,255,255,0.35)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: '#131024', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 14, fontSize: 12 }}
                  labelStyle={{ color: '#fff' }}
                />
                <Area type="monotone" dataKey="registrations" name="Registrations" stroke="#C6FF4A" strokeWidth={2} fill="url(#adminRegistrations)" isAnimationActive={!prefersReducedMotion()} />
                <Area type="monotone" dataKey="submissions" name="Submissions" stroke="#35E0FF" strokeWidth={2} fill="url(#adminSubmissions)" isAnimationActive={!prefersReducedMotion()} />
                <Line type="monotone" dataKey="disputes" name="Disputes" stroke="#FF5E3A" strokeWidth={2} dot={false} isAnimationActive={!prefersReducedMotion()} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="space-y-6">
          <div className="glass-gradient p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">Needs attention</h3>
              <Radio className="h-4 w-4 text-ember" />
            </div>
            <div className="space-y-3">
              <Link to="/admin/results" className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.03] p-4 transition hover:border-violet/40">
                <div>
                  <p className="text-sm font-semibold text-white">{pending.length} result{pending.length === 1 ? '' : 's'} awaiting review</p>
                  <p className="mt-0.5 text-[11px] text-white/40">Evidence metadata ready to inspect</p>
                </div>
                <ArrowRight className="h-4 w-4 text-white/30" />
              </Link>
              <Link to="/admin/disputes" className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.03] p-4 transition hover:border-ember/40">
                <div>
                  <p className="text-sm font-semibold text-white">{openDisputes.length} dispute{openDisputes.length === 1 ? '' : 's'} open</p>
                  <p className="mt-0.5 text-[11px] text-white/40">Moderation queue · sample cases</p>
                </div>
                <ArrowRight className="h-4 w-4 text-white/30" />
              </Link>
            </div>
          </div>

          <div className="glass-gradient p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">Latest activity</h3>
              <Link to="/admin/audit" className="text-[11px] font-semibold text-volt hover:underline">View all →</Link>
            </div>
            <div className="space-y-3">
              {audit?.slice(0, 4).map((item) => (
                <div key={item.id} className="flex gap-3">
                  <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', item.tone === 'ember' ? 'bg-ember' : item.tone === 'volt' ? 'bg-volt' : item.tone === 'aqua' ? 'bg-aqua' : item.tone === 'violet' ? 'bg-violet' : 'bg-white/30')} />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-white/85">{item.action} · {item.target}</p>
                    <p className="text-[10px] text-white/35">{formatDateTime(item.at)}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Tournaments                                                                */
/* -------------------------------------------------------------------------- */

interface TournamentDraft {
  title: string
  description: string
  gameId: GameId
  format: TournamentFormat
  scope: CompetitionScope
  entryType: 'free' | 'paid'
  entryFee: string
  prizePool: string
  maxParticipants: string
  region: string
  registrationDeadline: string
  startDate: string
  endDate: string
  checkInRequired: boolean
}

const localInput = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 16)

const emptyDraft = (): TournamentDraft => ({
  title: '',
  description: '',
  gameId: 'codm',
  format: 'single-elimination',
  scope: 'solo',
  entryType: 'free',
  entryFee: '',
  prizePool: '',
  maxParticipants: '32',
  region: 'Uganda',
  registrationDeadline: localInput(5),
  startDate: localInput(8),
  endDate: localInput(10),
  checkInRequired: true,
})

function TournamentsScreen() {
  const invalidate = useAdminInvalidate()
  const { data: tournaments } = useQuery({ queryKey: queryKeys.tournaments({}), queryFn: () => repository.getTournaments() })
  const [showForm, setShowForm] = useState(false)
  const [draft, setDraft] = useState<TournamentDraft>(emptyDraft)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: (input: TournamentDraft) =>
      repository.createTournamentAsAdmin({
        title: input.title,
        description: input.description,
        gameId: input.gameId,
        format: input.format,
        scope: input.scope,
        entryType: input.entryType,
        entryFee: Number(input.entryFee) || 0,
        prizePool: Number(input.prizePool) || 0,
        maxParticipants: Number(input.maxParticipants) || 32,
        region: input.region,
        registrationDeadline: new Date(input.registrationDeadline).toISOString(),
        startDate: new Date(input.startDate).toISOString(),
        endDate: new Date(input.endDate).toISOString(),
        checkInRequired: input.checkInRequired,
      }),
    onSuccess: (created) => {
      invalidate()
      setDraft(emptyDraft())
      setShowForm(false)
      setError(null)
      setMessage(`${created.title} ${modeNote('created locally.', 'created in Supabase.')}`)
    },
    onError: (err: Error) => setError(err.message),
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TournamentStatus }) => repository.updateTournamentStatus(id, status),
    onSuccess: (updated) => {
      invalidate()
      setError(null)
      setMessage(`${updated.title} moved to ${updated.status}.`)
    },
    onError: (err: Error) => setError(err.message),
  })

  const set = <K extends keyof TournamentDraft>(key: K, value: TournamentDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }))

  return (
    <div className="space-y-6">
      <DemoNote>
        {modeNote(
          'Tournament creation and status changes persist in this browser only. Entry fees and prize pools are sample configuration — no payments are processed.',
          'Tournament creation and status changes are written to Supabase. Entry fees and prize pools are descriptive sample configuration — no payments are processed.',
        )}
      </DemoNote>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Manage tournaments</h2>
          <p className="mt-1 text-xs text-white/45">
            {tournaments?.length ?? 0} events in {modeNote('the local catalogue', 'the Supabase catalogue')}
          </p>
        </div>
        <Button size="sm" onClick={() => setShowForm((value) => !value)}>
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showForm ? 'Close form' : 'Create tournament'}
        </Button>
      </div>

      <ActionMessage message={message} error={error} />

      {showForm && (
        <form
          className="glass-gradient p-6"
          onSubmit={(event) => {
            event.preventDefault()
            setMessage(null)
            if (draft.title.trim().length < 4) return setError('Give the tournament a title of at least 4 characters.')
            if (new Date(draft.endDate) <= new Date(draft.startDate)) return setError('End date must be after the start date.')
            createMutation.mutate(draft)
          }}
        >
          <div className="mb-5 flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-volt/15 text-volt"><Plus className="h-4 w-4" /></span>
            <div>
              <h3 className="font-display text-base font-bold text-white">New tournament</h3>
              <p className="text-[11px] text-white/40">{modeNote('Adds an event to the local demo catalogue.', 'Adds an event to the Supabase tournament catalogue.')}</p>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <label className="block md:col-span-2">
              <span className="mb-1.5 block text-xs font-medium text-white/60">Title</span>
              <input className="field" value={draft.title} onChange={(event) => set('title', event.target.value)} placeholder="e.g. Kampala Winter Cup" required />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-white/60">Game</span>
              <select className="field" value={draft.gameId} onChange={(event) => set('gameId', event.target.value as GameId)}>
                {Object.values(gameById).map((game) => <option key={game.id} value={game.id}>{game.shortName}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-white/60">Format</span>
              <select className="field" value={draft.format} onChange={(event) => set('format', event.target.value as TournamentFormat)}>
                {(['single-elimination', 'double-elimination', 'round-robin', 'battle-royale', 'league', 'squad', 'team-deathmatch'] as TournamentFormat[]).map((format) => (
                  <option key={format} value={format}>{format.replace(/-/g, ' ')}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-white/60">Scope</span>
              <select className="field" value={draft.scope} onChange={(event) => set('scope', event.target.value as CompetitionScope)}>
                <option value="solo">Solo</option><option value="team">Team</option><option value="both">Both</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-white/60">Entry type</span>
              <select className="field" value={draft.entryType} onChange={(event) => set('entryType', event.target.value as 'free' | 'paid')}>
                <option value="free">Free</option><option value="paid">Paid (demo config)</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-white/60">Entry fee (UGX)</span>
              <input className="field" type="number" min="0" value={draft.entryFee} onChange={(event) => set('entryFee', event.target.value)} disabled={draft.entryType === 'free'} placeholder="0" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-white/60">Prize pool (UGX)</span>
              <input className="field" type="number" min="0" value={draft.prizePool} onChange={(event) => set('prizePool', event.target.value)} placeholder="0" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-white/60">Max participants</span>
              <input className="field" type="number" min="2" value={draft.maxParticipants} onChange={(event) => set('maxParticipants', event.target.value)} required />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-white/60">Region</span>
              <input className="field" value={draft.region} onChange={(event) => set('region', event.target.value)} />
            </label>
            <label className="block md:col-span-2">
              <span className="mb-1.5 block text-xs font-medium text-white/60">Description</span>
              <textarea className="field min-h-[92px] resize-y" value={draft.description} onChange={(event) => set('description', event.target.value)} placeholder="Tell players what this event is about." />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-white/60">Registration deadline</span>
              <input className="field" type="datetime-local" value={draft.registrationDeadline} onChange={(event) => set('registrationDeadline', event.target.value)} required />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-white/60">Starts</span>
              <input className="field" type="datetime-local" value={draft.startDate} onChange={(event) => set('startDate', event.target.value)} required />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-white/60">Ends</span>
              <input className="field" type="datetime-local" value={draft.endDate} onChange={(event) => set('endDate', event.target.value)} required />
            </label>
            <label className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs text-white/70 md:col-span-3">
              <input type="checkbox" className="h-4 w-4 accent-[#C6FF4A]" checked={draft.checkInRequired} onChange={(event) => set('checkInRequired', event.target.checked)} />
              Require check-in before match day
            </label>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={createMutation.isPending}>Create event</Button>
          </div>
        </form>
      )}

      <div className="glass overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-white/[0.08] bg-white/[0.03] text-[10px] uppercase tracking-wider text-white/40">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Tournament</th>
                <th className="px-4 py-3.5 font-semibold">Game</th>
                <th className="px-4 py-3.5 font-semibold">Status</th>
                <th className="px-4 py-3.5 font-semibold">Entries</th>
                <th className="px-4 py-3.5 font-semibold">Starts</th>
              </tr>
            </thead>
            <tbody>
              {tournaments?.map((event) => (
                <tr key={event.id} className="border-b border-white/[0.05] last:border-0 hover:bg-white/[0.02]">
                  <td className="px-5 py-4">
                    <p className="font-semibold text-white">{event.title}</p>
                    <p className="mt-0.5 text-[10px] text-white/35">{event.region} · {event.id}</p>
                  </td>
                  <td className="px-4 py-4 text-white/60">{gameById[event.gameId]?.shortName ?? event.gameId}</td>
                  <td className="px-4 py-4">
                    <select
                      className="rounded-lg border border-white/10 bg-ink-900 px-2.5 py-1.5 text-[11px] text-white/80 focus:border-volt/50 focus:outline-none"
                      value={event.status}
                      disabled={statusMutation.isPending}
                      onChange={(selected) => statusMutation.mutate({ id: event.id, status: selected.target.value as TournamentStatus })}
                      aria-label={`Change status for ${event.title}`}
                    >
                      {tournamentStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-2">
                      <span className="text-white/70">{event.currentParticipants}/{event.maxParticipants}</span>
                      <span className="h-1 w-16 overflow-hidden rounded-full bg-white/10">
                        <span className="block h-full rounded-full bg-[var(--aurora)]" style={{ width: `${Math.min(100, (event.currentParticipants / event.maxParticipants) * 100)}%` }} />
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-4 text-white/50">{formatDateTime(event.startDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Registrations                                                              */
/* -------------------------------------------------------------------------- */

function RegistrationsScreen() {
  const invalidate = useAdminInvalidate()
  const { data: tournaments } = useQuery({ queryKey: queryKeys.tournaments({}), queryFn: () => repository.getTournaments() })
  const { data: players } = useQuery({ queryKey: queryKeys.players, queryFn: repository.getPlayers })
  const [selectedId, setSelectedId] = useState<string>('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const selected = tournaments?.find((item) => item.id === selectedId) ?? tournaments?.[0]
  const playerMap = Object.fromEntries((players ?? []).map((player) => [player.id, player]))

  const checkInMutation = useMutation({
    mutationFn: ({ tournamentId, playerId }: { tournamentId: string; playerId: string }) =>
      repository.adminCheckIn(tournamentId, playerId),
    onSuccess: () => {
      invalidate()
      setError(null)
      setMessage('Check-in confirmed and player notified.')
    },
    onError: (err: Error) => setError(err.message),
  })

  if (!selected) {
    return <EmptyState title="No tournaments yet" description="Create one from the Tournaments tab to manage registrations." />
  }

  const checkedIn = selected.checkedInPlayerIds.length
  const pendingCheckIn = Math.max(0, selected.registeredPlayerIds.length - checkedIn)

  return (
    <div className="space-y-6">
      <DemoNote>
        {modeNote(
          'The participant list combines sample entries with registrations made in this browser. Confirming check-in here writes to local state and creates a demo notification.',
          'The participant list comes from Supabase registration and check-in rows. Confirming check-in here writes to Supabase and is checked against tournament rules on the server.',
        )}
      </DemoNote>

      <div className="glass-gradient flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-aqua/15 text-aqua"><Users className="h-5 w-5" /></span>
          <div>
            <label htmlFor="admin-event-select" className="block text-[10px] font-bold uppercase tracking-wider text-white/40">Selected event</label>
            <select
              id="admin-event-select"
              className="mt-1 max-w-xs rounded-lg border border-white/10 bg-ink-900 px-3 py-1.5 text-sm font-semibold text-white focus:border-volt/50 focus:outline-none"
              value={selected.id}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              {tournaments?.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 text-xs">
          <span className="chip">{selected.registeredPlayerIds.length} registered</span>
          <span className="chip border-aqua/30 text-aqua">{checkedIn} checked in</span>
          <span className="chip border-ember/30 text-ember">{pendingCheckIn} pending</span>
        </div>
      </div>

      <ActionMessage message={message} error={error} />

      <div className="glass overflow-hidden">
        <div className="border-b border-white/[0.08] px-5 py-4">
          <h3 className="font-display text-base font-bold text-white">Participant check-in</h3>
          <p className="mt-0.5 text-[11px] text-white/40">{selected.title}</p>
        </div>
        {selected.registeredPlayerIds.length === 0 ? (
          <div className="p-8"><EmptyState title="No registrations yet" description="Players who register from the player view will appear here." /></div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {selected.registeredPlayerIds.map((id) => {
              const player = playerMap[id]
              const isCheckedIn = selected.checkedInPlayerIds.includes(id)
              return (
                <div key={id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-xl text-xs font-bold text-white" style={{ background: player?.avatarGradient ?? 'var(--aurora)' }}>
                      {(player?.handle ?? id).slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-white">@{player?.handle ?? id}</p>
                      <p className="text-[10px] text-white/35">{player?.city ?? 'Uganda'} · {id}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {isCheckedIn ? (
                      <Badge tone="aqua" dot>Checked in</Badge>
                    ) : (
                      <>
                        <Badge tone="ember">Awaiting check-in</Badge>
                        <Button
                          size="sm"
                          variant="outline-volt"
                          loading={checkInMutation.isPending}
                          onClick={() => {
                            setMessage(null)
                            checkInMutation.mutate({ tournamentId: selected.id, playerId: id })
                          }}
                        >
                          <Check className="h-3.5 w-3.5" /> Confirm
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Result review                                                              */
/* -------------------------------------------------------------------------- */

function ResultsScreen() {
  const invalidate = useAdminInvalidate()
  const { data: submissions } = useQuery({ queryKey: queryKeys.submissions, queryFn: repository.getResultSubmissions })
  const [filter, setFilter] = useState<ReviewStatus | 'all'>('pending')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const reviewMutation = useMutation({
    mutationFn: ({ id, decision, note }: { id: string; decision: 'approved' | 'rejected'; note: string }) =>
      repository.reviewResultSubmission(id, decision, note),
    onSuccess: (result) => {
      invalidate()
      setError(null)
      setMessage(`Result ${result.status} for ${result.tournamentTitle}.`)
    },
    onError: (err: Error) => setError(err.message),
  })

  const visible = submissions?.filter((item) => filter === 'all' || item.status === filter) ?? []

  return (
    <div className="space-y-6">
      <DemoNote>
        {modeNote(
          'Submitted scores and evidence notes are sample data. Approving or rejecting writes a local decision and an audit entry — no standings are published to a server.',
          'Submitted scores and evidence notes are seeded sample data. Approving or rejecting writes a Supabase decision and appends a server-side audit entry — no standings are published publicly.',
        )}
      </DemoNote>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Result submissions</h2>
          <p className="mt-1 text-xs text-white/45">Review score reports against the supplied evidence metadata.</p>
        </div>
        <div className="flex gap-1 rounded-xl border border-white/[0.08] bg-white/[0.03] p-1">
          {(['pending', 'approved', 'rejected', 'all'] as const).map((option) => (
            <button
              key={option}
              onClick={() => setFilter(option)}
              className={cn('rounded-lg px-3 py-1.5 text-[11px] font-semibold capitalize transition', filter === option ? 'bg-[var(--aurora)] text-ink-950' : 'text-white/50 hover:text-white')}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      <ActionMessage message={message} error={error} />

      {visible.length === 0 ? (
        <EmptyState title="Nothing here" description="No result submissions match this filter." icon={<FileCheck2 className="h-6 w-6" />} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {visible.map((item) => (
            <div key={item.id} className="glass-gradient flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-volt/80">{gameById[item.gameId]?.shortName} · {item.matchLabel}</p>
                  <h3 className="mt-1 font-display text-base font-bold text-white">{item.tournamentTitle}</h3>
                </div>
                <Badge tone={item.status === 'pending' ? 'ember' : item.status === 'approved' ? 'volt' : 'neutral'}>
                  {item.status}
                </Badge>
              </div>

              <div className="mt-4 flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-4 py-3">
                <span className="flex-1 text-right text-sm font-semibold text-white">{item.submittedBy}</span>
                <span className="rounded-lg bg-[var(--aurora)] px-2.5 py-1 font-display text-xs font-bold text-ink-950">{item.submittedScore}</span>
                <span className="flex-1 text-sm font-semibold text-white">{item.opponent}</span>
              </div>

              <div className="mt-4 space-y-2 text-[11px] leading-relaxed text-white/45">
                <p className="flex gap-2"><FileCheck2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-aqua" />{item.evidenceNote}</p>
                <p className="flex gap-2"><Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/30" />Submitted {formatDateTime(item.submittedAt)}</p>
                {item.reviewNote && <p className="flex gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-volt" />Review: {item.reviewNote}</p>}
              </div>

              {item.status === 'pending' && (
                <div className="mt-5 space-y-3 border-t border-white/[0.08] pt-4">
                  <textarea
                    className="field min-h-[68px] resize-y text-xs"
                    placeholder="Review note (required) — what did you check?"
                    value={notes[item.id] ?? ''}
                    onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      loading={reviewMutation.isPending}
                      onClick={() => {
                        setMessage(null)
                        reviewMutation.mutate({ id: item.id, decision: 'approved', note: notes[item.id] ?? '' })
                      }}
                    >
                      <Check className="h-3.5 w-3.5" /> Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={reviewMutation.isPending}
                      onClick={() => {
                        setMessage(null)
                        reviewMutation.mutate({ id: item.id, decision: 'rejected', note: notes[item.id] ?? '' })
                      }}
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Disputes                                                                   */
/* -------------------------------------------------------------------------- */

const disputeTone: Record<DisputeStatus, 'volt' | 'aqua' | 'violet' | 'ember' | 'neutral'> = {
  open: 'ember',
  'in-review': 'violet',
  resolved: 'volt',
  dismissed: 'neutral',
}

function DisputesScreen() {
  const invalidate = useAdminInvalidate()
  const { data: disputes } = useQuery({ queryKey: queryKeys.disputes, queryFn: repository.getDisputes })
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const updateMutation = useMutation({
    mutationFn: ({ id, status, note }: { id: string; status: DisputeStatus; note?: string }) =>
      repository.updateDisputeStatus(id, status, note),
    onSuccess: (dispute) => {
      invalidate()
      setError(null)
      setMessage(`Dispute ${dispute.id} moved to ${dispute.status}.`)
    },
    onError: (err: Error) => setError(err.message),
  })

  return (
    <div className="space-y-6">
      <DemoNote>
        This is a sample moderation queue. There is no automated anti-cheat, evidence upload or binding ruling system — decisions are local demo state only.
      </DemoNote>

      <div>
        <h2 className="font-display text-xl font-bold text-white">Dispute queue</h2>
        <p className="mt-1 text-xs text-white/45">Triage reported issues and record a sample resolution.</p>
      </div>

      <ActionMessage message={message} error={error} />

      {disputes?.length === 0 ? (
        <EmptyState title="Queue clear" description="No sample disputes are currently open." icon={<ShieldCheck className="h-6 w-6" />} />
      ) : (
        <div className="space-y-4">
          {disputes?.map((item) => (
            <div key={item.id} className="glass-gradient p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={disputeTone[item.status]} dot>{item.status.replace('-', ' ')}</Badge>
                    <span className="text-[10px] text-white/30">{item.id}</span>
                  </div>
                  <h3 className="mt-2 font-display text-base font-bold text-white">{item.reason} · {item.tournamentTitle}</h3>
                  <p className="mt-1 text-xs text-white/50">{item.openedBy} reported {item.against} · opened {formatDateTime(item.createdAt)}</p>
                </div>
                <span className="flex items-center gap-1.5 text-[10px] text-white/35"><Clock3 className="h-3 w-3" /> updated {formatDateTime(item.updatedAt)}</span>
              </div>

              <p className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.03] px-4 py-3 text-xs leading-relaxed text-white/60">{item.detail}</p>
              {item.resolutionNote && (
                <p className="mt-2 flex gap-2 text-[11px] leading-relaxed text-volt/80"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Resolution: {item.resolutionNote}</p>
              )}

              {item.status !== 'resolved' && item.status !== 'dismissed' && (
                <div className="mt-5 space-y-3 border-t border-white/[0.08] pt-4">
                  <textarea
                    className="field min-h-[64px] resize-y text-xs"
                    placeholder="Resolution note (required to close) — what did you verify?"
                    value={notes[item.id] ?? ''}
                    onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                  />
                  <div className="flex flex-wrap gap-2">
                    {item.status === 'open' && (
                      <Button size="sm" variant="ghost" loading={updateMutation.isPending} onClick={() => updateMutation.mutate({ id: item.id, status: 'in-review' })}>
                        <Shield className="h-3.5 w-3.5" /> Start review
                      </Button>
                    )}
                    <Button size="sm" loading={updateMutation.isPending} onClick={() => updateMutation.mutate({ id: item.id, status: 'resolved', note: notes[item.id] ?? '' })}>
                      <Check className="h-3.5 w-3.5" /> Resolve
                    </Button>
                    <Button size="sm" variant="ghost" loading={updateMutation.isPending} onClick={() => updateMutation.mutate({ id: item.id, status: 'dismissed', note: notes[item.id] ?? '' })}>
                      <X className="h-3.5 w-3.5" /> Dismiss
                    </Button>
                  </div>
                </div>
              )}

              {(item.status === 'resolved' || item.status === 'dismissed') && (
                <div className="mt-4 border-t border-white/[0.08] pt-4">
                  <Button size="sm" variant="ghost" loading={updateMutation.isPending} onClick={() => updateMutation.mutate({ id: item.id, status: 'open' })}>
                    Reopen case
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Activity log                                                               */
/* -------------------------------------------------------------------------- */

function AuditScreen() {
  const { data: audit } = useQuery({ queryKey: queryKeys.adminAudit, queryFn: repository.getAdminAudit })

  return (
    <div className="space-y-6">
      <DemoNote>
        {modeNote(
          'The audit trail records local admin actions from this browser plus sample seed events. It is not an immutable server-side log.',
          'The audit trail is written by database triggers on admin mutations. Seeded events are sample data; the log has no client update or delete path.',
        )}
      </DemoNote>

      <div>
        <h2 className="font-display text-xl font-bold text-white">Activity log</h2>
        <p className="mt-1 text-xs text-white/45">
          {modeNote('Every local moderation and organiser action, newest first.', 'Every server-recorded moderation and organiser action, newest first.')}
        </p>
      </div>

      <div className="glass p-6">
        {audit?.length === 0 ? (
          <EmptyState title="No activity yet" description="Admin actions will appear here." icon={<ListChecks className="h-6 w-6" />} />
        ) : (
          <div className="space-y-0">
            {audit?.map((item, index) => (
              <div key={item.id} className="relative flex gap-4 pb-6 last:pb-0">
                {index < (audit?.length ?? 0) - 1 && <span className="absolute left-[9px] top-5 h-full w-px bg-white/[0.08]" />}
                <span className={cn(
                  'relative z-10 mt-1 h-4 w-4 shrink-0 rounded-full border-2 border-ink-900',
                  item.tone === 'volt' ? 'bg-volt' : item.tone === 'ember' ? 'bg-ember' : item.tone === 'aqua' ? 'bg-aqua' : item.tone === 'violet' ? 'bg-violet' : 'bg-white/30',
                )} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-white">{item.action}</p>
                    <span className="text-[10px] text-white/30">· {item.actor}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-white/55">{item.target}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-white/40">{item.detail}</p>
                  <p className="mt-1.5 flex items-center gap-1 text-[10px] text-white/30"><Clock3 className="h-2.5 w-2.5" />{formatDateTime(item.at)}</p>
                </div>
                <Gamepad2 className="hidden h-4 w-4 text-white/10 sm:block" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
