import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { repository } from '@/data'
import { gameById } from '@/data/fixtures/games'
import { deriveAdminAnalytics } from '@/lib/adminAnalytics'
import { modeNote } from '@/lib/modeCopy'
import { queryKeys } from '@/lib/query'
import { formatDateTime } from '@/lib/utils'
import { AdminPanel, ActionMessage, DemoNote, MetricText } from '@/components/admin/AdminPrimitives'
import { Badge, Button } from '@/components/ui/primitives'
import { useAdminInvalidate } from './useAdminInvalidate'
import type { CompetitionScope, GameId, TournamentFormat, TournamentStatus } from '@/types'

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

const tournamentStatuses: TournamentStatus[] = ['registering', 'check-in', 'upcoming', 'live', 'completed']

export function TournamentsScreen() {
  const invalidate = useAdminInvalidate()
  const { data: tournaments } = useQuery({ queryKey: queryKeys.tournaments({}), queryFn: () => repository.getTournaments() })
  const [showForm, setShowForm] = useState(false)
  const [draft, setDraft] = useState<TournamentDraft>(emptyDraft)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<TournamentStatus | 'all'>('all')
  const [gameFilter, setGameFilter] = useState<GameId | 'all'>('all')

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

  const health = deriveAdminAnalytics({ tournaments })
  const healthStats = [
    { label: 'Total events', value: tournaments?.length ?? 0, tone: 'violet' as const },
    { label: 'Live events', value: health.statusMix.reduce((sum, item) => (item.key === 'live' ? sum + item.value : sum), 0), tone: 'aqua' as const },
    {
      label: 'At 80%+ capacity',
      value:
        tournaments?.filter((event) => event.maxParticipants > 0 && event.currentParticipants / event.maxParticipants >= 0.8).length ?? 0,
      tone: 'ember' as const,
    },
    { label: 'Registrations', value: tournaments?.reduce((sum, event) => sum + event.registeredPlayerIds.length, 0) ?? 0, tone: 'volt' as const },
  ]
  const filtered = (tournaments ?? []).filter(
    (event) =>
      (statusFilter === 'all' || event.status === statusFilter) &&
      (gameFilter === 'all' || event.gameId === gameFilter),
  )

  return (
    <div className="space-y-6" data-admin-screen="tournaments">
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

      <AdminPanel title="Event health" subtitle="Catalogue figures for the current tournament list">
        <div className="flex flex-wrap items-center gap-4">
          {healthStats.map((stat) => (
            <div key={stat.label} data-admin-stat className="flex items-center gap-3">
              <Badge tone={stat.tone}>{stat.label}</Badge>
              <MetricText className="font-display text-xl font-bold text-white">{stat.value}</MetricText>
            </div>
          ))}
        </div>
      </AdminPanel>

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

      <div className="glass overflow-hidden" data-admin-table>
        <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.08] px-5 py-4">
          <label htmlFor="admin-tournament-status-filter" className="text-[10px] font-bold uppercase tracking-wider text-white/40">Filter by status</label>
          <select
            id="admin-tournament-status-filter"
            className="field"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as TournamentStatus | 'all')}
          >
            <option value="all">All statuses</option>
            {tournamentStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
          <label htmlFor="admin-tournament-game-filter" className="text-[10px] font-bold uppercase tracking-wider text-white/40">Filter by game</label>
          <select
            id="admin-tournament-game-filter"
            className="field"
            value={gameFilter}
            onChange={(event) => setGameFilter(event.target.value as GameId | 'all')}
          >
            <option value="all">All games</option>
            {Object.values(gameById).map((game) => <option key={game.id} value={game.id}>{game.shortName}</option>)}
          </select>
        </div>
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
              {filtered.map((event) => {
                const capacity = event.maxParticipants > 0 ? Math.min(100, Math.round((event.currentParticipants / event.maxParticipants) * 100)) : 0
                return (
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
                          <span className="block h-full rounded-full bg-[var(--aurora)]" style={{ width: `${capacity}%` }} />
                        </span>
                        <MetricText className="w-8 text-right text-[11px] text-white/60">{capacity}%</MetricText>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-white/50">{formatDateTime(event.startDate)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
