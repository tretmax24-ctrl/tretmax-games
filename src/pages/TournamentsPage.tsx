import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Coins,
  MapPin,
  Search,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
} from 'lucide-react'
import { repository } from '@/data'
import { formatLabels, gameById } from '@/data/fixtures/games'
import { queryKeys } from '@/lib/query'
import { parseTournamentFilters } from '@/lib/filters'
import { cn, formatCurrency, formatDate, formatDateTime } from '@/lib/utils'
import { TournamentCard } from '@/components/cards/TournamentCard'
import { GameArtBackdrop, GameArtStrip } from '@/components/art/GameArt'
import { Avatar, Badge, Button, CardSkeleton, EmptyState, ErrorState, Progress } from '@/components/ui/primitives'
import { LivePulse, PageTransition, Reveal, Stagger, StaggerItem } from '@/components/motion/Motion'
import { LottieAsset } from '@/components/motion/LottieAsset'
import { useAuth } from '@/store/useAuth'
import type { TournamentStatus } from '@/types'

const statuses: Array<{ value: TournamentStatus | 'all'; label: string }> = [
  { value: 'all', label: 'All events' },
  { value: 'registering', label: 'Registering' },
  { value: 'check-in', label: 'Check-in' },
  { value: 'live', label: 'Live now' },
  { value: 'completed', label: 'Archived' },
]

export function TournamentsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = useMemo(() => parseTournamentFilters(searchParams), [searchParams])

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
      <section className="relative border-b border-white/[0.08] py-16 sm:py-20">
        <div className="pointer-events-none absolute right-1/3 top-0 h-80 w-80 rounded-full bg-ember/15 blur-[130px]" />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <Badge tone="ember" className="mb-5">
              <Trophy className="h-3 w-3" aria-hidden="true" />
              The competition hub
            </Badge>
            <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
              Find your <span className="gradient-text-ember">next battle</span>
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-white/50">
              Free and paid events across seven games. Filter by format, entry and status — then lock in your spot.
            </p>
            <GameArtStrip className="mt-8" />
          </Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <h2 className="sr-only">Tournament results</h2>
        {/* Filter bar */}
        <div className="glass mb-8 p-4">
          <div className="grid gap-3 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <label className="relative">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" aria-hidden="true" />
              <input
                className="field pl-10"
                placeholder="Search tournaments..."
                aria-label="Search tournaments"
                value={filters.search ?? ''}
                onChange={(event) => updateFilter('search', event.target.value)}
              />
            </label>
            <select className="field" aria-label="Filter by game" value={filters.gameId ?? ''} onChange={(event) => updateFilter('game', event.target.value)}>
              <option value="">All games</option>
              {games?.map((game) => <option key={game.id} value={game.id}>{game.name}</option>)}
            </select>
            <select className="field" aria-label="Filter by format" value={filters.format ?? ''} onChange={(event) => updateFilter('format', event.target.value)}>
              <option value="">All formats</option>
              {Object.entries(formatLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select className="field" aria-label="Filter by entry type" value={filters.entryType ?? ''} onChange={(event) => updateFilter('entry', event.target.value)}>
              <option value="">Any entry</option>
              <option value="free">Free entry</option>
              <option value="paid">Paid entry</option>
            </select>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-white/[0.06] pt-4">
            {statuses.map((option) => (
              <button
                key={option.value}
                onClick={() => updateFilter('status', option.value === 'all' ? '' : option.value)}
                aria-pressed={status === option.value}
                className={cn(
                  'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition',
                  status === option.value
                    ? 'border-volt/50 bg-volt/10 text-volt'
                    : 'border-white/10 text-white/45 hover:border-white/25 hover:text-white/80',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-champagne/70 focus-visible:ring-offset-2',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-5 flex items-center justify-between">
          <p className="text-sm text-white/45">
            {isLoading ? 'Loading events...' : `${tournaments?.length ?? 0} tournament${tournaments?.length === 1 ? '' : 's'} found`}
          </p>
        </div>

        {isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => <CardSkeleton key={i} />)}
          </div>
        ) : tournaments?.length ? (
          <Stagger className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {tournaments.map((tournament) => (
              <StaggerItem key={tournament.id} className="h-full">
                <TournamentCard tournament={tournament} />
              </StaggerItem>
            ))}
          </Stagger>
        ) : (
          <EmptyState
            title="No tournaments match those filters"
            description="Try clearing a filter or exploring a different game."
            action={<Button variant="ghost" onClick={() => setSearchParams(new URLSearchParams())}>Clear filters</Button>}
          />
        )}
      </section>
    </PageTransition>
  )
}

/* ============================================================
   Tournament detail
   ============================================================ */

type DetailTab = 'overview' | 'bracket' | 'standings' | 'rules'

const DETAIL_TABS: readonly DetailTab[] = ['overview', 'bracket', 'standings', 'rules']

function isDetailTab(value: string | null): value is DetailTab {
  return value !== null && DETAIL_TABS.includes(value as DetailTab)
}

export function TournamentDetailPage() {
  const { tournamentId = '' } = useParams()
  const queryClient = useQueryClient()
  const { playerId } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const detailFilters = parseTournamentFilters(searchParams)
  const tab: DetailTab = isDetailTab(detailFilters.tab) ? detailFilters.tab : 'overview'
  const setTab = (next: DetailTab) => {
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous)
      params.set('tab', next)
      return params
    })
  }
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const { data: tournament, isLoading, isError } = useQuery({
    queryKey: queryKeys.tournament(tournamentId),
    queryFn: () => repository.getTournament(tournamentId),
  })

  const register = useMutation({
    mutationFn: () => repository.registerForTournament(tournamentId, playerId!),
    onSuccess: () => {
      setMessage({ type: 'success', text: 'Registration confirmed! Check your notifications for next steps.' })
      queryClient.invalidateQueries({ queryKey: queryKeys.tournament(tournamentId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
      queryClient.invalidateQueries({ queryKey: queryKeys.tournaments({}) })
    },
    onError: (error: Error) => setMessage({ type: 'error', text: error.message }),
  })

  const checkIn = useMutation({
    mutationFn: () => repository.checkIn(tournamentId, playerId!),
    onSuccess: () => {
      setMessage({ type: 'success', text: 'Checked in. Your slot is confirmed.' })
      queryClient.invalidateQueries({ queryKey: queryKeys.tournament(tournamentId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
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
  const slotsLeft = tournament.maxParticipants - tournament.currentParticipants
  const fill = (tournament.currentParticipants / tournament.maxParticipants) * 100

  const tabs: Array<{ id: DetailTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'bracket', label: `Bracket${tournament.bracket.length ? ` (${tournament.bracket.length})` : ''}` },
    { id: 'standings', label: 'Standings' },
    { id: 'rules', label: 'Rules & eligibility' },
  ]

  return (
    <PageTransition>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-white/[0.08]">
        <GameArtBackdrop gameId={tournament.gameId} eager className="absolute inset-0" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/85 to-ink-950/35" />
        <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <Link to="/tournaments" className="mb-8 inline-flex items-center gap-2 text-xs text-white/50 transition hover:text-volt">
            <ArrowLeft className="h-3.5 w-3.5" />
            All tournaments
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={tournament.status === 'live' ? 'ember' : tournament.status === 'registering' ? 'volt' : 'violet'} dot={tournament.status === 'live'}>
              {tournament.status === 'live' && <LivePulse className="mr-1" />}
              {tournament.status === 'check-in' ? 'Check-in open' : tournament.status}
            </Badge>
            <Badge tone="neutral">{game?.name}</Badge>
            {tournament.featured && <Badge tone="magenta">Featured</Badge>}
          </div>
          <h1 className="mt-5 line-clamp-2 max-w-3xl font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
            {tournament.title}
          </h1>
          <p className="mt-4 line-clamp-3 max-w-2xl text-sm leading-relaxed text-white/55">{tournament.description}</p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[1.7fr_1fr]">
          <div>
            {/* Quick stats */}
            <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { icon: Coins, label: 'Prize pool', value: formatCurrency(tournament.prizePool, tournament.currency) },
                { icon: Users, label: 'Participants', value: `${tournament.currentParticipants}/${tournament.maxParticipants}` },
                { icon: CalendarDays, label: 'Starts', value: formatDate(tournament.startDate, { year: undefined }) },
                { icon: Swords, label: 'Format', value: formatLabels[tournament.format] ?? tournament.format },
              ].map(({ icon: Icon, label, value }) => (
                <div key={label} className="glass p-4">
                  <Icon className="mb-3 h-4 w-4 text-volt/70" aria-hidden="true" />
                  <p className="text-[10px] uppercase tracking-wider text-white/40">{label}</p>
                  <p className="mt-1 font-display text-sm font-bold tabular-nums text-white">{value}</p>
                </div>
              ))}
            </div>

            {/* Tabs */}
            <div role="tablist" aria-label="Tournament details" className="mb-5 flex flex-wrap gap-1 border-b border-white/[0.08]">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  id={`tab-${item.id}`}
                  role="tab"
                  aria-selected={tab === item.id}
                  aria-controls={`tabpanel-${item.id}`}
                  onClick={() => setTab(item.id)}
                  className={cn(
                    'relative px-4 py-3 text-xs font-semibold transition',
                    tab === item.id ? 'text-volt' : 'text-white/45 hover:text-white/80',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-champagne/70 focus-visible:ring-offset-2',
                  )}
                >
                  {item.label}
                  {tab === item.id && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-[var(--aurora)]" />}
                </button>
              ))}
            </div>

            <div role="tabpanel" id="tabpanel-overview" aria-labelledby="tab-overview" hidden={tab !== 'overview'} className="space-y-4">
              <div className="glass-gradient p-6">
                <h3 className="font-display text-base font-bold text-white">About this event</h3>
                <p className="mt-3 text-sm leading-relaxed text-white/55">{tournament.description}</p>
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  {[
                    { icon: MapPin, label: 'Region', value: tournament.region },
                    { icon: Clock3, label: 'Registration closes', value: formatDateTime(tournament.registrationDeadline) },
                    { icon: ShieldCheck, label: 'Check-in', value: tournament.checkInRequired ? 'Required' : 'Not required' },
                    { icon: Trophy, label: 'Entry', value: formatCurrency(tournament.entryFee, tournament.currency) },
                  ].map(({ icon: Icon, label, value }) => (
                    <div key={label} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
                      <Icon className="h-4 w-4 text-white/40" aria-hidden="true" />
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-white/40">{label}</p>
                        <p className="text-xs font-medium text-white/85">{value}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              {tournament.standings.length > 0 && (
                <div className="glass-gradient p-6">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-white">Current standings</h3>
                    <button onClick={() => setTab('standings')} className="text-xs text-volt hover:underline">Full table →</button>
                  </div>
                  <StandingsTable standings={tournament.standings.slice(0, 3)} />
                </div>
              )}
            </div>

            <div role="tabpanel" id="tabpanel-bracket" aria-labelledby="tab-bracket" hidden={tab !== 'bracket'}>
              <BracketView tournament={tournament} />
            </div>

            <div role="tabpanel" id="tabpanel-standings" aria-labelledby="tab-standings" hidden={tab !== 'standings'}>
              {tournament.standings.length ? (
                <div className="glass-gradient p-6">
                  <h3 className="mb-5 font-display text-base font-bold text-white">Final standings</h3>
                  <StandingsTable standings={tournament.standings} showPrize />
                </div>
              ) : (
                <EmptyState title="Standings not published yet" description="Results will appear here once the tournament begins." />
              )}
            </div>

            <div role="tabpanel" id="tabpanel-rules" aria-labelledby="tab-rules" hidden={tab !== 'rules'} className="space-y-4">
              <div className="glass-gradient p-6">
                <h3 className="mb-4 font-display text-base font-bold text-white">Tournament rules</h3>
                <ol className="space-y-3">
                  {tournament.rules.map((rule, index) => (
                    <li key={rule} className="flex gap-3 text-sm text-white/60">
                      <span className="font-display text-xs font-bold text-volt">{String(index + 1).padStart(2, '0')}</span>
                      {rule}
                    </li>
                  ))}
                </ol>
              </div>
              <div className="glass-gradient p-6">
                <h3 className="mb-4 font-display text-base font-bold text-white">Eligibility</h3>
                <ul className="space-y-3">
                  {tournament.eligibility.map((item) => (
                    <li key={item} className="flex items-center gap-3 text-sm text-white/60">
                      <CheckCircle2 className="h-4 w-4 text-volt" aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Registration sidebar */}
          <aside className="space-y-5">
            <div className="glass-gradient sticky top-24 overflow-hidden p-6">
              <div className="absolute -right-12 -top-12 h-32 w-32 rounded-full bg-[var(--aurora)] opacity-10 blur-3xl" />
              <div className="relative">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-volt/80">
                  {tournament.status === 'completed' ? 'Event archived' : 'Entry'}
                </p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-display text-4xl font-bold tabular-nums text-white">
                    {formatCurrency(tournament.entryFee, tournament.currency)}
                  </span>
                </div>
                <div className="mt-5">
                  <div className="mb-2 flex justify-between gap-2 text-xs">
                    <span className="text-white/45">{slotsLeft > 0 ? `${slotsLeft} slots remaining` : 'Bracket full'}</span>
                    <span className="shrink-0 tabular-nums text-white/70">{tournament.currentParticipants}/{tournament.maxParticipants}</span>
                  </div>
                  <Progress value={fill} gradient={tournament.gradient} />
                </div>

                {message && (
                  <div className={cn(
                    'relative mt-5 overflow-hidden rounded-xl border p-3 text-xs leading-relaxed',
                    message.type === 'success' ? 'border-volt/30 bg-volt/10 text-volt' : 'border-ember/30 bg-ember/10 text-ember',
                  )}>
                    {message.type === 'success' && (
                      <LottieAsset src="/motion/confetti.json" label="Celebration" className="pointer-events-none absolute -right-4 -top-2 h-16 w-16" />
                    )}
                    <span className="relative">{message.text}</span>
                  </div>
                )}

                <div className="mt-6 space-y-3">
                  {!playerId ? (
                    <Link to="/auth" className="block">
                      <Button className="w-full" size="lg">Sign in to register</Button>
                    </Link>
                  ) : registered ? (
                    <>
                      <div className="flex items-center gap-2 rounded-xl border border-volt/25 bg-volt/10 px-4 py-3 text-sm font-semibold text-volt">
                        <Check className="h-4 w-4" />
                        You're registered
                      </div>
                      {tournament.checkInRequired && !checkedIn && tournament.status === 'check-in' && (
                        <Button
                          className="w-full"
                          variant="ghost"
                          size="lg"
                          loading={checkIn.isPending}
                          onClick={() => checkIn.mutate()}
                        >
                          Check in now
                        </Button>
                      )}
                      {checkedIn && (
                        <div className="flex items-center gap-2 rounded-xl border border-aqua/25 bg-aqua/10 px-4 py-3 text-sm font-semibold text-aqua">
                          <CheckCircle2 className="h-4 w-4" />
                          Checked in
                        </div>
                      )}
                    </>
                  ) : tournament.status === 'registering' && slotsLeft > 0 ? (
                    <Button
                      className="w-full"
                      size="lg"
                      loading={register.isPending}
                      onClick={() => register.mutate()}
                    >
                      Register now
                    </Button>
                  ) : (
                    <Button className="w-full" size="lg" disabled>
                      {tournament.status === 'completed' ? 'Event completed' : 'Registration closed'}
                    </Button>
                  )}
                  <p className="text-center text-[11px] leading-relaxed text-white/35">
                    {tournament.entryType === 'paid'
                      ? 'Entry fees are settled in the wallet. Wallet is in demo state — no charges are made.'
                      : 'Free event. No payment required.'}
                  </p>
                </div>

                <div className="mt-6 divider-gradient" />
                <div className="mt-5">
                  <p className="mb-3 text-xs font-semibold text-white/70">Participants</p>
                  <div className="flex flex-wrap gap-1.5">
                    {tournament.registeredPlayerIds.slice(0, 8).map((id) => (
                      <ParticipantChip key={id} id={id} />
                    ))}
                    {tournament.currentParticipants > 8 && (
                      <span className="chip">+{tournament.currentParticipants - 8}</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </PageTransition>
  )
}

function ParticipantChip({ id }: { id: string }) {
  const { data: players } = useQuery({ queryKey: queryKeys.players, queryFn: repository.getPlayers })
  const player = players?.find((item) => item.id === id)
  if (!player) return null
  return (
    <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 py-0.5 pl-0.5 pr-2.5">
      <Avatar name={player.handle} gradient={player.avatarGradient} size="xs" />
      <span className="text-[10px] text-white/60">{player.handle}</span>
    </span>
  )
}

function StandingsTable({ standings, showPrize }: { standings: import('@/types').Standing[]; showPrize?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] text-left text-sm">
        <thead>
          <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-white/40">
            <th className="pb-3 font-semibold">Rank</th>
            <th className="pb-3 font-semibold">Participant</th>
            <th className="pb-3 text-right font-semibold">W-L</th>
            <th className="pb-3 text-right font-semibold">Pts</th>
            {showPrize && <th className="pb-3 text-right font-semibold">Prize</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {standings.map((entry) => (
            <tr key={entry.participantId} className="text-white/70">
              <td className="py-3">
                <span className={cn(
                  'grid h-7 w-7 place-items-center rounded-lg font-display text-xs font-bold tabular-nums',
                  entry.rank === 1 ? 'bg-[var(--aurora)] text-ink-950' : entry.rank <= 3 ? 'bg-violet/20 text-violet' : 'bg-white/5 text-white/50',
                )}>
                  {entry.rank}
                </span>
              </td>
              <td className="py-3 font-medium text-white/90">{entry.label}</td>
              <td className="py-3 text-right text-xs tabular-nums text-white/50">{entry.wins}–{entry.losses}</td>
              <td className="py-3 text-right font-display font-bold tabular-nums text-white">{entry.points}</td>
              {showPrize && <td className="py-3 text-right text-xs font-semibold tabular-nums text-volt">{entry.prize ?? '—'}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function BracketView({ tournament }: { tournament: import('@/types').Tournament }) {
  if (!tournament.bracket.length) {
    return <EmptyState title="Bracket not generated" description="The bracket will appear once registration closes and the draw is made." />
  }
  const rounds = Array.from(new Set(tournament.bracket.map((match) => match.round)))
  return (
    <div className="glass-gradient overflow-hidden p-5">
      <h3 className="mb-6 font-display text-base font-bold text-white">Tournament bracket</h3>
      <div className="flex gap-4 overflow-x-auto pb-3">
        {rounds.map((round) => (
          <div key={round} className="min-w-[190px] flex-1">
            <p className="mb-3 text-center text-[10px] font-bold uppercase tracking-widest text-white/40">
              {round === 1 ? 'Round of 8' : round === 2 ? 'Semi-finals' : 'Final'}
            </p>
            <div className="space-y-4">
              {tournament.bracket.filter((match) => match.round === round).map((match) => (
                <div key={match.id} className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5">
                  {[match.a, match.b].map((side, index) => (
                    <div
                      key={side.label}
                      className={cn(
                        'flex items-center justify-between rounded-lg px-2.5 py-2 text-xs',
                        index === 0 && match.status === 'completed' && (match.a.score ?? 0) > (match.b.score ?? 0) && 'bg-volt/10 text-volt',
                      )}
                    >
                      <span className="truncate font-medium text-white/80">{side.label}</span>
                      <span className="ml-2 font-display font-bold text-white">{side.score ?? '—'}</span>
                    </div>
                  ))}
                  {match.status === 'live' && (
                    <p className="mt-1.5 flex items-center gap-1.5 text-[10px] font-semibold text-ember">
                      <LivePulse /> Live match
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
