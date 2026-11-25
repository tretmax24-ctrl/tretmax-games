import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Activity, Medal, ShieldCheck, Trophy } from 'lucide-react'
import { repository } from '@/data'
import { queryKeys } from '@/lib/query'
import { buildTeamLeaderboard, rankTier } from '@/lib/ranking'
import { cn } from '@/lib/utils'
import {
  Avatar,
  Button,
  CardSkeleton,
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
} from '@/components/motion/Motion'

export function LeaderboardsPage() {
  const [gameId, setGameId] = useState('')
  const [view, setView] = useState<'players' | 'teams'>('players')
  const { data: entries, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.leaderboards(gameId || undefined),
    queryFn: () => repository.getLeaderboards(gameId || undefined),
  })
  const { data: players } = useQuery({ queryKey: queryKeys.players, queryFn: repository.getPlayers })
  const { data: teams } = useQuery({ queryKey: queryKeys.teams, queryFn: repository.getTeams })
  const { data: games } = useQuery({ queryKey: queryKeys.games, queryFn: repository.getGames })

  const top = entries?.slice(0, 3) ?? []
  const teamRows = buildTeamLeaderboard((teams ?? []).filter((team) => !gameId || team.gameId === gameId))
  const selectedGame = games?.find((game) => game.id === gameId)
  const competitionLabel = selectedGame ? `${selectedGame.shortName} standings` : 'Platform standings'

  if (isError) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16">
        <ErrorState message="Leaderboards could not be loaded." onRetry={() => void refetch()} />
      </div>
    )
  }

  return (
    <PageTransition>
      <section className="border-b border-line bg-panel">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <Reveal>
            <StatusChip tone="neutral">Verified results</StatusChip>
            <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight text-text">
              Competition standings
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted">
              Rank points move from confirmed tournament results. Every row comes from the current repository
              standings; no placeholder movement data is shown.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <h2 className="sr-only">Player rankings</h2>
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-muted">Scope</span>
            <button
              onClick={() => setGameId('')}
              aria-pressed={!gameId}
              className={cn(
                'rounded-r4 border border-line px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                !gameId ? 'bg-surface text-text' : 'bg-panel text-muted hover:text-text',
              )}
            >
              All games
            </button>
            {(games ?? []).map((game) => (
              <button
                key={game.id}
                onClick={() => setGameId(game.id)}
                aria-pressed={gameId === game.id}
                className={cn(
                  'rounded-r4 border border-line px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  gameId === game.id ? 'bg-surface text-text' : 'bg-panel text-muted hover:text-text',
                )}
              >
                {game.shortName}
              </button>
            ))}
          </div>
          <div className="flex border border-line">
            {(['players', 'teams'] as const).map((option) => (
              <button
                key={option}
                onClick={() => setView(option)}
                aria-pressed={view === option}
                className={cn(
                  'rounded-r4 px-4 py-2 text-xs font-semibold capitalize transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  view === option ? 'bg-surface text-text' : 'bg-panel text-muted hover:text-text',
                )}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-6 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-muted">Standings</p>
            <p className="mt-1 font-display text-xl font-semibold text-text">{competitionLabel}</p>
          </div>
          <StatusChip tone="info">{view === 'players' ? entries?.length ?? 0 : teamRows.length} ranked</StatusChip>
        </div>

        {isLoading ? (
          <div className="grid gap-5 sm:grid-cols-3"><CardSkeleton /><CardSkeleton /><CardSkeleton /></div>
        ) : view === 'players' ? (
          <>
            {top.length > 0 ? (
              <div className="mb-8 grid items-end gap-4 sm:grid-cols-3">
                {[1, 0, 2].map((index) => {
                  const entry = top[index]
                  if (!entry) return null
                  const player = players?.find((item) => item.id === entry.playerId)
                  if (!player) return null
                  const tier = rankTier(entry.rankPoints)
                  return (
                    <Panel key={entry.playerId} className="bg-panel p-6 text-center">
                      <div className="flex items-center justify-between gap-2">
                        <StatusChip tone="neutral">Rank {entry.rank}</StatusChip>
                        {index === 0 ? <Trophy className="h-5 w-5 text-muted" aria-hidden="true" /> : <span className="h-5 w-5" />}
                      </div>
                      <div className="mt-4 flex justify-center">
                        <Avatar name={player.handle} avatarUrl={player.avatarUrl} size="xl" ring={index === 0} />
                      </div>
                      <p className="mt-3 font-display text-lg font-semibold text-text">@{player.handle}</p>
                      <p className="mt-1 text-xs text-muted">{tier.label}</p>
                      <p className="mt-3 text-2xl font-semibold text-text">
                        <AnimatedNumber value={entry.rankPoints} />
                      </p>
                      <p className="numeric text-[11px] text-muted">rank points</p>
                      <div className="numeric mt-4 flex justify-center gap-3 text-xs tabular-nums text-muted">
                        <span>{entry.wins}W</span>
                        <span>{entry.losses}L</span>
                        <span>{entry.winRate}%</span>
                      </div>
                    </Panel>
                  )
                })}
              </div>
            ) : (
              <EmptyState title="No ranked players" description="Standings appear after results are confirmed." />
            )}

            {entries && entries.length > 0 && (
              <Panel className="overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
                  <h2 className="font-display text-base font-semibold text-text">Full rankings</h2>
                  <ShieldCheck className="h-4 w-4 text-muted" aria-hidden="true" />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-line text-[11px] text-muted">
                        <th className="px-6 py-3 font-semibold">Rank</th>
                        <th className="py-3 font-semibold">Player</th>
                        <th className="py-3 font-semibold">Tier</th>
                        <th className="py-3 text-right font-semibold">W / L</th>
                        <th className="py-3 text-right font-semibold">Win rate</th>
                        <th className="py-3 text-right font-semibold">Points</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {entries.map((entry) => {
                        const player = players?.find((item) => item.id === entry.playerId)
                        if (!player) return null
                        const tier = rankTier(entry.rankPoints)
                        return (
                          <tr key={entry.playerId} className="transition hover:bg-elevated/60">
                            <td className="px-6 py-3.5">
                              <span className={cn('numeric text-sm font-bold tabular-nums', entry.rank <= 3 ? 'text-text' : 'text-muted')}>
                                #{entry.rank}
                              </span>
                            </td>
                            <td className="py-3.5">
                              <Link to="/profile" className="flex items-center gap-3 rounded-r4 text-muted hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                                <Avatar name={player.handle} avatarUrl={player.avatarUrl} size="sm" />
                                <span>
                                  <span className="block text-xs font-semibold text-text">@{player.handle}</span>
                                  <span className="block text-[10px] text-muted">{player.city}</span>
                                </span>
                              </Link>
                            </td>
                            <td className="py-3.5"><StatusChip>{tier.label}</StatusChip></td>
                            <td className="numeric py-3.5 text-right text-xs tabular-nums text-muted">{entry.wins} / {entry.losses}</td>
                            <td className="py-3.5 text-right">
                              <span className="numeric text-xs text-text">{entry.winRate}%</span>
                              <ProgressTrack value={entry.winRate} label={`${player.handle} win rate`} className="ml-auto mt-1.5 w-16" />
                            </td>
                            <td className="py-3.5 text-right">
                              <AnimatedNumber value={entry.rankPoints} className="text-sm font-semibold text-text" />
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </Panel>
            )}
          </>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {teamRows.map((team, index) => (
              <Panel key={team.id} className="flex items-center gap-4 p-5">
                <span className={cn(
                  'numeric grid h-10 w-10 shrink-0 place-items-center text-sm font-bold tabular-nums',
                  index === 0 ? 'bg-elevated text-text' : 'bg-surface text-muted',
                )}>
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-display text-sm font-semibold text-text">{team.name}</p>
                    <StatusChip>{team.tag}</StatusChip>
                  </div>
                  <div className="numeric mt-2 flex items-center justify-between text-xs tabular-nums text-muted">
                    <span>{team.wins}W · {team.losses}L</span>
                    <AnimatedNumber value={team.rankPoints} className="font-semibold text-text" />
                  </div>
                  <ProgressTrack
                    value={team.rankPoints}
                    max={8000}
                    label={`${team.name} rank points`}
                    className="mt-2"
                  />
                </div>
              </Panel>
            ))}
            {teamRows.length === 0 && <EmptyState title="No ranked teams" description="Team standings appear after confirmed results." />}
          </div>
        )}

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6">
          <p className="flex items-center gap-2 text-xs text-muted">
            <Activity className="h-4 w-4" aria-hidden="true" />
            Only confirmed results affect these points.
          </p>
          <Link to="/tournaments">
            <Button variant="ghost">Compete to climb <Medal className="h-4 w-4" aria-hidden="true" /></Button>
          </Link>
        </div>
      </section>
    </PageTransition>
  )
}
