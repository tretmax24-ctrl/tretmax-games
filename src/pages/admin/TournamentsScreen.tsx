import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Plus, X } from 'lucide-react'
import { repository } from '@/data'
import { gameById } from '@/data/fixtures/games'
import { deriveAdminAnalytics } from '@/lib/adminAnalytics'
import { useAccess } from '@/lib/access'
import { modeNote } from '@/lib/modeCopy'
import { queryKeys } from '@/lib/query'
import { formatDateTime } from '@/lib/utils'
import { AdminPanel, ActionMessage, ControlNote, MetricText } from '@/components/admin/AdminPrimitives'
import { Badge, Button, ErrorState } from '@/components/ui/primitives'
import { useAdminInvalidate } from './useAdminInvalidate'
import type { CompetitionScope, GameId, Tournament, TournamentFormat, TournamentStatus } from '@/types'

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
  rulesText: string
  eligibilityText: string
  featured: boolean
  expectedVersion: number
  capacityReductionReason: string
}

const localInput = (iso: string) => {
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return ''
  // `datetime-local` expects local wall time; shift off the UTC offset.
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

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
  registrationDeadline: localInput(new Date(Date.now() + 5 * 86_400_000).toISOString()),
  startDate: localInput(new Date(Date.now() + 8 * 86_400_000).toISOString()),
  endDate: localInput(new Date(Date.now() + 10 * 86_400_000).toISOString()),
  checkInRequired: true,
  rulesText: '',
  eligibilityText: '',
  featured: false,
  expectedVersion: 1,
  capacityReductionReason: '',
})

const draftFromTournament = (tournament: Tournament): TournamentDraft => ({
  title: tournament.title,
  description: tournament.description,
  gameId: tournament.gameId,
  format: tournament.format,
  scope: tournament.scope,
  entryType: tournament.entryType,
  entryFee: String(tournament.entryFee),
  prizePool: String(tournament.prizePool),
  maxParticipants: String(tournament.maxParticipants),
  region: tournament.region,
  registrationDeadline: localInput(tournament.registrationDeadline),
  startDate: localInput(tournament.startDate),
  endDate: localInput(tournament.endDate),
  checkInRequired: tournament.checkInRequired,
  rulesText: tournament.rules.join('\n'),
  eligibilityText: tournament.eligibility.join('\n'),
  featured: tournament.featured,
  expectedVersion: tournament.version,
  capacityReductionReason: '',
})

const lines = (value: string) => value.split('\n').map((item) => item.trim()).filter(Boolean)

const tournamentStatuses: TournamentStatus[] = ['registering', 'check-in', 'upcoming', 'live', 'completed']

export function TournamentsScreen() {
  const invalidate = useAdminInvalidate()
  const access = useAccess()
  const { data: tournaments, isError, refetch } = useQuery({ queryKey: queryKeys.tournaments({}), queryFn: () => repository.getTournaments() })
  const { data: snapshots } = useQuery({
    queryKey: queryKeys.standingSnapshots(),
    queryFn: () => repository.getStandingSnapshots(),
  })
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<TournamentDraft>(emptyDraft)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<TournamentStatus | 'all'>('all')
  const [gameFilter, setGameFilter] = useState<GameId | 'all'>('all')
  const [governanceStatus, setGovernanceStatus] = useState('')

  const editTarget = editingId ? tournaments?.find((item) => item.id === editingId) : undefined
  const conflictInput = editingId
    ? {
        gameId: draft.gameId,
        region: draft.region,
        startsAt: new Date(draft.startDate).toISOString(),
        endsAt: new Date(draft.endDate).toISOString(),
        excludeTournamentId: editingId,
      }
    : undefined
  const { data: conflicts } = useQuery({
    queryKey: queryKeys.schedulingConflicts(conflictInput),
    queryFn: () => repository.findSchedulingConflicts(conflictInput!),
    enabled: Boolean(showForm && conflictInput),
  })

  const resetForm = () => {
    setDraft(emptyDraft())
    setEditingId(null)
    setShowForm(false)
  }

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
        rules: lines(input.rulesText),
        eligibility: lines(input.eligibilityText),
      }),
    onSuccess: (created) => {
      invalidate()
      resetForm()
      setError(null)
      setMessage(`${created.title} ${modeNote('created locally.', 'created in Supabase.')}`)
    },
    onError: (err: Error) => setError(err.message),
  })

  const updateMutation = useMutation({
    mutationFn: (input: TournamentDraft) =>
      repository.updateTournamentAsAdmin(editingId!, {
        expectedVersion: input.expectedVersion,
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
        rules: lines(input.rulesText),
        eligibility: lines(input.eligibilityText),
        featured: input.featured,
        capacityReductionReason: input.capacityReductionReason,
      }),
    onSuccess: (updated) => {
      invalidate()
      resetForm()
      setError(null)
      setMessage(`${updated.title} saved at version ${updated.version}.`)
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

  const publishMutation = useMutation({
    mutationFn: (id: string) => repository.publishStandings(id, 'Operations Admin'),
    onSuccess: (snapshot) => {
      invalidate()
      setError(null)
      setMessage(`${snapshot.title} standings published at ${snapshot.id}.`)
    },
    onError: (err: Error) => setError(err.message),
  })

  const deletionRequestMutation = useMutation({
    mutationFn: (event: Tournament) => repository.createApprovalRequest({
      action: 'tournament-deletion',
      targetRef: event.id,
      detail: event.title,
      requestedBy: access.playerId ?? 'owner',
    }),
    onSuccess: (request) => {
      invalidate()
      setGovernanceStatus(`${request.id} · deletion requested for owner approval.`)
    },
    onError: (err: Error) => setGovernanceStatus(err.message),
  })

  if (isError) {
    return (
      <div data-admin-screen="tournaments">
        <ErrorState message="Tournaments could not be loaded." onRetry={() => void refetch()} />
      </div>
    )
  }

  const set = <K extends keyof TournamentDraft>(key: K, value: TournamentDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }))

  const openEdit = (tournament: Tournament) => {
    setMessage(null)
    setError(null)
    setEditingId(tournament.id)
    setDraft(draftFromTournament(tournament))
    setShowForm(true)
  }

  const reloadEvent = async () => {
    if (!editingId) return
    const fresh = await repository.getTournament(editingId)
    if (fresh) setDraft(draftFromTournament(fresh))
    setError(null)
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setMessage(null)
    setError(null)
    if (draft.title.trim().length < 4) return setError('Give the tournament a title of at least 4 characters.')
    if (new Date(draft.endDate) <= new Date(draft.startDate)) return setError('End date must be after the start date.')
    if (editingId && editTarget) {
      const capacity = Number(draft.maxParticipants) || 32
      if (capacity < editTarget.registeredPlayerIds.length && !draft.capacityReductionReason.trim()) {
        return setError('A capacity reduction reason is required.')
      }
      updateMutation.mutate(draft)
      return
    }
    createMutation.mutate(draft)
  }

  const health = deriveAdminAnalytics({ tournaments })
  const healthStats = [
    { label: 'Total events', value: tournaments?.length ?? 0, tone: 'neutral' as const },
    { label: 'Live events', value: health.statusMix.reduce((sum, item) => (item.key === 'live' ? sum + item.value : sum), 0), tone: 'success' as const },
    {
      label: 'At 80%+ capacity',
      value:
        tournaments?.filter((event) => event.maxParticipants > 0 && event.currentParticipants / event.maxParticipants >= 0.8).length ?? 0,
      tone: 'warning' as const,
    },
    { label: 'Registrations', value: tournaments?.reduce((sum, event) => sum + event.registeredPlayerIds.length, 0) ?? 0, tone: 'info' as const },
  ]
  const filtered = (tournaments ?? []).filter(
    (event) =>
      (statusFilter === 'all' || event.status === statusFilter) &&
      (gameFilter === 'all' || event.gameId === gameFilter),
  )
  const publishedByTournament = new Map((snapshots ?? []).map((snapshot) => [snapshot.tournamentId, snapshot]))
  const isStale = error?.startsWith('Tournament changed while you were editing')
  const isPending = createMutation.isPending || updateMutation.isPending

  return (
    <div className="space-y-6" data-admin-screen="tournaments">
      <ControlNote>
        {modeNote(
          'Event changes persist in this local workspace. Fees and prize pools are descriptive only.',
          'Event changes are written to Supabase. Fees and prize pools are descriptive only.',
        )}
      </ControlNote>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-text">Manage tournaments</h2>
          <p className="mt-1 text-xs text-muted">
            {tournaments?.length ?? 0} events in {modeNote('the local catalogue', 'the Supabase catalogue')}
          </p>
        </div>
        <Button size="sm" onClick={() => {
          if (showForm) resetForm()
          else { setError(null); setMessage(null); setEditingId(null); setDraft(emptyDraft()); setShowForm(true) }
        }}>
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showForm ? 'Close form' : 'Create tournament'}
        </Button>
      </div>

      <AdminPanel title="Event health" subtitle="Catalogue figures for the current tournament list">
        <div className="flex flex-wrap items-center gap-4">
          {healthStats.map((stat) => (
            <div key={stat.label} data-admin-stat className="flex items-center gap-3">
              <Badge tone={stat.tone}>{stat.label}</Badge>
              <MetricText className="font-display text-xl font-bold text-text">{stat.value}</MetricText>
            </div>
          ))}
        </div>
      </AdminPanel>

      <ActionMessage message={message} error={isStale ? null : error} />
      <p data-testid="tournament-governance-status" role="status" aria-live="polite" className="text-xs text-muted">
        {governanceStatus}
      </p>

      {showForm && (
        <form className="rounded-r5 border border-line bg-surface p-6 shadow-panel" onSubmit={submit}>
          <div className="mb-5 flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-r4 border border-line bg-elevated text-info"><Plus className="h-4 w-4" /></span>
            <div>
              <h3 className="font-display text-base font-bold text-text">{editingId ? 'Edit tournament' : 'New tournament'}</h3>
              <p className="text-xs text-muted">
                {editingId
                  ? modeNote('Saves the edited event in this local workspace.', 'Saves the edited event in Supabase.')
                  : modeNote('Adds an event to the local workspace.', 'Adds an event to the Supabase tournament catalogue.')}
              </p>
            </div>
          </div>

          {Boolean(conflicts?.length) && (
            <p role="status" className="mb-4 rounded-r4 border border-danger bg-danger/10 px-4 py-3 text-xs text-danger">
              Scheduling conflict: overlaps {conflicts![0].label}. You can still save.
            </p>
          )}
          {isStale && (
            <div className="mb-4 flex items-center gap-3 rounded-r4 border border-danger bg-danger/10 px-4 py-3">
              <p role="alert" className="text-xs text-danger">
                Tournament changed while you were editing. Reload and try again.
              </p>
              <Button type="button" size="sm" variant="secondary" onClick={() => void reloadEvent()}>
                Reload event
              </Button>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <label className="block md:col-span-2">
              <span className="mb-1.5 block text-xs font-medium text-muted">Title</span>
              <input className="field" value={draft.title} onChange={(event) => set('title', event.target.value)} placeholder="e.g. Kampala Winter Cup" required />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted">Game</span>
              <select className="field" value={draft.gameId} onChange={(event) => set('gameId', event.target.value as GameId)}>
                {Object.values(gameById).map((game) => <option key={game.id} value={game.id}>{game.shortName}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted">Format</span>
              <select className="field" value={draft.format} onChange={(event) => set('format', event.target.value as TournamentFormat)}>
                {(['single-elimination', 'double-elimination', 'round-robin', 'battle-royale', 'league', 'squad', 'team-deathmatch'] as TournamentFormat[]).map((format) => (
                  <option key={format} value={format}>{format.replace(/-/g, ' ')}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted">Scope</span>
              <select className="field" value={draft.scope} onChange={(event) => set('scope', event.target.value as CompetitionScope)}>
                <option value="solo">Solo</option><option value="team">Team</option><option value="both">Both</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted">Entry type</span>
              <select className="field" value={draft.entryType} onChange={(event) => set('entryType', event.target.value as 'free' | 'paid')}>
                <option value="free">Free</option><option value="paid">Paid</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted">Entry fee (UGX)</span>
              <input className="field" type="number" min="0" value={draft.entryFee} onChange={(event) => set('entryFee', event.target.value)} disabled={draft.entryType === 'free'} placeholder="0" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted">Prize pool (UGX)</span>
              <input className="field" type="number" min="0" value={draft.prizePool} onChange={(event) => set('prizePool', event.target.value)} placeholder="0" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted">Max participants</span>
              <input className="field" type="number" min="1" value={draft.maxParticipants} onChange={(event) => set('maxParticipants', event.target.value)} required />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted">Region</span>
              <input className="field" value={draft.region} onChange={(event) => set('region', event.target.value)} />
            </label>
            <label className="block md:col-span-2">
              <span className="mb-1.5 block text-xs font-medium text-muted">Description</span>
              <textarea className="field min-h-[92px] resize-y" value={draft.description} onChange={(event) => set('description', event.target.value)} placeholder="Tell players what this event is about." />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted">Registration deadline</span>
              <input className="field" type="datetime-local" value={draft.registrationDeadline} onChange={(event) => set('registrationDeadline', event.target.value)} required />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted">Starts</span>
              <input className="field" type="datetime-local" value={draft.startDate} onChange={(event) => set('startDate', event.target.value)} required />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted">Ends</span>
              <input className="field" type="datetime-local" value={draft.endDate} onChange={(event) => set('endDate', event.target.value)} required />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted">Rules (one per line)</span>
              <textarea className="field min-h-[80px] resize-y" value={draft.rulesText} onChange={(event) => set('rulesText', event.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted">Eligibility (one per line)</span>
              <textarea className="field min-h-[80px] resize-y" value={draft.eligibilityText} onChange={(event) => set('eligibilityText', event.target.value)} />
            </label>
            {editingId && (
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">Expected version</span>
                <input className="field numeric" readOnly aria-readonly="true" value={draft.expectedVersion} />
              </label>
            )}
            {editingId && (
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">Capacity reduction reason</span>
                <input
                  className="field"
                  value={draft.capacityReductionReason}
                  onChange={(event) => set('capacityReductionReason', event.target.value)}
                  placeholder="Required when lowering capacity"
                />
              </label>
            )}
            <label className="flex items-center gap-3 rounded-r4 border border-line bg-surface px-4 py-3 text-xs text-muted md:col-span-3">
              <input type="checkbox" className="h-4 w-4 accent-accent" checked={draft.checkInRequired} onChange={(event) => set('checkInRequired', event.target.checked)} />
              Require check-in before match day
            </label>
            {editingId && (
              <label className="flex items-center gap-3 rounded-r4 border border-line bg-surface px-4 py-3 text-xs text-muted md:col-span-3">
                <input type="checkbox" className="h-4 w-4 accent-accent" checked={draft.featured} onChange={(event) => set('featured', event.target.checked)} />
                Featured
              </label>
            )}
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={resetForm}>Cancel</Button>
            <Button type="submit" size="sm" loading={isPending}>{editingId ? 'Save changes' : 'Create event'}</Button>
          </div>
        </form>
      )}

      <div className="rounded-r5 border border-line bg-panel shadow-panel overflow-hidden" data-admin-table>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-4">
          <label htmlFor="admin-tournament-status-filter" className="text-[10px] font-semibold text-muted">Filter by status</label>
          <select
            id="admin-tournament-status-filter"
            className="field"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as TournamentStatus | 'all')}
          >
            <option value="all">All statuses</option>
            {tournamentStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
          <label htmlFor="admin-tournament-game-filter" className="text-[10px] font-semibold text-muted">Filter by game</label>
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
            <thead className="border-b border-line bg-surface text-[10px] text-muted">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Tournament</th>
                <th className="px-4 py-3.5 font-semibold">Game</th>
                <th className="px-4 py-3.5 font-semibold">Status</th>
                <th className="px-4 py-3.5 font-semibold">Entries</th>
                <th className="px-4 py-3.5 font-semibold">Starts</th>
                <th className="px-4 py-3.5 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((event) => {
                const capacity = event.maxParticipants > 0 ? Math.min(100, Math.round((event.currentParticipants / event.maxParticipants) * 100)) : 0
                return (
                  <tr key={event.id} className="border-b border-line last:border-0 hover:bg-surface">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-text">{event.title}</p>
                      <p className="mt-0.5 text-[10px] text-muted">{event.region} · {event.id}</p>
                    </td>
                    <td className="px-4 py-4 text-muted">{gameById[event.gameId]?.shortName ?? event.gameId}</td>
                    <td className="px-4 py-4">
                      <select
                        className="rounded-r4 border border-line bg-elevated px-2.5 py-1.5 text-[11px] text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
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
                        <span className="text-text">{event.currentParticipants}/{event.maxParticipants}</span>
                        <span className="h-1 w-16 overflow-hidden rounded-full bg-line">
                          <span className="block h-full rounded-full bg-info" style={{ width: `${capacity}%` }} />
                        </span>
                        <MetricText className="w-8 text-right text-[11px] text-muted">{capacity}%</MetricText>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-muted">{formatDateTime(event.startDate)}</td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button size="sm" variant="secondary" aria-label={`Edit ${event.title}`} onClick={() => openEdit(event)}>
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Request deletion for ${event.title}`}
                          loading={deletionRequestMutation.isPending && deletionRequestMutation.variables?.id === event.id}
                          onClick={() => {
                            if (!window.confirm(`Request deletion of ${event.title}? An owner must approve it.`)) return
                            setGovernanceStatus('')
                            deletionRequestMutation.mutate(event)
                          }}
                        >
                          Request deletion
                        </Button>
                        {publishedByTournament.has(event.id) ? (
                          <Link
                            to={`/standings/${publishedByTournament.get(event.id)!.id}`}
                            className="rounded-r4 text-xs text-muted hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
                          >
                            View standings
                          </Link>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Publish standings for ${event.title}`}
                            loading={publishMutation.isPending && publishMutation.variables === event.id}
                            onClick={() => {
                              setMessage(null)
                              publishMutation.mutate(event.id)
                            }}
                          >
                            Publish standings
                          </Button>
                        )}
                      </div>
                    </td>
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
