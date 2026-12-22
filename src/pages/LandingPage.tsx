import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
} from 'lucide-react'
import { repository } from '@/data'
import { queryKeys } from '@/lib/query'
import { isRegistrationOpen } from '@/lib/scheduling'
import { tournamentStatusCopy, tournamentStatusDisplay, tournamentStatusTone } from '@/lib/statusCopy'
import { formatDate } from '@/lib/utils'
import { GameCard } from '@/components/cards/GameCard'
import { TournamentCard } from '@/components/cards/TournamentCard'
import { GameArtBackdrop } from '@/components/art/GameArt'
import {
  Button,
  CardSkeleton,
  Panel,
  SectionHeading,
  Skeleton,
  StatusChip,
} from '@/components/ui/primitives'
import {
  AnimatedNumber,
  CrystalLiveCard,
  PageTransition,
  ProgressTrack,
  Reveal,
  Stagger,
  StaggerItem,
} from '@/components/motion/Motion'
import type { TournamentStatus } from '@/types'

const statusRail: TournamentStatus[] = ['registering', 'check-in', 'live', 'upcoming', 'completed']
const activeStatuses: TournamentStatus[] = ['registering', 'check-in', 'upcoming', 'live']

export function LandingPage() {
  const { data: games, isLoading: gamesLoading } = useQuery({ queryKey: queryKeys.games, queryFn: repository.getGames })
  const { data: tournaments, isLoading: tournamentsLoading } = useQuery({
    queryKey: queryKeys.tournaments({}),
    queryFn: () => repository.getTournaments(),
  })
  const { data: players } = useQuery({ queryKey: queryKeys.players, queryFn: repository.getPlayers })

  const allEvents = tournaments ?? []
  const liveCount = allEvents.filter((item) => item.status === 'live').length
  const registrationCount = allEvents.filter((item) => isRegistrationOpen(item)).length
  const featured = allEvents.filter((item) => item.featured || item.status === 'live').slice(0, 3)
  const nextFixture = allEvents
    .filter((item) => activeStatuses.includes(item.status))
    .slice()
    .sort((a, b) => Date.parse(a.startDate) - Date.parse(b.startDate))[0]
  const nextFixtureStatus = nextFixture ? tournamentStatusDisplay(nextFixture) : null
  const heroTournament = featured[0] ?? nextFixture ?? allEvents[0]
  const heroGame = heroTournament ? games?.find((game) => game.id === heroTournament.gameId) : undefined

  const gameStats = new Map<string, { live: number; participants: number }>()
  for (const event of allEvents) {
    const current = gameStats.get(event.gameId) ?? { live: 0, participants: 0 }
    if (event.status === 'live') current.live += 1
    current.participants += event.currentParticipants
    gameStats.set(event.gameId, current)
  }

  return (
    <PageTransition>
      <section data-landing-hero className="border-b border-line bg-canvas">
        <div className="mx-auto grid max-w-7xl gap-7 px-4 py-9 sm:px-6 sm:py-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:px-8 lg:py-12">
          <div data-landing-intro className="min-w-0">
            <StatusChip>Uganda's competition hub</StatusChip>
            <h1 className="landing-headline mt-4 max-w-xl font-display text-3xl font-semibold leading-[1.08] tracking-tight text-text sm:text-4xl sm:leading-tight">
              Find a tournament. Climb the board.
            </h1>
            <p className="mt-3 max-w-prose text-sm leading-relaxed text-muted">
              Register for published events, check in on time, follow each round, and see verified standings after
              results are approved.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/tournaments">
                <Button
                  size="lg"
                  className="rounded-r5 bg-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                >
                  Browse events
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link to="/leaderboards">
                <Button
                  size="lg"
                  variant="secondary"
                  className="rounded-r5 focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                >
                  View standings
                </Button>
              </Link>
            </div>

            <div data-landing-metrics className="mt-6 grid grid-cols-2 gap-x-4 sm:grid-cols-4">
              {[
                { label: 'Live now', value: liveCount, icon: <Activity className="h-4 w-4" aria-hidden="true" /> },
                { label: 'Registration open', value: registrationCount, icon: <ClipboardList className="h-4 w-4" aria-hidden="true" /> },
                { label: 'Events listed', value: allEvents.length, icon: <Trophy className="h-4 w-4" aria-hidden="true" /> },
                { label: 'Players ranked', value: players?.length ?? 0, icon: <Users className="h-4 w-4" aria-hidden="true" /> },
              ].map((item) => (
                <div key={item.label} className="flex min-w-0 items-center gap-2.5 border-t border-line py-3 sm:gap-3">
                  <span className="shrink-0 text-muted">{item.icon}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs text-muted">{item.label}</span>
                    <span className="numeric block text-xl font-semibold leading-tight text-text">
                      <AnimatedNumber value={item.value} />
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <Reveal className="min-w-0">
            <Panel data-landing-featured className="rounded-r6 border-line bg-panel p-4 sm:p-5">
              {heroTournament && (
                <GameArtBackdrop
                  gameId={heroTournament.gameId}
                  className="mb-4 h-24 border border-line sm:h-28"
                />
              )}
              <div className="mb-4 flex items-center justify-between gap-3 border-b border-line pb-3">
                <div>
                  <p className="text-xs font-medium text-muted">Featured event</p>
                  <p className="mt-1 text-xs text-muted">A live look at the competition board</p>
                </div>
                <Swords className="h-5 w-5 text-muted" aria-hidden="true" />
              </div>

              {tournamentsLoading || gamesLoading ? (
                <div aria-busy="true">
                  <Skeleton className="h-10 w-40" />
                  <Skeleton className="mt-5 h-7 w-3/4" />
                  <Skeleton className="mt-3 h-3 w-full" />
                  <Skeleton className="mt-6 h-1.5 w-full" />
                </div>
              ) : heroTournament ? (
                <CrystalLiveCard tournament={heroTournament} game={heroGame} />
              ) : (
                <div>
                  <h2 className="font-display text-xl font-semibold text-text">No events published</h2>
                  <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted">
                    New events will appear here when registration opens.
                  </p>
                </div>
              )}
              {heroTournament && (
                <Link
                  to={`/tournaments/${heroTournament.id}`}
                  className="mt-4 inline-flex items-center gap-1 rounded-r3 text-xs font-semibold text-muted hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  View event details
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </Panel>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-5 px-4 py-12 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-8">
        <Panel className="rounded-r5 bg-panel p-6">
          <div className="mb-5 flex items-center justify-between gap-3 border-b border-line pb-4">
            <div>
              <p className="text-xs font-medium text-muted">Competition status</p>
              <h2 className="mt-1 font-display text-xl font-semibold text-text">Board at a glance</h2>
            </div>
            <ShieldCheck className="h-5 w-5 text-muted" aria-hidden="true" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {statusRail.map((status) => {
              const count = status === 'registering'
                ? registrationCount
                : allEvents.filter((item) => item.status === status).length
              return (
                <div key={status} className="flex items-center justify-between gap-3 border-t border-line pt-3">
                  <StatusChip tone={tournamentStatusTone[status]}>{tournamentStatusCopy[status]}</StatusChip>
                  <AnimatedNumber
                    value={count}
                    className="text-sm font-semibold text-text"
                  />
                </div>
              )
            })}
          </div>
        </Panel>

        <Panel className="rounded-r5 bg-panel p-6">
          <div className="mb-5 flex items-center justify-between gap-3 border-b border-line pb-4">
            <div>
              <p className="text-xs font-medium text-muted">Next fixture</p>
              <h2 className="mt-1 font-display text-xl font-semibold text-text">Up next on the calendar</h2>
            </div>
            <CalendarDays className="h-5 w-5 text-muted" aria-hidden="true" />
          </div>
          {nextFixture && nextFixtureStatus ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip tone={nextFixtureStatus.tone} dot={nextFixture.status === 'live'}>
                  {nextFixtureStatus.label}
                </StatusChip>
                <StatusChip>{nextFixture.region}</StatusChip>
              </div>
              <h3 className="font-display text-2xl font-semibold text-text">{nextFixture.title}</h3>
              <p className="numeric text-sm text-muted">{formatDate(nextFixture.startDate)}</p>
              <div className="flex items-center justify-between gap-3 text-xs text-muted">
                <span>Slots filled</span>
                <span className="numeric tabular-nums text-text">
                  {nextFixture.currentParticipants}/{nextFixture.maxParticipants}
                </span>
              </div>
              <ProgressTrack
                value={nextFixture.currentParticipants}
                max={nextFixture.maxParticipants}
                label={`${nextFixture.title} capacity`}
              />
              <Link to={`/tournaments/${nextFixture.id}`} className="inline-flex">
                <Button
                  variant="secondary"
                  size="sm"
                  className="rounded-r4 focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                >
                  Open event brief
                </Button>
              </Link>
            </div>
          ) : (
            <p className="max-w-prose text-sm leading-relaxed text-muted">No active fixture is scheduled right now.</p>
          )}
        </Panel>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Open and live"
          title="Featured competitions"
          description="Event status, entry and capacity come from the current event records."
          action={
            <Link
              to="/tournaments"
              className="flex items-center gap-1 rounded-r3 text-sm font-semibold text-muted hover:text-text focus-visible:ring-2 focus-visible:ring-accent"
            >
              All events
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          }
        />
        {tournamentsLoading ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => <CardSkeleton key={i} />)}
          </div>
        ) : (
          <Stagger className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {featured.map((event) => (
              <StaggerItem key={event.id} className="h-full">
                <TournamentCard tournament={event} />
              </StaggerItem>
            ))}
          </Stagger>
        )}
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Game index"
          title="Supported titles"
          description="Counts are derived from the published event records."
          action={
            <Link
              to="/games"
              className="flex items-center gap-1 rounded-r3 text-sm font-semibold text-muted hover:text-text focus-visible:ring-2 focus-visible:ring-accent"
            >
              All games
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          }
        />
        {gamesLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => <CardSkeleton key={i} />)}
          </div>
        ) : (
          <Stagger className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {(games ?? []).slice(0, 4).map((game) => (
              <StaggerItem key={game.id} className="h-full">
                <GameCard
                  game={game}
                  liveEvents={gameStats.get(game.id)?.live ?? 0}
                  participants={gameStats.get(game.id)?.participants ?? 0}
                />
              </StaggerItem>
            ))}
          </Stagger>
        )}
      </section>

      <section className="border-t border-line">
        <div className="mx-auto grid max-w-7xl gap-4 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
          {[
            {
              icon: ClipboardList,
              title: 'Entry rules',
              text: 'Eligibility, check-in requirements and registration deadlines on every event brief.',
              to: '/tournaments?status=registering',
              action: 'Review open events',
            },
            {
              icon: Trophy,
              title: 'Standings',
              text: 'Rank points move only after a submitted result passes review.',
              to: '/leaderboards',
              action: 'Open standings',
            },
            {
              icon: ShieldCheck,
              title: 'Result review',
              text: 'Evidence notes and referee decisions stay attached to the match record.',
              to: '/tournaments',
              action: 'Track competitions',
            },
          ].map((item) => (
            <Panel key={item.title} className="flex h-full flex-col rounded-r5 bg-panel p-5">
              <item.icon className="h-5 w-5 text-muted" aria-hidden="true" />
              <h2 className="mt-4 font-display text-lg font-semibold text-text">{item.title}</h2>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{item.text}</p>
              <Link
                to={item.to}
                className="mt-5 inline-flex items-center gap-1 rounded-r3 text-xs font-semibold text-muted hover:text-text focus-visible:ring-2 focus-visible:ring-accent"
              >
                {item.action}
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Panel>
          ))}
        </div>
      </section>
    </PageTransition>
  )
}
