import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowDownRight, ArrowUpRight, Crown, Medal, Minus, TrendingUp } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { mockRepository } from '@/data/mockRepository'
import { games } from '@/data/fixtures/games'
import { queryKeys } from '@/lib/query'
import { buildTeamLeaderboard, rankTier } from '@/lib/ranking'
import { cn, formatNumber } from '@/lib/utils'
import { Avatar, Badge, Button, CardSkeleton, Progress } from '@/components/ui/primitives'
import { PageTransition, Reveal, prefersReducedMotion } from '@/components/motion/Motion'

export function LeaderboardsPage() {
  const [gameId, setGameId] = useState('')
  const [view, setView] = useState<'players' | 'teams'>('players')
  const { data: entries, isLoading } = useQuery({
    queryKey: queryKeys.leaderboards(gameId || undefined),
    queryFn: () => mockRepository.getLeaderboards(gameId || undefined),
  })
  const { data: players } = useQuery({ queryKey: queryKeys.players, queryFn: mockRepository.getPlayers })
  const { data: teams } = useQuery({ queryKey: queryKeys.teams, queryFn: mockRepository.getTeams })

  const top = entries?.slice(0, 3) ?? []
  const chartData = (entries ?? []).slice(0, 8).map((entry) => ({
    name: players?.find((player) => player.id === entry.playerId)?.handle ?? 'Player',
    points: entry.rankPoints,
  }))
  const teamRows = buildTeamLeaderboard((teams ?? []).filter((team) => !gameId || team.gameId === gameId))

  return (
    <PageTransition>
      <section className="relative border-b border-white/[0.08] py-16 sm:py-20">
        <div className="pointer-events-none absolute left-1/3 top-0 h-80 w-80 rounded-full bg-violet/20 blur-[130px]" />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <Badge tone="violet" className="mb-5">
              <Crown className="h-3 w-3" />
              Season 3 standings
            </Badge>
            <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
              The <span className="gradient-text">leaderboard</span>
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-white/50">
              Rank points are earned through tournament participation, wins and consistency. Transparent math, no arbitrary scores.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <h2 className="sr-only">Player rankings</h2>
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setGameId('')}
              className={cn('rounded-full border px-4 py-2 text-xs font-semibold transition', !gameId ? 'border-volt/50 bg-volt/10 text-volt' : 'border-white/10 text-white/50 hover:text-white')}
            >
              Global
            </button>
            {games.map((game) => (
              <button
                key={game.id}
                onClick={() => setGameId(game.id)}
                className={cn('flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition', gameId === game.id ? 'border-volt/50 bg-volt/10 text-volt' : 'border-white/10 text-white/50 hover:text-white')}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: game.accent }} />
                {game.shortName}
              </button>
            ))}
          </div>
          <div className="flex rounded-xl border border-white/10 bg-white/5 p-1">
            {(['players', 'teams'] as const).map((option) => (
              <button
                key={option}
                onClick={() => setView(option)}
                className={cn('rounded-lg px-4 py-2 text-xs font-semibold capitalize transition', view === option ? 'bg-[var(--aurora)] text-ink-950' : 'text-white/50 hover:text-white')}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="grid gap-5 sm:grid-cols-3"><CardSkeleton /><CardSkeleton /><CardSkeleton /></div>
        ) : view === 'players' ? (
          <>
            {/* Podium */}
            <div className="mb-10 grid items-end gap-4 sm:grid-cols-3">
              {[1, 0, 2].map((index) => {
                const entry = top[index]
                if (!entry) return null
                const player = players?.find((item) => item.id === entry.playerId)
                if (!player) return null
                const tier = rankTier(entry.rankPoints)
                const podiumStyles = [
                  'sm:order-2 sm:pb-8',
                  'sm:order-1 sm:pb-2',
                  'sm:order-3 sm:pb-12',
                ]
                return (
                  <div key={entry.playerId} className={cn('glass-gradient relative overflow-hidden p-6 text-center', podiumStyles[index])}>
                    <div
                      className="absolute inset-x-0 top-0 h-1"
                      style={{ background: index === 0 ? 'var(--aurora)' : index === 1 ? 'linear-gradient(90deg,#C6D3E0,#8B9BB4)' : 'linear-gradient(90deg,#D4AF37,#FFDF8A)' }}
                    />
                    {index === 0 && <Crown className="absolute right-5 top-5 h-5 w-5 text-volt" />}
                    <div className="mx-auto w-fit">
                      <Avatar name={player.handle} gradient={player.avatarGradient} size="xl" ring={index === 0} />
                    </div>
                    <p className="mt-3 font-display text-lg font-bold text-white">@{player.handle}</p>
                    <p className="mt-1 text-xs" style={{ color: tier.color }}>{tier.label}</p>
                    <p className="mt-3 font-display text-2xl font-bold text-white">{formatNumber(entry.rankPoints)}</p>
                    <p className="text-[10px] uppercase tracking-wider text-white/40">rank points</p>
                    <div className="mt-4 flex justify-center gap-3 text-xs text-white/45">
                      <span>{entry.wins}W</span>
                      <span>{entry.losses}L</span>
                      <span>{entry.winRate}%</span>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Chart */}
            <div className="glass-gradient mb-8 p-6">
              <div className="mb-6 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-white">Top 8 by rank points</h3>
                  <p className="mt-1 text-xs text-white/40">Current season snapshot</p>
                </div>
                <TrendingUp className="h-5 w-5 text-volt" />
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      cursor={{ fill: 'rgba(198,255,74,0.05)' }}
                      contentStyle={{ background: '#131024', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, fontSize: 12 }}
                      labelStyle={{ color: '#fff' }}
                    />
                    <Bar
                      dataKey="points"
                      fill="url(#barGradient)"
                      radius={[6, 6, 0, 0]}
                      isAnimationActive={!prefersReducedMotion()}
                    />
                    <defs>
                      <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#C6FF4A" />
                        <stop offset="100%" stopColor="#35E0FF" stopOpacity={0.35} />
                      </linearGradient>
                    </defs>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Full table */}
            <div className="glass-gradient overflow-hidden">
              <div className="border-b border-white/[0.08] px-6 py-4">
                <h3 className="font-display text-base font-bold text-white">Full rankings</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[10px] uppercase tracking-wider text-white/40">
                      <th className="px-6 py-3 font-semibold">Rank</th>
                      <th className="py-3 font-semibold">Player</th>
                      <th className="py-3 font-semibold">Tier</th>
                      <th className="py-3 text-right font-semibold">W / L</th>
                      <th className="py-3 text-right font-semibold">Win rate</th>
                      <th className="py-3 text-right font-semibold">Points</th>
                      <th className="px-6 py-3 text-right font-semibold">Trend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {entries?.map((entry) => {
                      const player = players?.find((item) => item.id === entry.playerId)
                      if (!player) return null
                      const tier = rankTier(entry.rankPoints)
                      return (
                        <tr key={entry.playerId} className="transition hover:bg-white/[0.03]">
                          <td className="px-6 py-3.5">
                            <span className={cn('font-display text-sm font-bold', entry.rank <= 3 ? 'text-volt' : 'text-white/40')}>
                              #{entry.rank}
                            </span>
                          </td>
                          <td className="py-3.5">
                            <Link to="/profile" className="flex items-center gap-3 hover:text-volt">
                              <Avatar name={player.handle} gradient={player.avatarGradient} size="sm" />
                              <span>
                                <span className="block text-xs font-semibold text-white/90">@{player.handle}</span>
                                <span className="block text-[10px] text-white/35">{player.city}</span>
                              </span>
                            </Link>
                          </td>
                          <td className="py-3.5">
                            <span className="text-xs font-medium" style={{ color: tier.color }}>{tier.label}</span>
                          </td>
                          <td className="py-3.5 text-right text-xs text-white/55">{entry.wins} / {entry.losses}</td>
                          <td className="py-3.5 text-right">
                            <span className="text-xs text-white/70">{entry.winRate}%</span>
                            <Progress value={entry.winRate} className="ml-auto mt-1.5 w-16" gradient="linear-gradient(90deg,#8B5CF6,#35E0FF)" />
                          </td>
                          <td className="py-3.5 text-right font-display text-sm font-bold text-white">{formatNumber(entry.rankPoints)}</td>
                          <td className="px-6 py-3.5 text-right">
                            <span className={cn('inline-flex items-center gap-1 text-xs font-semibold', entry.trend > 0 ? 'text-volt' : entry.trend < 0 ? 'text-ember' : 'text-white/35')}>
                              {entry.trend > 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : entry.trend < 0 ? <ArrowDownRight className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                              {Math.abs(entry.trend)}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {teamRows.map((team, index) => (
              <div key={team.id} className="glass-gradient flex items-center gap-4 p-5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl font-display text-sm font-bold text-ink-950" style={{ background: index === 0 ? 'var(--aurora)' : team.gradient }}>
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-display text-sm font-bold text-white">{team.name}</p>
                    <span className="chip !py-0.5 !text-[10px]">{team.tag}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-white/45">
                    <span>{team.wins}W · {team.losses}L</span>
                    <span className="font-display font-bold text-white">{formatNumber(team.rankPoints)} RP</span>
                  </div>
                  <Progress value={(team.rankPoints / 8000) * 100} gradient={team.gradient} className="mt-2" />
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-10 text-center">
          <Link to="/tournaments">
            <Button variant="ghost">Compete to climb <Medal className="h-4 w-4" /></Button>
          </Link>
        </div>
      </section>
    </PageTransition>
  )
}
