import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Flame,
  Gamepad2,
  Swords,
  Trophy,
  Users,
  Zap,
} from 'lucide-react'
import { mockRepository } from '@/data/mockRepository'
import { gameById } from '@/data/fixtures/games'
import { queryKeys } from '@/lib/query'
import { rankTier } from '@/lib/ranking'
import { cn, formatCurrency, formatNumber, timeUntil } from '@/lib/utils'
import { useAuth } from '@/store/useAuth'
import { Avatar, Badge, Button, CardSkeleton, Progress, StatTile } from '@/components/ui/primitives'
import { LivePulse, PageTransition, Stagger, StaggerItem } from '@/components/motion/Motion'

export function DashboardPage() {
  const { playerId, handle } = useAuth()
  const { data: player } = useQuery({ queryKey: queryKeys.player(playerId!), queryFn: () => mockRepository.getPlayer(playerId!) })
  const { data: tournaments } = useQuery({ queryKey: queryKeys.tournaments({}), queryFn: () => mockRepository.getTournaments() })
  const { data: teams } = useQuery({ queryKey: queryKeys.teams, queryFn: mockRepository.getTeams })
  const { data: activity } = useQuery({ queryKey: queryKeys.activity, queryFn: mockRepository.getActivity })

  if (!player) return <div className="mx-auto max-w-7xl px-4 py-16"><CardSkeleton /></div>

  const tier = rankTier(player.stats.rankPoints)
  const tierProgress = Math.min(100, ((player.stats.rankPoints - tier.floor) / (tier.next - tier.floor)) * 100)
  const myTournaments = tournaments?.filter((event) => playerId && event.registeredPlayerIds.includes(playerId)) ?? []
  const myTeams = teams?.filter((team) => playerId && team.memberIds.includes(playerId)) ?? []
  const liveEvents = tournaments?.filter((event) => event.status === 'live') ?? []

  return (
    <PageTransition>
      <section className="relative border-b border-white/[0.08] py-12">
        <div className="pointer-events-none absolute -left-20 top-0 h-72 w-72 rounded-full bg-volt/10 blur-[110px]" />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-5">
              <Avatar name={player.handle} gradient={player.avatarGradient} size="lg" ring />
              <div>
                <p className="text-xs font-medium text-white/45">Welcome back,</p>
                <h1 className="font-display text-3xl font-bold text-white">@{handle ?? player.handle}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Badge tone="violet">{tier.label}</Badge>
                  <span className="text-xs text-white/40">{formatNumber(player.stats.rankPoints)} RP</span>
                  {player.verified && <Badge tone="aqua">Verified</Badge>}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/tournaments"><Button variant="ghost" size="sm"><Swords className="h-4 w-4" /> Find matches</Button></Link>
              <Link to="/profile"><Button size="sm">View profile <ArrowRight className="h-4 w-4" /></Button></Link>
            </div>
          </div>

          <div className="glass-gradient mt-8 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-violet/15 text-violet"><Zap className="h-5 w-5" /></span>
              <div>
                <p className="text-sm font-semibold text-white">Progress to {tier.label === 'Legend' ? 'the top' : 'next tier'}</p>
                <p className="text-xs text-white/45">{formatNumber(player.stats.rankPoints)} / {formatNumber(tier.next)} rank points</p>
              </div>
            </div>
            <div className="sm:w-1/2">
              <Progress value={tierProgress} gradient={`linear-gradient(90deg, ${tier.color}, #35E0FF)`} />
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <Stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Tournaments', value: player.stats.tournaments, icon: <Trophy className="h-4 w-4" />, gradient: 'var(--aurora)' },
            { label: 'Matches won', value: player.stats.wins, icon: <Flame className="h-4 w-4" />, gradient: 'linear-gradient(90deg,#FF5E3A,#FF2E7E)' },
            { label: 'Win rate', value: `${player.stats.winRate}%`, icon: <Zap className="h-4 w-4" />, gradient: 'linear-gradient(90deg,#35E0FF,#8B5CF6)' },
            { label: 'Prize earnings', value: formatCurrency(player.stats.earnings), icon: <Trophy className="h-4 w-4" />, gradient: 'linear-gradient(90deg,#C6FF4A,#22C55E)' },
          ].map((tile) => (
            <StaggerItem key={tile.label}><StatTile {...tile} /></StaggerItem>
          ))}
        </Stagger>

        <div className="mt-10 grid gap-8 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-8">
            {/* My registrations */}
            <div>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-white">My tournaments</h2>
                <Link to="/tournaments" className="text-xs font-semibold text-volt hover:underline">Browse all →</Link>
              </div>
              {myTournaments.length ? (
                <div className="space-y-3">
                  {myTournaments.map((event) => {
                    const game = gameById[event.gameId]
                    const checkedIn = playerId && event.checkedInPlayerIds.includes(playerId)
                    return (
                      <Link key={event.id} to={`/tournaments/${event.id}`}>
                        <div className="glass-gradient holo flex flex-col gap-4 p-4 transition hover:border-volt/30 sm:flex-row sm:items-center">
                          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl" style={{ background: event.gradient }}>
                            <Gamepad2 className="h-5 w-5 text-white" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-display text-sm font-bold text-white">{event.title}</p>
                              <Badge tone={event.status === 'live' ? 'ember' : 'volt'} dot={event.status === 'live'}>{event.status}</Badge>
                            </div>
                            <p className="mt-1 text-xs text-white/45">{game?.name} · {event.region} · starts {timeUntil(event.startDate)}</p>
                          </div>
                          <div className="flex items-center gap-3">
                            {checkedIn && <span className="flex items-center gap-1 text-xs text-aqua"><CheckCircle2 className="h-3.5 w-3.5" /> Checked in</span>}
                            <ArrowRight className="h-4 w-4 text-white/30" />
                          </div>
                        </div>
                      </Link>
                    )
                  })}
                </div>
              ) : (
                <div className="glass p-8 text-center">
                  <Trophy className="mx-auto mb-3 h-7 w-7 text-white/30" />
                  <p className="text-sm text-white/55">You haven't entered any tournaments yet.</p>
                  <Link to="/tournaments"><Button size="sm" className="mt-4">Find an event</Button></Link>
                </div>
              )}
            </div>

            {/* Live now */}
            <div>
              <div className="mb-4 flex items-center gap-2">
                <LivePulse />
                <h2 className="font-display text-xl font-bold text-white">Live right now</h2>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {liveEvents.map((event) => (
                  <Link key={event.id} to={`/tournaments/${event.id}`}>
                    <div className="glass-gradient holo flex items-center gap-3 p-4">
                      <span className="h-10 w-1 rounded-full" style={{ background: event.gradient }} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{event.title}</p>
                        <p className="mt-0.5 text-xs text-white/45">{gameById[event.gameId]?.shortName} · {event.currentParticipants} playing</p>
                      </div>
                      <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-white/30" />
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>

          <aside className="space-y-8">
            {/* Teams */}
            <div className="glass-gradient p-6">
              <div className="mb-5 flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">My teams</h3>
                <Users className="h-4 w-4 text-white/35" />
              </div>
              <div className="space-y-3">
                {myTeams.map((team) => (
                  <Link key={team.id} to="/teams" className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] p-3 transition hover:border-volt/30">
                    <span className="h-9 w-9 rounded-lg" style={{ background: team.gradient }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-white">{team.name}</p>
                      <p className="text-[10px] text-white/40">{team.memberIds.length} members · {team.captainId === playerId ? 'Captain' : 'Member'}</p>
                    </div>
                  </Link>
                ))}
              </div>
              <Link to="/teams"><Button variant="ghost" size="sm" className="mt-4 w-full">Manage teams</Button></Link>
            </div>

            {/* Activity */}
            <div className="glass-gradient p-6">
              <h3 className="mb-5 font-display text-base font-bold text-white">Recent activity</h3>
              <div className="space-y-1">
                {activity?.map((item, index) => (
                  <div key={item.id} className="relative flex gap-3 pb-5 last:pb-0">
                    {index < (activity?.length ?? 0) - 1 && <span className="absolute left-[7px] top-4 h-full w-px bg-white/[0.08]" />}
                    <span className={cn('relative z-10 mt-1 h-3.5 w-3.5 shrink-0 rounded-full border-2 border-ink-900', index === 0 ? 'bg-volt' : 'bg-white/25')} />
                    <div>
                      <p className="text-xs font-medium text-white/85">{item.title}</p>
                      <p className="mt-0.5 text-[11px] text-white/40">{item.detail}</p>
                      <p className="mt-1 flex items-center gap-1 text-[10px] text-white/30"><Clock3 className="h-2.5 w-2.5" />{new Date(item.at).toLocaleDateString('en-UG', { day: 'numeric', month: 'short' })}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick links */}
            <div className="glass-gradient p-6">
              <h3 className="mb-4 font-display text-base font-bold text-white">Quick links</h3>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { to: '/leaderboards', label: 'Leaderboards', icon: Trophy },
                  { to: '/games', label: 'Games', icon: Gamepad2 },
                  { to: '/notifications', label: 'Alerts', icon: CalendarDays },
                  { to: '/profile', label: 'Profile', icon: Users },
                ].map(({ to, label, icon: Icon }) => (
                  <Link key={to} to={to} className="flex flex-col items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 text-center transition hover:border-volt/30 hover:bg-volt/5">
                    <Icon className="h-4 w-4 text-white/50" />
                    <span className="text-[11px] font-medium text-white/65">{label}</span>
                  </Link>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </section>
    </PageTransition>
  )
}
