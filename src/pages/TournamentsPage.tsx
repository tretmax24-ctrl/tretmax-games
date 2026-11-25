import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Coins,
  Search,
  Swords,
  Users,
} from 'lucide-react'
import { repository } from '@/data'
import { formatLabels, gameById } from '@/data/fixtures/games'
import { queryKeys } from '@/lib/query'
import { parseTournamentFilters } from '@/lib/filters'
import { cn, formatCurrency, formatDate, formatDateTime } from '@/lib/utils'
import {
  tournamentStatusCopy,
  tournamentStatusTone,
} from '@/lib/statusCopy'
import { TournamentCard } from '@/components/cards/TournamentCard'
import { GameArtBackdrop, GameArtStrip } from '@/components/art/GameArt'
import {
  Avatar,
  Button,
  CardSkeleton,
  DataRow,
  EmptyState,
  ErrorState,
  Panel,
  StatusChip,
} from '@/components/ui/primitives'
import {
  AnimatedNumber,
  PageTransition,
  ProgressTrack,
  Reveal,
  Stagger,
  StaggerItem,
} from '@/components/motion/Motion'
import { BracketFlow } from '@/components/motion/BracketFlow'
import { SuccessSignal } from '@/components/motion/SuccessSignal'
import { MatchCard } from '@/components/matches/MatchCard'
import { useAuth } from '@/store/useAuth'
import { getDemoWallet, simulateTransaction } from '@/lib/demoPayments'
import type { BracketMatch, Match, Standing, TournamentStatus } from '@/types'

const statuses: Array<{ value: TournamentStatus | 'all'; label: string }> = [
  { value: 'all', label: 'All events' },
  { value: 'registering', label: 'Registering' },
  { value: 'check-in', label: 'Check-in' },
  { value: 'live', label: 'Live now' },
  { value: 'completed', label: 'Event completed' },
]

export function TournamentsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = parseTournamentFilters(searchParams)

  const updateFilter = (key: 'search' | 'game' | 'format' | 'status' | 'entry', value: string) => {
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous)
      if (value) params.set(key, value)
      else params.delete(key)
      return params
    })
  }

  const status = filters.status ?? 'all'
  const { data: games } = useQuery({ queryKey: queryKeys.games, queryFn: repository.getGames })
  const { data: tournaments, isLoading } = useQuery({
    queryKey: queryKeys.tournaments(filters),
    queryFn: () => repository.getTournaments(filters),
  })

  return (
    <PageTransition>
      <section className="border-b border-line bg-canvas">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <Reveal>
            <StatusChip>Competition hub</StatusChip>
            <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight text-text">
              Find your next event
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted">
              Filter the published events by status, title, format and entry type. Each brief carries its own
              schedule, capacity and result state.
            </p>
            <GameArtStrip className="mt-8" />
          </Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <h2 className="sr-only">Tournament results</h2>
        <Panel className="mb-8 rounded-r5 border-line bg-panel p-4">
          <div className="grid gap-3 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <label className="relative">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input
                className="field rounded-r4 border-line pl-10"
                placeholder="Search tournaments..."
                aria-label="Search tournaments"
                value={filters.search ?? ''}
                onChange={(event) => updateFilter('search', event.target.value)}
              />
            </label>
            <select className="field rounded-r4 border-line" aria-label="Filter by game" value={filters.gameId ?? ''} onChange={(event) => updateFilter('game', event.target.value)}>
              <option value="">All games</option>
              {games?.map((game) => <option key={game.id} value={game.id}>{game.name}</option>)}
            </select>
            <select className="field rounded-r4 border-line" aria-label="Filter by format" value={filters.format ?? ''} onChange={(event) => updateFilter('format', event.target.value)}>
              <option value="">All formats</option>
              {Object.entries(formatLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select className="field rounded-r4 border-line" aria-label="Filter by entry type" value={filters.entryType ?? ''} onChange={(event) => updateFilter('entry', event.target.value)}>
              <option value="">Any entry</option>
              <option value="free">Free entry</option>
              <option value="paid">Paid entry</option>
            </select>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
            {statuses.map((option) => (
              <button
                key={option.value}
                onClick={() => updateFilter('status', option.value === 'all' ? '' : option.value)}
                aria-pressed={status === option.value}
                className={cn(
                  'rounded-r4 border px-3.5 py-1.5 text-xs font-semibold transition',
                  status === option.value
                    ? 'border-line bg-surface text-text'
                    : 'border-line bg-panel text-muted hover:text-text',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </Panel>

        <div className="mb-5 flex items-center justify-between gap-3 border-b border-line pb-3">
          <p className="text-sm text-muted">
            {isLoading ? 'Loading events...' : `${tournaments?.length ?? 0} tournament${tournaments?.length === 1 ? '' : 's'} found`}
          </p>
          <StatusChip>{status === 'all' ? 'All states' : statuses.find((item) => item.value === status)?.label}</StatusChip>
        </div>

        {isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => <CardSkeleton key={i} />)}
          </div>
        ) : tournaments?.length ? (
          <Stagger className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {tournaments.map((event) => (
              <StaggerItem key={event.id} className="h-full">
                <TournamentCard tournament={event} />
              </StaggerItem>
            ))}
          </Stagger>
        ) : (
          <EmptyState
            title="No tournaments match those filters"
            description="Try clearing a filter or exploring a different game."
            action={<Button variant="ghost" className="rounded-r4" onClick={() => setSearchParams(new URLSearchParams())}>Clear filters</Button>}
          />
        )}
      </section>
    </PageTransition>
  )
}

/* ============================================================
   Tournament detail
   ============================================================ */

type DetailTab = 'overview' | 'stages' | 'matches' | 'participants' | 'rules'

const DETAIL_TABS: readonly DetailTab[] = ['overview', 'stages', 'matches', 'participants', 'rules']
const LEGACY_TABS: Record<string, DetailTab> = { bracket: 'matches', standings: 'stages' }

function resolveDetailTab(value: string | null): DetailTab {
  if (value && (DETAIL_TABS as readonly string[]).includes(value)) return value as DetailTab
  return value ? LEGACY_TABS[value] ?? 'overview' : 'overview'
}

function scheduleWithZone(iso: string) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  return `${formatDateTime(iso)} ${zone}`
}

function toBracketShape(match: Match | BracketMatch): BracketMatch | null {
  if (!match.a || !match.b) return null
  const verified = match.status === 'completed'
  const scoreA = 'tournamentId' in match ? (verified ? match.scoreA : undefined) : match.a.score
  const scoreB = 'tournamentId' in match ? (verified ? match.scoreB : undefined) : match.b.score
  const status: BracketMatch['status'] = match.status === 'live' ? 'live' : verified ? 'completed' : 'scheduled'
  return {
    id: match.id,
    round: match.round,
    position: match.position,
    a: { ...match.a, score: scoreA },
    b: { ...match.b, score: scoreB },
    status,
    scheduledAt: match.scheduledAt,
  }
}

export function TournamentDetailPage() {
  const { tournamentId = '' } = useParams()
  const queryClient = useQueryClient()
  const { playerId } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const detailFilters = parseTournamentFilters(searchParams)
  const tab = resolveDetailTab(detailFilters.tab)
  const setTab = (next: DetailTab) => {
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous)
      params.set('tab', next)
      return params
    })
  }
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [linkStatus, setLinkStatus] = useState('')
  const [receiptStatus, setReceiptStatus] = useState('')
  const [entryFeeStatus, setEntryFeeStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [depositStatus, setDepositStatus] = useState('')
  const [, refreshWallet] = useState(0)

  const { data: tournament, isLoading, isError } = useQuery({
    queryKey: queryKeys.tournament(tournamentId),
    queryFn: () => repository.getTournament(tournamentId),
  })
  const { data: generatedMatches } = useQuery({
    queryKey: queryKeys.matches(tournamentId),
    queryFn: () => repository.getMatches(tournamentId),
  })
  const { data: players } = useQuery({ queryKey: queryKeys.players, queryFn: repository.getPlayers })
  const { data: joinDetails } = useQuery({
    queryKey: queryKeys.joinDetails(tournamentId),
    queryFn: () => repository.getJoinDetails({ tournamentId, playerId: playerId! }),
    enabled: Boolean(playerId),
  })
  const { data: checkInReceipt } = useQuery({
    queryKey: queryKeys.checkInReceipt(tournamentId),
    queryFn: () => repository.getCheckInReceipt(tournamentId, playerId!),
    enabled: Boolean(playerId),
  })
  const { data: snapshots } = useQuery({
    queryKey: queryKeys.standingSnapshots(tournamentId),
    queryFn: () => repository.getStandingSnapshots(tournamentId),
  })
  const publishedSnapshot = snapshots?.[0]

  const downloadStandings = async (snapshotId: string) => {
    const csv = await repository.exportStandingsCsv(snapshotId)
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `standings-${snapshotId}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const copyText = async (value: string, onDone: (text: string) => void) => {
    try {
      await navigator.clipboard.writeText(value)
      onDone('Link copied')
    } catch {
      onDone('Could not copy link')
    }
  }

  const register = useMutation({
    mutationFn: () => repository.registerForTournament(tournamentId, playerId!),
    onSuccess: () => {
      setMessage({ type: 'success', text: 'Registration confirmed. Check your notifications for next steps.' })
      queryClient.invalidateQueries({ queryKey: queryKeys.tournament(tournamentId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
      queryClient.invalidateQueries({ queryKey: queryKeys.tournamentsRoot })
    },
    onError: (error: Error) => setMessage({ type: 'error', text: error.message }),
  })

  const payEntryFee = useMutation({
    mutationFn: async () => {
      const ledgerPlayerId = playerId ?? 'p_you'
      await simulateTransaction({
        type: 'entry_fee',
        amount: tournament!.entryFee,
        label: `Entry fee — ${tournament!.title}`,
      }, ledgerPlayerId)
      return repository.registerForTournament(tournamentId, playerId!)
    },
    onSuccess: () => {
      setEntryFeeStatus({
        type: 'success',
        text: 'Entry fee recorded (demo). Registration confirmed.',
      })
      setDepositStatus('')
      refreshWallet((version) => version + 1)
      queryClient.invalidateQueries({ queryKey: queryKeys.tournament(tournamentId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
      queryClient.invalidateQueries({ queryKey: queryKeys.tournamentsRoot })
    },
    onError: (error: Error) => setEntryFeeStatus({ type: 'error', text: error.message }),
  })

  const depositShortfall = useMutation({
    mutationFn: async (provider: 'mtn' | 'airtel') => {
      const ledgerPlayerId = playerId!
      const shortfall = tournament!.entryFee - getDemoWallet(ledgerPlayerId).balance
      const providerName = provider === 'mtn' ? 'MTN Mobile Money' : 'Airtel Money'
      const label = `Demo deposit via ${providerName}`
      await simulateTransaction({ type: 'deposit', amount: shortfall, label }, ledgerPlayerId)
      return { label, wallet: getDemoWallet(ledgerPlayerId) }
    },
    onSuccess: ({ label, wallet }) => {
      setEntryFeeStatus(null)
      setDepositStatus(`${label} recorded (demo). Demo balance: ${formatCurrency(wallet.balance)}. Pay entry fee (demo) to register.`)
      refreshWallet((version) => version + 1)
    },
    onError: (error: Error) => setDepositStatus(error.message),
  })

  const checkIn = useMutation({
    mutationFn: () => repository.checkIn(tournamentId, playerId!),
    onSuccess: () => {
      setMessage({
        type: 'success',
        text: joinDetails?.roomId
          ? `Checked in. Room: ${joinDetails.roomId}. Your receipt is ready.`
          : 'Checked in. Your slot is confirmed and your receipt is ready.',
      })
      queryClient.invalidateQueries({ queryKey: queryKeys.tournament(tournamentId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
      queryClient.invalidateQueries({ queryKey: queryKeys.checkInReceipt(tournamentId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.joinDetailsRoot })
    },
    onError: (error: Error) => setMessage({ type: 'error', text: error.message }),
  })

  if (isLoading) return <div className="mx-auto max-w-7xl px-4 py-16"><CardSkeleton /></div>
  if (isError || !tournament) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20">
        <ErrorState message="That tournament could not be found." onRetry={() => window.history.back()} />
      </div>
    )
  }

  const game = gameById[tournament.gameId]
  const registered = playerId ? tournament.registeredPlayerIds.includes(playerId) : false
  const checkedIn = playerId ? tournament.checkedInPlayerIds.includes(playerId) : false
  const publishedRoom = joinDetails?.available && joinDetails.roomId ? joinDetails : null
  const slotsLeft = tournament.maxParticipants - tournament.currentParticipants
  const walletBalance = playerId ? getDemoWallet(playerId).balance : 0
  const entryShortfall = Math.max(tournament.entryFee - walletBalance, 0)
  const allMatches: Array<Match | BracketMatch> = generatedMatches?.length
    ? [...generatedMatches].sort((a, b) => a.round - b.round || a.position - b.position)
    : tournament.bracket
  const flowMatches = allMatches.map(toBracketShape).filter((match): match is BracketMatch => match !== null)
  const rounds = [...new Set(allMatches.map((match) => match.round))].sort((a, b) => a - b)
  const tabs: Array<{ id: DetailTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'stages', label: 'Stages' },
    { id: 'matches', label: 'Matches' },
    { id: 'participants', label: 'Participants' },
    { id: 'rules', label: 'Rules' },
  ]

  return (
    <PageTransition>
      <section className="border-b border-line bg-panel">
        <div className="relative h-28 overflow-hidden border-b border-line">
          <GameArtBackdrop gameId={tournament.gameId} eager className="absolute inset-0" />
        </div>
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <Link
            to="/tournaments"
            className="mb-6 inline-flex items-center gap-2 rounded-r4 text-xs text-muted transition hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All tournaments
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip tone={tournamentStatusTone[tournament.status]} dot={tournament.status === 'live'}>
              {tournamentStatusCopy[tournament.status]}
            </StatusChip>
            <StatusChip>{game?.name ?? tournament.gameId}</StatusChip>
            {tournament.featured && <StatusChip>Featured</StatusChip>}
            <StatusChip tone={tournament.entryType === 'free' ? 'success' : 'warning'}>
              {tournament.entryType === 'free' ? 'Free entry' : 'Paid entry'}
            </StatusChip>
          </div>
          <h1 className="mt-5 line-clamp-2 max-w-3xl font-display text-4xl font-semibold tracking-tight text-text">
            {tournament.title}
          </h1>
          <p className="mt-4 line-clamp-3 max-w-2xl text-sm leading-relaxed text-muted">{tournament.description}</p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[1.7fr_1fr]">
          <div className="min-w-0">
            <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { icon: Coins, label: 'Prize pool', value: formatCurrency(tournament.prizePool, tournament.currency) },
                { icon: Users, label: 'Participants', value: `${tournament.currentParticipants}/${tournament.maxParticipants}` },
                { icon: CalendarDays, label: 'Starts', value: formatDate(tournament.startDate, { year: undefined }) },
                { icon: Swords, label: 'Format', value: formatLabels[tournament.format] ?? tournament.format },
              ].map(({ icon: Icon, label, value }) => (
                <Panel key={label} tight className="rounded-r4 border-line bg-surface">
                  <Icon className="mb-3 h-4 w-4 text-muted" aria-hidden="true" />
                  <p className="text-[10px] uppercase tracking-wider text-muted">{label}</p>
                  <p className="numeric mt-1 text-sm font-semibold tabular-nums text-text">{value}</p>
                </Panel>
              ))}
            </div>

            <div role="tablist" aria-label="Tournament details" className="mb-5 flex flex-wrap gap-1 border-b border-line">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  id={`tab-${item.id}`}
                  role="tab"
                  aria-selected={tab === item.id}
                  aria-controls={`tabpanel-${item.id}`}
                  onClick={() => setTab(item.id)}
                  className={cn(
                    'relative rounded-r4 px-4 py-3 text-xs font-semibold transition',
                    tab === item.id ? 'text-text' : 'text-muted hover:text-text',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2',
                  )}
                >
                  {item.label}
                  {tab === item.id && <span className="absolute inset-x-2 bottom-0 h-0.5 bg-muted" />}
                </button>
              ))}
            </div>

            <div role="tabpanel" id="tabpanel-overview" aria-labelledby="tab-overview" hidden={tab !== 'overview'} className="space-y-4">
              <Panel className="rounded-r5 border-line bg-panel p-6">
                <h2 className="font-display text-base font-semibold text-text">About this event</h2>
                <p className="mt-3 text-sm leading-relaxed text-muted">{tournament.description}</p>
              </Panel>
              <Panel className="rounded-r5 border-line bg-panel p-6">
                <h2 className="font-display text-base font-semibold text-text">Event facts</h2>
                <div className="mt-4">
                  <DataRow label="Region" value={tournament.region} />
                  <DataRow label="Registration closes" value={formatDateTime(tournament.registrationDeadline)} />
                  <DataRow label="Check-in" value={tournament.checkInRequired ? 'Required' : 'Not required'} />
                  <DataRow label="Entry" value={formatCurrency(tournament.entryFee, tournament.currency)} />
                  <DataRow label="Scope" value={tournament.scope === 'both' ? 'Solo and team' : `${tournament.scope} only`} />
                </div>
              </Panel>
              <Panel className="rounded-r5 border-line bg-panel p-6" data-room-details>
                <h2 className="font-display text-base font-semibold text-text">Room &amp; join details</h2>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  Password is held by the organiser — use the official channel
                </p>
                {publishedRoom ? (
                  <div className="mt-4">
                    <DataRow label="Room" value={publishedRoom.roomId} />
                    <DataRow
                      label="Open window"
                      value={`${formatDateTime(publishedRoom.opensAt)} – ${formatDateTime(publishedRoom.closesAt)}`}
                    />
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-muted">Room details not published yet</p>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="rounded-r4"
                    disabled={!joinDetails?.available || !joinDetails.joinLink}
                    onClick={() => copyText(joinDetails?.joinLink ?? '', setLinkStatus)}
                  >
                    Copy join link
                  </Button>
                  <p role="status" aria-live="polite" className="text-xs text-muted">{linkStatus}</p>
                </div>
              </Panel>
              <Panel className="rounded-r5 border-line bg-panel p-6" data-checkin-receipt>
                <h2 className="font-display text-base font-semibold text-text">Check-in receipt</h2>
                {checkInReceipt ? (
                  <>
                    <div className="mt-4">
                      <DataRow label="Code" value={checkInReceipt.code} />
                      <DataRow label="Issued" value={formatDateTime(checkInReceipt.issuedAt)} />
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="rounded-r4"
                        onClick={() => copyText(checkInReceipt.code, setReceiptStatus)}
                      >
                        Copy receipt code
                      </Button>
                      <p role="status" aria-live="polite" className="text-xs text-muted">{receiptStatus}</p>
                    </div>
                  </>
                ) : (
                  <p className="mt-3 text-sm text-muted">Your receipt will appear after check-in.</p>
                )}
              </Panel>
              {tournament.standings.length > 0 && (
                <Panel className="rounded-r5 border-line bg-panel p-6">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <h2 className="font-display text-base font-semibold text-text">Current standings</h2>
                    <button
                      onClick={() => setTab('participants')}
                      className="rounded-r4 text-xs text-muted transition hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                    >
                      Full table
                    </button>
                  </div>
                  <StandingsTable standings={tournament.standings.slice(0, 3)} />
                </Panel>
              )}
              <Panel className="rounded-r5 border-line bg-panel p-6">
                <h2 className="font-display text-base font-semibold text-text">Published standings</h2>
                {publishedSnapshot ? (
                  <div className="mt-4 flex flex-wrap items-center gap-4">
                    <Link
                      to={`/standings/${publishedSnapshot.id}`}
                      className="rounded-r4 text-sm text-muted transition hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                    >
                      View published table
                    </Link>
                    <Button size="sm" variant="secondary" className="rounded-r4" onClick={() => void downloadStandings(publishedSnapshot.id)}>
                      Export standings CSV
                    </Button>
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-muted">Standings will be published after the event finishes.</p>
                )}
              </Panel>
            </div>

            <div role="tabpanel" id="tabpanel-stages" aria-labelledby="tab-stages" hidden={tab !== 'stages'}>
              <Panel className="rounded-r5 border-line bg-panel p-6">
                <h2 className="font-display text-base font-semibold text-text">Stage schedule</h2>
                <p className="mt-2 text-xs text-muted">Times include your local zone: {Intl.DateTimeFormat().resolvedOptions().timeZone}.</p>
                {rounds.length ? (
                  <div className="mt-5 space-y-3">
                    {rounds.map((round, index) => {
                      const stageMatches = allMatches.filter((match) => match.round === round)
                      return (
                        <div key={round} className="rounded-r4 border border-line bg-surface p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <StatusChip tone="neutral">Round {round}</StatusChip>
                              <span className="text-sm font-medium text-text">
                                {index === rounds.length - 1 ? 'Final stage' : formatLabels[tournament.format] ?? tournament.format}
                              </span>
                            </div>
                            <span className="numeric text-xs text-muted">{stageMatches.length} slot{stageMatches.length === 1 ? '' : 's'}</span>
                          </div>
                          <p className="numeric mt-3 text-xs text-muted">
                            {scheduleWithZone(stageMatches[0]?.scheduledAt ?? tournament.startDate)}
                          </p>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <EmptyState title="Stages not published" description="The stage list appears with the draw." />
                )}
              </Panel>
            </div>

            <div role="tabpanel" id="tabpanel-matches" aria-labelledby="tab-matches" hidden={tab !== 'matches'}>
              <BracketView matches={allMatches} flowMatches={flowMatches} rounds={rounds} />
            </div>

            <div role="tabpanel" id="tabpanel-participants" aria-labelledby="tab-participants" hidden={tab !== 'participants'}>
              <Panel className="rounded-r5 border-line bg-panel p-6">
                <div className="mb-4 flex items-center justify-between gap-3 border-b border-line pb-3">
                  <h2 className="font-display text-base font-semibold text-text">Registered players</h2>
                  <AnimatedNumber value={tournament.currentParticipants} className="text-sm font-semibold text-text" />
                </div>
                <div className="space-y-2">
                  {tournament.registeredPlayerIds.map((id) => {
                    const player = players?.find((item) => item.id === id)
                    const isCheckedIn = tournament.checkedInPlayerIds.includes(id)
                    return (
                      <div key={id} className="flex flex-wrap items-center justify-between gap-3 rounded-r4 border border-line bg-surface p-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar name={player?.handle ?? id} avatarUrl={player?.avatarUrl} size="xs" />
                          <span className="min-w-0 truncate text-sm text-text">@{player?.handle ?? id}</span>
                        </div>
                        <StatusChip tone={isCheckedIn ? 'success' : 'neutral'}>
                          {isCheckedIn ? 'Checked in' : 'Registered'}
                        </StatusChip>
                      </div>
                    )
                  })}
                  {tournament.registeredPlayerIds.length === 0 && (
                    <EmptyState title="No players registered" description="No players are registered yet." />
                  )}
                </div>
              </Panel>
              {tournament.standings.length > 0 && (
                <Panel className="mt-4 rounded-r5 border-line bg-panel p-6">
                  <h2 className="font-display text-base font-semibold text-text">Published standings</h2>
                  <div className="mt-4"><StandingsTable standings={tournament.standings} showPrize /></div>
                </Panel>
              )}
            </div>

            <div role="tabpanel" id="tabpanel-rules" aria-labelledby="tab-rules" hidden={tab !== 'rules'} className="space-y-4">
              <Panel className="rounded-r5 border-line bg-panel p-6">
                <h2 className="font-display text-base font-semibold text-text">Tournament rules</h2>
                <ol className="rules mt-4 space-y-3">
                  {tournament.rules.map((rule, index) => (
                    <li key={rule} className="flex gap-3 text-sm text-muted">
                      <span className="numeric text-xs font-bold text-muted">{String(index + 1).padStart(2, '0')}</span>
                      {rule}
                    </li>
                  ))}
                </ol>
              </Panel>
              <Panel className="rounded-r5 border-line bg-panel p-6">
                <h2 className="font-display text-base font-semibold text-text">Eligibility</h2>
                <ul className="mt-4 space-y-3">
                  {tournament.eligibility.map((item) => (
                    <li key={item} className="flex items-center gap-3 text-sm text-muted">
                      <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>
          </div>

          <aside className="space-y-5">
            <Panel className="sticky top-24 rounded-r5 border-line bg-panel p-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-muted">
                  {tournament.status === 'completed' ? 'Event completed' : 'Entry'}
                </p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="numeric font-display text-4xl font-bold tabular-nums text-text">
                    {formatCurrency(tournament.entryFee, tournament.currency)}
                  </span>
                </div>
                <div className="mt-5">
                  <div className="mb-2 flex justify-between gap-2 text-xs">
                    <span className="text-muted">{slotsLeft > 0 ? `${slotsLeft} slots remaining` : 'Bracket full'}</span>
                    <span className="numeric shrink-0 tabular-nums text-text">
                      {tournament.currentParticipants}/{tournament.maxParticipants}
                    </span>
                  </div>
                  <ProgressTrack
                    value={tournament.currentParticipants}
                    max={tournament.maxParticipants}
                    label={`${tournament.title} capacity`}
                    tone={slotsLeft > 0 ? 'success' : 'warning'}
                  />
                </div>

                {message && (
                  <div className={cn(
                    'relative mt-5 overflow-hidden rounded-r4 border p-3 text-xs leading-relaxed',
                    message.type === 'success' ? 'border-success/40 bg-success/10 text-success' : 'border-danger/40 bg-danger/10 text-danger',
                  )}>
                    {message.type === 'success' && (
                      <SuccessSignal
                        label="Registration confirmed"
                        className="pointer-events-none absolute -right-3 -top-2 h-14 w-14"
                      />
                    )}
                    <span className="relative">{message.text}</span>
                  </div>
                )}

                <div className="mt-6 space-y-3">
                  {entryFeeStatus && (
                    <div
                      data-entry-fee-status
                      role={entryFeeStatus.type === 'error' ? 'alert' : 'status'}
                      aria-live="polite"
                      className={cn(
                        'rounded-r4 border px-4 py-3 text-xs leading-relaxed',
                        entryFeeStatus.type === 'success'
                          ? 'border-success/40 bg-success/10 text-success'
                          : 'border-danger/40 bg-danger/10 text-danger',
                      )}
                    >
                      {entryFeeStatus.text}
                    </div>
                  )}
                  {!playerId ? (
                    <Link to="/auth" className="block">
                      <Button className="w-full rounded-r4" size="lg">Sign in to register</Button>
                    </Link>
                  ) : registered ? (
                    <>
                      <div className="flex items-center gap-2 rounded-r4 border border-success/40 bg-success/10 px-4 py-3 text-sm font-semibold text-success">
                        <Check className="h-4 w-4" aria-hidden="true" />
                        You are registered
                      </div>
                      {tournament.checkInRequired && !checkedIn && tournament.status === 'check-in' && (
                        <Button
                          className="w-full rounded-r4"
                          variant="ghost"
                          size="lg"
                          loading={checkIn.isPending}
                          onClick={() => checkIn.mutate()}
                        >
                          Check in now
                        </Button>
                      )}
                      {checkedIn && (
                        <div data-checkin-summary className="rounded-r4 border border-info/40 bg-info/10 p-4 text-sm text-info">
                          <div className="flex items-center gap-2 font-semibold">
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            Checked in
                          </div>
                          <div className="mt-3 space-y-1.5 text-xs">
                            <p>
                              <span className="text-muted">Room: </span>
                              <span className="numeric font-semibold tabular-nums">
                                {joinDetails?.roomId || 'Not assigned yet'}
                              </span>
                            </p>
                            <p>
                              <span className="text-muted">Open window: </span>
                              <span className="numeric tabular-nums">
                                {joinDetails?.available
                                  ? `${formatDateTime(joinDetails.opensAt)} – ${formatDateTime(joinDetails.closesAt)}`
                                  : 'Not available yet'}
                              </span>
                            </p>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-3">
                            <Button
                              size="sm"
                              variant="secondary"
                              className="rounded-r4"
                              disabled={!joinDetails?.available || !joinDetails.joinLink}
                              onClick={() => copyText(joinDetails?.joinLink ?? '', setLinkStatus)}
                            >
                              Copy join link
                            </Button>
                            <p className="text-xs text-muted">{linkStatus}</p>
                          </div>
                          {checkInReceipt && (
                            <div className="mt-3 border-t border-info/30 pt-3">
                              <p>
                                <span className="text-muted">Receipt code: </span>
                                <span className="numeric font-semibold tabular-nums text-text">{checkInReceipt.code}</span>
                              </p>
                              <div className="mt-3 flex flex-wrap items-center gap-3">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="rounded-r4"
                                  onClick={() => copyText(checkInReceipt.code, setReceiptStatus)}
                                >
                                  Copy receipt code
                                </Button>
                                <p className="text-xs text-muted">{receiptStatus}</p>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  ) : tournament.status === 'registering' && slotsLeft > 0 ? (
                    tournament.entryType === 'paid' && tournament.entryFee > 0 ? (
                      <>
                        <Button
                          className="w-full rounded-r4"
                          size="lg"
                          loading={payEntryFee.isPending}
                          onClick={() => payEntryFee.mutate()}
                        >
                          Pay entry fee (demo)
                        </Button>
                        {entryShortfall > 0 && (
                          <div
                            data-deposit-prompt
                            role="status"
                            aria-live="polite"
                            className="rounded-r4 border border-warning/40 bg-warning/10 px-4 py-3 text-xs leading-relaxed text-warning"
                          >
                            <p className="font-semibold">
                              Demo balance is short by {formatCurrency(entryShortfall, tournament.currency)}.
                            </p>
                            <p className="mt-1 text-muted">
                              Deposit the shortfall with MTN Mobile Money or Airtel Money in this demo, then return to Pay entry fee (demo) to register. No payment provider is connected.
                            </p>
                            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                              <Button
                                size="sm"
                                variant="secondary"
                                className="rounded-r4"
                                disabled={depositShortfall.isPending}
                                onClick={() => depositShortfall.mutate('mtn')}
                              >
                                Deposit {formatCurrency(entryShortfall, tournament.currency)} with MTN (demo)
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                className="rounded-r4"
                                disabled={depositShortfall.isPending}
                                onClick={() => depositShortfall.mutate('airtel')}
                              >
                                Deposit {formatCurrency(entryShortfall, tournament.currency)} with Airtel (demo)
                              </Button>
                            </div>
                          </div>
                        )}
                        {depositStatus && (
                          <p
                            data-deposit-status
                            role="status"
                            aria-live="polite"
                            className="rounded-r4 border border-success/40 bg-success/10 px-4 py-3 text-xs leading-relaxed text-success"
                          >
                            {depositStatus}
                          </p>
                        )}
                        <Link
                          to="/wallet"
                          className="block rounded-r4 text-center text-xs text-muted transition hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                        >
                          View demo wallet
                        </Link>
                      </>
                    ) : (
                      <Button
                        className="w-full rounded-r4"
                        size="lg"
                        loading={register.isPending}
                        onClick={() => register.mutate()}
                      >
                        Register now
                      </Button>
                    )
                  ) : (
                    <Button className="w-full rounded-r4" size="lg" disabled>
                      {tournament.status === 'completed' ? 'Event completed' : 'Registration closed'}
                    </Button>
                  )}
                  <p className="text-center text-[11px] leading-relaxed text-muted">
                    {tournament.entryType === 'paid' && tournament.entryFee > 0
                      ? 'Pay entry fee (demo) uses your demo wallet. Demo deposits are simulated locally. No real charge is made and no payment provider is connected.'
                      : tournament.entryType === 'paid'
                        ? 'Entry fees are recorded against the event. No charges are made in this workspace.'
                        : 'Free event. No payment required.'}
                  </p>
                </div>

                <div className="mt-6 border-t border-line" aria-hidden="true" />
                <div className="mt-5">
                  <p className="mb-3 text-xs font-semibold text-text">Participants</p>
                  <div className="flex flex-wrap gap-1.5">
                    {tournament.registeredPlayerIds.slice(0, 8).map((id) => (
                      <ParticipantChip key={id} id={id} players={players} />
                    ))}
                    {tournament.currentParticipants > 8 && (
                      <span className="chip">+{tournament.currentParticipants - 8}</span>
                    )}
                  </div>
                </div>
              </div>
            </Panel>
          </aside>
        </div>
      </section>
    </PageTransition>
  )
}

function ParticipantChip({ id, players }: { id: string; players?: Array<{ id: string; handle: string; avatarUrl?: string }> }) {
  const player = players?.find((item) => item.id === id)
  return (
    <span className="flex items-center gap-1.5 rounded-r4 border border-line bg-surface py-0.5 pl-0.5 pr-2.5">
      <Avatar name={player?.handle ?? id} avatarUrl={player?.avatarUrl} size="xs" />
      <span className="text-[10px] text-muted">{player?.handle ?? id}</span>
    </span>
  )
}

export function StandingsTable({ standings, showPrize }: { standings: Standing[]; showPrize?: boolean }) {
  return (
    <div className="overflow-x-auto" role="region" aria-label="Standings table" tabIndex={0}>
      <table className="w-full min-w-[420px] text-left text-sm">
        <thead>
          <tr className="border-b border-line text-[10px] uppercase tracking-wider text-muted">
            <th className="pb-3 font-semibold">Rank</th>
            <th className="pb-3 font-semibold">Participant</th>
            <th className="pb-3 text-right font-semibold">W-L</th>
            <th className="pb-3 text-right font-semibold">Points</th>
            {showPrize && <th className="pb-3 text-right font-semibold">Prize</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {standings.map((entry) => (
            <tr key={entry.participantId} className="text-muted">
              <td className="py-3">
                <span className={cn(
                  'numeric grid h-7 w-7 place-items-center text-xs font-bold tabular-nums',
                  entry.rank === 1 ? 'bg-success/10 text-success' : entry.rank <= 3 ? 'bg-surface text-text' : 'bg-surface text-muted',
                )}>
                  {entry.rank}
                </span>
              </td>
              <td className="py-3 font-medium text-text">{entry.label}</td>
              <td className="numeric py-3 text-right text-xs tabular-nums">{entry.wins}-{entry.losses}</td>
              <td className="py-3 text-right">
                <AnimatedNumber value={entry.points} className="text-sm font-semibold text-text" />
              </td>
              {showPrize && <td className="numeric py-3 text-right text-xs font-semibold tabular-nums text-text">{entry.prize ?? '—'}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function BracketView({
  matches,
  flowMatches,
  rounds,
}: {
  matches: Array<Match | BracketMatch>
  flowMatches: BracketMatch[]
  rounds: number[]
}) {
  if (!matches.length) {
    return <EmptyState title="Bracket not generated" description="Sample bracket — real bracket generates after registration closes." />
  }

  const stageName = (round: number) => {
    if (round === rounds[rounds.length - 1]) return 'Final'
    if (round === rounds.length - 1) return 'Semi-final'
    return `Stage ${round}`
  }

  return (
    <Panel className="overflow-hidden rounded-r5 border-line bg-panel p-5">
      <div className="mb-5 flex items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <h2 className="font-display text-base font-semibold text-text">Tournament bracket</h2>
          <p className="mt-1 text-xs text-muted">Connectors draw once when the stored rounds change.</p>
        </div>
        <Swords className="h-5 w-5 text-muted" aria-hidden="true" />
      </div>
      <div className="overflow-x-auto pb-3">
        <div className="relative min-w-max">
          <BracketFlow
            matches={flowMatches}
            className="pointer-events-none absolute left-4 top-12 opacity-60"
          />
          <div className="relative z-10 flex gap-4 pl-4">
            {rounds.map((round) => (
              <div key={round} className="w-52 shrink-0">
                <div className="sticky top-0 z-20 rounded-r4 border border-line bg-surface px-3 py-2">
                  <p className="numeric text-xs font-semibold text-text">Round {round}</p>
                  <p className="text-[10px] uppercase tracking-wider text-muted">{stageName(round)}</p>
                </div>
                <div className="mt-3 space-y-4">
                  {matches.filter((match) => match.round === round).map((match) => (
                    <MatchCard key={match.id} match={match} compact publicView />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Panel>
  )
}
