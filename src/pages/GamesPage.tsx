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
import { Avatar, Badge, Button, CardSkeleton, EmptyState, Progress } from '@/components/ui/primitives'
import { PageTransition, Reveal, Stagger, StaggerItem } from '@/components/motion/Motion'
import type { CompetitionScope, Game } from '@/types'

export function GamesPage() {
  const { data: games, isLoading } = useQuery({ queryKey: queryKeys.games, queryFn: repository.getGames })
  const [searchParams, setSearchParams] = useSearchParams()
  const scope = parseGamesScope(searchParams.get('scope'))
  const filtered = games?.filter((game) => scope === 'all' || game.scope === scope || game.scope === 'both') ?? []

  const setScope = (next: CompetitionScope | 'all') => {
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous)
      const value = gamesScopeToParam(next)
      if (value === null) params.delete('scope')
      else params.set('scope', value)
      return params
    })
  }

  return (
    <PageTransition>
      <section className="relative border-b border-white/[0.08] py-16 sm:py-20">
        <div className="pointer-events-none absolute right-1/4 top-0 h-72 w-72 rounded-full bg-violet/20 blur-[120px]" />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <Badge tone="aqua" className="mb-5">
              <Gamepad2 className="h-3 w-3" aria-hidden="true" />
              7 battlegrounds
            </Badge>
            <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
              Pick your <span className="gradient-text">arena</span>
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-white/50">
              Every game has its own formats, identifiers and ranking paths. Choose your field and find your next event.
            </p>
            <GameArtStrip className="mt-8" />
          </Reveal>
          <div className="mt-8 flex flex-wrap items-center gap-2">
            <ListFilter className="mr-1 h-4 w-4 text-white/35" aria-hidden="true" />
            {(['all', 'solo', 'team'] as const).map((option) => (
              <button
                key={option}
                onClick={() => setScope(option)}
                aria-pressed={scope === option}
                className={cn(
                  'rounded-full border px-4 py-2 text-xs font-semibold capitalize transition',
                  scope === option
                    ? 'border-volt/50 bg-volt/10 text-volt'
                    : 'border-white/10 bg-white/5 text-white/50 hover:border-white/25 hover:text-white/80',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet/70 focus-visible:ring-offset-2',
                )}
              >
                {option === 'all' ? 'All games' : `${option} play`}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <h2 className="sr-only">Available games</h2>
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
                <GameCard game={game} />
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

  return (
    <PageTransition>
      {/* Game hero */}
      <section className="relative overflow-hidden border-b border-white/[0.08]">
        <GameArtBackdrop gameId={game.id} eager className="absolute inset-0" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/85 to-ink-950/25" />
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <Link to="/games" className="mb-8 inline-flex items-center gap-2 text-xs text-white/50 transition hover:text-volt">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All games
          </Link>
          <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
            <div className="flex items-center gap-6">
              <div className="grid h-24 w-24 shrink-0 place-items-center rounded-3xl shadow-2xl" style={{ background: game.gradient }}>
                <Icon className="h-12 w-12 text-white" strokeWidth={1.6} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="mb-3 flex flex-wrap gap-2">
                  <Badge tone="neutral">{game.genre}</Badge>
                  <Badge tone="volt">{game.scope === 'both' ? 'Solo & Team' : `${game.scope} play`}</Badge>
                </div>
                <h1 className="line-clamp-2 font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">{game.name}</h1>
                <p className="mt-2 font-display text-lg" style={{ color: game.accent }}>{game.tagline}</p>
              </div>
            </div>
            <Link to={`/tournaments?game=${game.id}`}>
              <Button size="lg">
                Find tournaments
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-12">
            <div>
              <h2 className="mb-4 font-display text-xl font-bold text-white">About the game</h2>
              <p className="max-w-2xl text-sm leading-relaxed text-white/55">{game.description}</p>
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                {game.statLabels.map((label) => (
                  <div key={label} className="glass px-4 py-3">
                    <p className="text-[10px] uppercase tracking-wider text-white/40">Key stat</p>
                    <p className="mt-1 font-display text-sm font-semibold text-white">{label}</p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h2 className="mb-4 font-display text-xl font-bold text-white">Open tournaments</h2>
              {tournamentsLoading ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <CardSkeleton />
                  <CardSkeleton />
                </div>
              ) : tournaments?.length ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {tournaments.map((tournament) => <TournamentCard key={tournament.id} tournament={tournament} />)}
                </div>
              ) : (
                <EmptyState title="No open events" description="There are no active tournaments for this game right now. Check back soon." />
              )}
            </div>

            <div>
              <h2 className="mb-4 font-display text-xl font-bold text-white">Competition rules</h2>
              <div className="glass divide-y divide-white/[0.06] px-5">
                {game.rules.map((rule, index) => (
                  <div key={rule} className="flex items-center gap-3 py-3.5">
                    <span className="grid h-6 w-6 place-items-center rounded-lg bg-volt/10 text-volt">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-sm text-white/60">{rule}</span>
                    <span className="ml-auto font-display text-xs text-white/25">{String(index + 1).padStart(2, '0')}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <aside className="space-y-6">
            <div className="glass-gradient p-6">
              <h3 className="font-display text-base font-bold text-white">Game snapshot</h3>
              <dl className="mt-5 space-y-4">
                {[
                  ['Active players', formatNumber(game.totalPlayers)],
                  ['Live tournaments', String(game.activeTournaments)],
                  ['Platforms', game.platforms.join(', ')],
                  ['Player ID', game.playerIdLabel],
                  ['Formats', game.formats.map((format) => formatLabels[format] ?? format).join(', ')],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-[11px] uppercase tracking-wider text-white/40">{label}</dt>
                    <dd className="mt-0.5 text-sm text-white/85">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="glass-gradient p-6">
              <div className="mb-5 flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">Top ranked</h3>
                <Link to={`/leaderboards?game=${game.id}`} className="text-xs text-volt hover:underline">View all</Link>
              </div>
              <div className="space-y-3">
                {topPlayers.map((entry) => {
                  const player = players?.find((item) => item.id === entry.playerId)
                  if (!player) return null
                  return (
                    <div key={entry.playerId} className="flex items-center gap-3">
                      <span className="w-4 font-display text-xs font-bold text-white/30">{entry.rank}</span>
                      <Avatar name={player.handle} gradient={player.avatarGradient} size="sm" />
                      <span className="min-w-0 flex-1 truncate text-xs font-medium text-white/80">@{player.handle}</span>
                      <span className="font-display text-xs font-bold" style={{ color: game.accent }}>
                        {formatNumber(entry.rankPoints)}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {gameTeams.length > 0 && (
              <div className="glass-gradient p-6">
                <h3 className="mb-5 font-display text-base font-bold text-white">Top teams</h3>
                <div className="space-y-4">
                  {gameTeams.map((team) => (
                    <div key={team.id}>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-white/80">{team.name}</span>
                        <span className="text-white/40">{formatNumber(team.rankPoints)} RP</span>
                      </div>
                      <Progress value={(team.rankPoints / 8000) * 100} gradient={team.gradient} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="glass-gradient flex items-center gap-3 p-5">
              <Users className="h-5 w-5 text-aqua" aria-hidden="true" />
              <p className="text-xs leading-relaxed text-white/50">
                Looking for a squad? <Link to="/teams" className="font-semibold text-aqua hover:underline">Browse teams</Link> and find your fit.
              </p>
            </div>
          </aside>
        </div>
      </section>
    </PageTransition>
  )
}

export const gameName = (id: string) => gameById[id]?.name ?? id
