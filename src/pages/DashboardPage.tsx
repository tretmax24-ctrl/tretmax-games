import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  BellRing,
  ClipboardCheck,
  FileCheck2,
  Gamepad2,
  Radio,
  Swords,
  Trophy,
  Users,
} from 'lucide-react'
import { repository } from '@/data'
import { gameById } from '@/data/fixtures/games'
import { useAccess } from '@/lib/access'
import { queryKeys } from '@/lib/query'
import { hasPermission } from '@/lib/rbac'
import { rankTier } from '@/lib/ranking'
import { cn, formatCurrency, formatNumber, timeUntil } from '@/lib/utils'
import { useAuth } from '@/store/useAuth'
import {
  Avatar,
  Button,
  CardSkeleton,
  DataRow,
  EmptyState,
  ErrorState,
  Panel,
  ProgressBar,
  StatusChip,
} from '@/components/ui/primitives'
import { AnimatedNumber, PageTransition } from '@/components/motion/Motion'
import { OnboardingChecklist } from '@/components/onboarding/OnboardingChecklist'

export function DashboardPage() {
  const { playerId, handle } = useAuth()
  const access = useAccess()
  const canViewAdmin = Boolean(playerId) && hasPermission(access, 'admin.view')
  const { data: player, isError, refetch } = useQuery({ queryKey: queryKeys.player(playerId!), queryFn: () => repository.getPlayer(playerId!) })
  const { data: tournaments = [] } = useQuery({ queryKey: queryKeys.tournaments({}), queryFn: () => repository.getTournaments() })
  const { data: teams = [] } = useQuery({ queryKey: queryKeys.teams, queryFn: repository.getTeams })
  const { data: activity = [] } = useQuery({ queryKey: queryKeys.activity, queryFn: repository.getActivity })
  const { data: submissions = [] } = useQuery({ queryKey: queryKeys.submissions, queryFn: repository.getResultSubmissions })
  const { data: notifications = [] } = useQuery({ queryKey: queryKeys.notifications, queryFn: repository.getNotifications })

  if (isError) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16">
        <ErrorState message="Dashboard data could not be loaded." onRetry={() => void refetch()} />
      </div>
    )
  }

  if (!player) {
    return <div className="mx-auto max-w-7xl px-4 py-16"><CardSkeleton /></div>
  }

  const tier = rankTier(player.stats.rankPoints)
  const tierProgress = Math.min(100, ((player.stats.rankPoints - tier.floor) / (tier.next - tier.floor)) * 100)
  const myTournaments = tournaments.filter((event) => playerId && event.registeredPlayerIds.includes(playerId))
  const myTeams = teams.filter((team) => playerId && team.memberIds.includes(playerId))
  const liveEvents = tournaments.filter((event) => event.status === 'live')

  const kpis = [
    {
      id: 'check-ins-due',
      label: 'Check-ins due',
      value: tournaments.reduce(
        (total, event) => total + event.registeredPlayerIds.filter((id) => !event.checkedInPlayerIds.includes(id)).length,
        0,
      ),
      hint: 'Registered players awaiting confirmation',
      icon: ClipboardCheck,
    },
    {
      id: 'live-events',
      label: 'Live events',
      value: liveEvents.length,
      hint: 'Events currently in play',
      icon: Radio,
    },
    {
      id: 'pending-review',
      label: 'Pending review',
      value: submissions.filter((submission) => submission.status === 'pending').length,
      hint: 'Submitted results awaiting a decision',
      icon: FileCheck2,
    },
    {
      id: 'unread-alerts',
      label: 'Unread alerts',
      value: notifications.filter((notification) => !notification.read).length,
      hint: 'Messages not yet acknowledged',
      icon: BellRing,
    },
  ]

  const queueTotal = kpis.reduce((total, kpi) => total + kpi.value, 0)

  return (
    <PageTransition>
      <section className="border-b border-line bg-canvas py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="mb-5 text-xs text-muted">Player operations</p>
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-center gap-5">
              <Avatar name={player.handle} avatarUrl={player.avatarUrl} size="lg" ring />
              <div>
                <p className="text-xs text-muted">Welcome back,</p>
                <h1 className="font-display text-3xl font-semibold tracking-tight text-text">@{handle ?? player.handle}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <StatusChip tone="info">{tier.label}</StatusChip>
                  <span className="numeric text-xs text-muted">{formatNumber(player.stats.rankPoints)} RP</span>
                  {player.verified && <StatusChip tone="success">Verified</StatusChip>}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/tournaments" className="rounded-r4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"><Button variant="secondary" size="sm"><Swords className="h-4 w-4" /> Find matches</Button></Link>
              <Link to="/profile" className="rounded-r4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"><Button size="sm">View profile</Button></Link>
            </div>
          </div>

          <Panel className="mt-8 bg-elevated p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-text">Rank progression</p>
                <p className="mt-1 text-xs text-muted">{formatNumber(player.stats.rankPoints)} of {formatNumber(tier.next)} rank points</p>
              </div>
              <div className="sm:w-1/2">
                <ProgressBar value={tierProgress} label={`Progress to ${tier.label}`} />
              </div>
            </div>
          </Panel>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-6"><OnboardingChecklist /></div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {kpis.map((kpi) => {
            const Icon = kpi.icon
            return (
              <Panel tight key={kpi.id} data-dashboard-kpi={kpi.id}>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-xs font-medium text-muted">{kpi.label}</span>
                  <Icon aria-hidden="true" className="h-4 w-4 text-muted" />
                </div>
                <div className="mt-3">
                  <AnimatedNumber value={kpi.value} className="font-display text-3xl font-semibold text-text" />
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted">{kpi.hint}</p>
              </Panel>
            )
          })}
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Panel>
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-line pb-4">
              <h2 className="font-display text-lg font-semibold text-text">My tournaments</h2>
              <Link to="/tournaments" className="rounded-r4 text-xs font-semibold text-muted hover:text-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">All events</Link>
            </div>
            {myTournaments.length ? (
              <div>
                {myTournaments.map((event) => {
                  const checkedIn = Boolean(playerId && event.checkedInPlayerIds.includes(playerId))
                  return (
                    <Link key={event.id} to={`/tournaments/${event.id}`} className="block rounded-r4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                      <DataRow
                        label={
                          <span className="flex min-w-0 flex-wrap items-center gap-2">
                            <span className="truncate font-semibold text-text">{event.title}</span>
                            <StatusChip tone={event.status === 'live' ? 'danger' : 'neutral'} dot={event.status === 'live'}>
                              {event.status}
                            </StatusChip>
                          </span>
                        }
                        meta={<span className="numeric shrink-0 text-xs text-muted">{timeUntil(event.startDate)}</span>}
                      >
                        <span className="flex min-w-0 flex-col gap-1">
                          <span className="truncate text-xs text-muted">{gameById[event.gameId]?.name} · {event.region}</span>
                          {checkedIn && <span className="flex items-center gap-1 text-xs text-[color:var(--status-live)]"><ClipboardCheck className="h-3.5 w-3.5" /> Checked in</span>}
                        </span>
                      </DataRow>
                    </Link>
                  )
                })}
              </div>
            ) : (
              <EmptyState
                title="No events entered"
                description="Register for an event to see it here."
                action={<Link to="/tournaments" className="rounded-r4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"><Button size="sm">Find an event</Button></Link>}
              />
            )}
          </Panel>

          <Panel>
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-line pb-4">
              <h2 className="font-display text-lg font-semibold text-text">Operations queue</h2>
              <StatusChip tone={queueTotal ? 'warning' : 'success'}>{queueTotal ? 'Action needed' : 'Clear'}</StatusChip>
            </div>
            {queueTotal === 0 ? (
              <EmptyState title="Queue clear" description="No check-ins, reviews or alerts are waiting." />
            ) : (
              kpis.filter((kpi) => kpi.value > 0).map((kpi) => (
                <DataRow
                  key={kpi.id}
                  label={<span className="text-xs text-text">{kpi.label}</span>}
                  value={<AnimatedNumber value={kpi.value} className="text-sm font-semibold text-text" />}
                  meta={<span className="text-[11px] text-muted">{kpi.hint}</span>}
                />
              ))
            )}
            {canViewAdmin && (
              <div className="border-t border-line pt-3">
                <Link to="/admin/overview" className="rounded-r4 text-xs font-semibold text-muted hover:text-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                  Open admin dashboard
                </Link>
              </div>
            )}
          </Panel>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <Panel>
            <div className="mb-4 flex items-center gap-2 border-b border-line pb-4">
              <Radio aria-hidden="true" className="h-4 w-4 text-[color:var(--status-live)]" />
              <h2 className="font-display text-base font-semibold text-text">Live right now</h2>
            </div>
            {liveEvents.length ? (
              liveEvents.map((event) => (
                <Link key={event.id} to={`/tournaments/${event.id}`} className="block rounded-r4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                  <DataRow
                    label={<span className="truncate text-xs font-semibold text-text">{event.title}</span>}
                    meta={<span className="numeric shrink-0 text-[11px] text-muted">{event.currentParticipants} playing</span>}
                  />
                </Link>
              ))
            ) : (
              <EmptyState title="No live events" description="No events are live at the moment." />
            )}
          </Panel>

          <Panel>
            <div className="mb-4 flex items-center gap-2 border-b border-line pb-4">
              <Users aria-hidden="true" className="h-4 w-4 text-muted" />
              <h2 className="font-display text-base font-semibold text-text">My teams</h2>
            </div>
            {myTeams.length ? (
              myTeams.map((team) => (
                <Link key={team.id} to="/teams" className="block rounded-r4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                  <DataRow
                    label={<span className="truncate text-xs font-semibold text-text">{team.name}</span>}
                    meta={<span className="text-[11px] text-muted">{team.captainId === playerId ? 'Captain' : 'Member'}</span>}
                  />
                </Link>
              ))
            ) : (
              <EmptyState title="No teams yet" description="No team memberships yet." />
            )}
            <div className="border-t border-line pt-3"><Link to="/teams" className="rounded-r4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"><Button variant="ghost" size="sm" className="w-full">Manage teams</Button></Link></div>
          </Panel>

          <Panel>
            <div className="mb-4 flex items-center gap-2 border-b border-line pb-4">
              <Trophy aria-hidden="true" className="h-4 w-4 text-muted" />
              <h2 className="font-display text-base font-semibold text-text">Recent activity</h2>
            </div>
            {activity.length ? (
              activity.slice(0, 4).map((item, index) => (
                <DataRow
                  key={item.id}
                  className={cn(index === 0 && 'bg-surface')}
                  label={<span className="text-xs font-medium text-text">{item.title}</span>}
                  meta={<span className="text-[11px] text-muted">{new Date(item.at).toLocaleDateString('en-UG', { day: 'numeric', month: 'short' })}</span>}
                >
                  <span className="truncate text-[11px] text-muted">{item.detail}</span>
                </DataRow>
              ))
            ) : (
              <EmptyState title="No recent activity" description="No activity has been recorded yet." />
            )}
          </Panel>
        </div>

        <Panel className="mt-6 flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex items-center gap-3">
            <Gamepad2 aria-hidden="true" className="h-4 w-4 text-muted" />
            <div>
              <p className="text-sm font-semibold text-text">Prize earnings</p>
              <p className="numeric text-xl font-semibold text-text">{formatCurrency(player.stats.earnings)}</p>
            </div>
          </div>
          <Link to="/leaderboards" className="rounded-r4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"><Button variant="secondary" size="sm">Open leaderboards</Button></Link>
        </Panel>
      </section>
    </PageTransition>
  )
}
