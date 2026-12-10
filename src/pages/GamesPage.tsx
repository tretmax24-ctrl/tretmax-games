import { useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Check, Gamepad2, ListFilter, Users } from 'lucide-react'
import { repository } from '@/data'
import { formatLabels, gameById } from '@/data/fixtures/games'
import { queryKeys } from '@/lib/query'
import { gamesScopeToParam, parseGamesScope } from '@/lib/filters'
import { gameIcons } from '@/lib/gameIcons'
import { cn, formatNumber } from '@/lib/utils'
import { GameCard } from '@/components/cards/GameCard'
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
import type { CompetitionScope, Game } from '@/types'

export function GamesPage() {
  const { data: games, isLoading, isError, refetch } = useQuery({ queryKey: queryKeys.games, queryFn: repository.getGames })
  const { data: tournaments } = useQuery({
    queryKey: queryKeys.tournaments({}),
    queryFn: () => repository.getTournaments(),
  })
  const [searchParams, setSearchParams] = useSearchParams()
  const scope = parseGamesScope(searchParams.get('scope'))
  const filtered = games?.filter((game) => scope === 'all' || game.scope === scope || game.scope === 'both') ?? []

  const stats = useMemo(() => {
    const byGame = new Map<string, { live: number; participants: number }>()
    for (const event of tournaments ?? []) {
      const current = byGame.get(event.gameId) ?? { live: 0, participants: 0 }
      if (event.status === 'live') current.live += 1
      current.participants += event.currentParticipants
      byGame.set(event.gameId, current)
    }
    return byGame
  }, [tournaments])

  const setScope = (next: CompetitionScope | 'all') => {
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous)
      const value = gamesScopeToParam(next)
      if (value === null) params.delete('scope')
      else params.set('scope', value)
      return params
    })
  }

  if (isError) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16">
        <ErrorState message="Games could not be loaded." onRetry={() => void refetch()} />
      </div>
    )
  }

  return (
    <PageTransition>
      <section className="border-b border-line bg-canvas">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <Reveal>
            <StatusChip>Game index</StatusChip>
            <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight text-text">
              Competition titles
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted">
              {games?.length ?? 0} titles with their own formats, player identifiers and ranking paths. Choose a
              field to see its published events.
            </p>
            <GameArtStrip className="mt-8" />
          </Reveal>

          <div className="mt-8 flex flex-wrap items-center gap-2 rounded-r5 border border-line bg-panel p-2">
            <ListFilter className="mr-1 h-4 w-4 text-muted" aria-hidden="true" />
            {(['all', 'solo', 'team'] as const).map((option) => (
              <button
                key={option}
                onClick={() => setScope(option)}
                aria-pressed={scope === option}
                className={cn(
                  'rounded-r4 border border-line px-4 py-2 text-xs font-semibold transition',
                  scope === option
                    ? 'bg-surface text-text'
                    : 'bg-panel text-muted hover:text-text',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2',
                )}
              >
                {option === 'all' ? 'All games' : `${option} play`}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-5 flex items-center justify-between gap-3 border-b border-line pb-3">
          <h2 className="sr-only">Available games</h2>
          <p className="numeric text-xs text-muted">
            {isLoading ? 'Loading titles...' : `${filtered.length} title${filtered.length === 1 ? '' : 's'} shown`}
          </p>
          <StatusChip>{scope === 'all' ? 'Any format' : `${scope} eligibility`}</StatusChip>
        </div>

        {isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4, 5, 6, 7].map((i) => <CardSkeleton key={i} />)}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No games match this filter"
            description="The selected scope filters out every game on this page. Switch back to All games to see everything."
          />
        ) : (
          <Stagger className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {filtered.map((game) => (
              <StaggerItem key={game.id} className="h-full">
                <GameCard
                  game={game}
                  liveEvents={stats.get(game.id)?.live ?? 0}
                  participants={stats.get(game.id)?.participants ?? 0}
                />
              </StaggerItem>
            ))}
          </Stagger>
        )}
      </section>
    </PageTransition>
  )
}

export function GameDetailPage() {
  const { gameId = '' } = useParams()
  const { data: game, isLoading: gameLoading } = useQuery({ queryKey: queryKeys.game(gameId), queryFn: () => repository.getGame(gameId) })
  const { data: tournaments, isLoading: tournamentsLoading } = useQuery({
    queryKey: queryKeys.tournaments({ gameId }),
    queryFn: () => repository.getTournaments({ gameId: gameId as Game['id'] }),
  })
  const { data: leaderboard } = useQuery({
    queryKey: queryKeys.leaderboards(gameId),
    queryFn: () => repository.getLeaderboards(gameId),
  })
  const { data: players } = useQuery({ queryKey: queryKeys.players, queryFn: repository.getPlayers })
  const { data: teams } = useQuery({ queryKey: queryKeys.teams, queryFn: repository.getTeams })

  if (gameLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16">
        <CardSkeleton />
      </div>
    )
  }

  if (!game) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20">
        <EmptyState title="Game not found" description="That game isn't part of the platform yet." action={<Link to="/games"><Button>All games</Button></Link>} />
      </div>
    )
  }

  const Icon = gameIcons[game.icon] ?? Gamepad2
  const topPlayers = leaderboard?.slice(0, 5) ?? []
  const gameTeams = teams?.filter((team) => team.gameId === game.id).slice(0, 3) ?? []
  const liveEvents = (tournaments ?? []).filter((event) => event.status === 'live').length
  const registeredPlayers = (tournaments ?? []).reduce((total, event) => total + event.currentParticipants, 0)

  return (
    <PageTransition>
      <section className="border-b border-line bg-panel">
        <div className="relative h-28 overflow-hidden border-b border-line">
          <GameArtBackdrop gameId={game.id} eager className="absolute inset-0" />
        </div>
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <Link
            to="/games"
            className="mb-6 inline-flex items-center gap-2 rounded-r4 text-xs text-muted transition hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All games
          </Link>
          <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
            <div className="flex items-center gap-6">
              <div className="grid h-24 w-24 shrink-0 place-items-center rounded-r5 border border-line bg-elevated">
                <Icon className="h-12 w-12 text-text" strokeWidth={1.6} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="mb-3 flex flex-wrap gap-2">
                  <StatusChip>{game.genre}</StatusChip>
                  <StatusChip>{game.scope === 'both' ? 'Solo and team' : `${game.scope} only`}</StatusChip>
                </div>
                <h1 className="line-clamp-2 font-display text-4xl font-semibold tracking-tight text-text">{game.name}</h1>
                <p className="mt-2 font-display text-lg text-muted">{game.tagline}</p>
              </div>
            </div>
            <Link
              to={`/tournaments?game=${game.id}`}
              className="rounded-r4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
            >
              <Button size="lg">
                Find tournaments
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-10">
            <Panel className="rounded-r5 border-line bg-panel p-6 shadow-panel">
              <h2 className="font-display text-xl font-semibold text-text">Game brief</h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">{game.description}</p>
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                {game.statLabels.map((label) => (
                  <div key={label} className="rounded-r4 border border-line bg-elevated p-4">
                    <p className="text-xs text-muted">Recorded stat</p>
                    <p className="mt-1 font-display text-sm font-semibold text-text">{label}</p>
                  </div>
                ))}
              </div>
            </Panel>

            <div>
              <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
                <h2 className="font-display text-xl font-semibold text-text">Published events</h2>
                <StatusChip>{tournaments?.length ?? 0} listed</StatusChip>
              </div>
              {tournamentsLoading ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <CardSkeleton />
                  <CardSkeleton />
                </div>
              ) : tournaments?.length ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {tournaments.map((event) => <TournamentCard key={event.id} tournament={event} />)}
                </div>
              ) : (
                <EmptyState title="No events published" description="There are no tournaments for this title right now." />
              )}
            </div>

            <Panel className="rounded-r5 border-line bg-panel p-6 shadow-panel">
              <h2 className="font-display text-xl font-semibold text-text">Competition rules</h2>
              <ol className="rules mt-4">
                {game.rules.map((rule, index) => (
                  <li key={rule} className="flex items-center gap-3 py-3.5 text-sm text-muted">
                    <span className="grid h-6 w-6 place-items-center rounded-r4 bg-surface text-muted">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="flex-1">{rule}</span>
                    <span className="numeric text-xs text-muted">{String(index + 1).padStart(2, '0')}</span>
                  </li>
                ))}
              </ol>
            </Panel>
          </div>

          <aside className="space-y-5">
            <Panel className="rounded-r5 border-line bg-panel p-6 shadow-panel">
              <h2 className="font-display text-base font-semibold text-text">Game snapshot</h2>
              <div className="mt-4">
                <DataRow label="Live events" value={<AnimatedNumber value={liveEvents} />} />
                <DataRow label="Registered entries" value={<AnimatedNumber value={registeredPlayers} />} />
                <DataRow label="Platforms" value={game.platforms.join(', ')} />
                <DataRow label="Player ID" value={game.playerIdLabel} />
                <DataRow
                  label="Formats"
                  value={game.formats.map((format) => formatLabels[format] ?? format).join(', ')}
                />
              </div>
            </Panel>

            <Panel className="rounded-r5 border-line bg-panel p-6 shadow-panel">
              <div className="mb-4 flex items-center justify-between gap-3 border-b border-line pb-3">
                <h2 className="font-display text-base font-semibold text-text">Top ranked</h2>
                <Link
                  to={`/leaderboards?game=${game.id}`}
                  className="rounded-r4 text-xs text-muted hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  View all
                </Link>
              </div>
              <div className="space-y-3">
                {topPlayers.map((entry) => {
                  const player = players?.find((item) => item.id === entry.playerId)
                  if (!player) return null
                  return (
                    <div key={entry.playerId} className="flex items-center gap-3">
                      <span className="numeric w-4 text-xs font-semibold text-muted">{entry.rank}</span>
                      <Avatar name={player.handle} avatarUrl={player.avatarUrl} size="sm" />
                      <span className="min-w-0 flex-1 truncate text-xs font-medium text-text">@{player.handle}</span>
                      <AnimatedNumber value={entry.rankPoints} className="text-xs font-semibold text-text" />
                    </div>
                  )
                })}
                {topPlayers.length === 0 && <p className="text-xs text-muted">No ranked players yet.</p>}
              </div>
            </Panel>

            {gameTeams.length > 0 && (
              <Panel className="rounded-r5 border-line bg-panel p-6 shadow-panel">
                <h2 className="font-display text-base font-semibold text-text">Top teams</h2>
                <div className="mt-4 space-y-4">
                  {gameTeams.map((team) => (
                    <div key={team.id}>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-text">{team.name}</span>
                        <span className="numeric tabular-nums text-muted">{formatNumber(team.rankPoints)} RP</span>
                      </div>
                      <ProgressTrack
                        value={team.rankPoints}
                        max={8000}
                        label={`${team.name} rank points`}
                      />
                    </div>
                  ))}
                </div>
              </Panel>
            )}

            <Panel className="flex items-center gap-3 rounded-r5 border-line bg-panel p-5 shadow-panel">
              <Users className="h-5 w-5 text-muted" aria-hidden="true" />
              <p className="text-xs leading-relaxed text-muted">
                Looking for a squad?{' '}
                <Link
                  to="/teams"
                  className="rounded-r4 font-semibold text-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Browse teams
                </Link>{' '}
                and find your fit.
              </p>
            </Panel>
          </aside>
        </div>
      </section>
    </PageTransition>
  )
}

export const gameName = (id: string) => gameById[id]?.name ?? id
