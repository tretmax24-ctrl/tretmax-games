import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Crown, ShieldCheck, Swords, Trophy } from 'lucide-react'
import { repository } from '@/data'
import { queryKeys } from '@/lib/query'
import { GameCard } from '@/components/cards/GameCard'
import { TournamentCard } from '@/components/cards/TournamentCard'
import { GameArtStrip } from '@/components/art/GameArt'
import { Button, CardSkeleton, SectionHeading, Skeleton } from '@/components/ui/primitives'
import { CrystalLiveCard, PageTransition, Stagger, StaggerItem } from '@/components/motion/Motion'

export function LandingPage() {
  const { data: games, isLoading: gamesLoading } = useQuery({ queryKey: queryKeys.games, queryFn: repository.getGames })
  const { data: tournaments, isLoading: tournamentsLoading } = useQuery({
    queryKey: queryKeys.tournaments({}),
    queryFn: () => repository.getTournaments(),
  })

  const featured = tournaments?.filter((item) => item.featured || item.status === 'live').slice(0, 3) ?? []
  const live = tournaments?.filter((item) => item.status === 'live') ?? []
  const heroTournament = featured[0] ?? live[0]
  const heroGame = heroTournament ? games?.find((game) => game.id === heroTournament.gameId) : undefined

  return (
    <PageTransition>
      {/* ---------------- HERO ---------------- */}
      <section>
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-16 pt-16 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:pb-20 lg:pt-20">
          <div>
            <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-white">
              Tournaments, brackets and a verified rank.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-white/55">
              Find an event, register with your team, follow the bracket and submit results. Rank points come from confirmed competition, not self-reported scores.
            </p>
            <div className="mt-8">
              <Link to="/tournaments">
                <Button size="lg">
                  Explore tournaments
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            </div>
          </div>

          {/* Hero operational panel — the live card is selected from repository data. */}
          <div className="mx-auto w-full max-w-lg">
            {tournamentsLoading || gamesLoading ? (
              <div className="surface p-6 sm:p-8" aria-busy="true">
                <Skeleton className="h-10 w-40" />
                <Skeleton className="mt-5 h-7 w-3/4" />
                <Skeleton className="mt-3 h-3 w-full" />
                <Skeleton className="mt-2 h-3 w-5/6" />
                <Skeleton className="mt-6 h-1.5 w-full" />
              </div>
            ) : heroTournament ? (
              <div className="surface p-6 sm:p-8">
                <CrystalLiveCard tournament={heroTournament} game={heroGame} />
              </div>
            ) : (
              <div className="surface p-6 text-center sm:p-8">
                <h2 className="font-display text-xl font-bold text-white">No featured tournament yet</h2>
                <p className="mt-2 text-sm leading-relaxed text-white/55">
                  The next arena is being prepared. Check back soon.
                </p>
                <Link to="/tournaments" className="mt-5 inline-flex">
                  <Button variant="ghost" size="sm">
                    Browse tournaments
                  </Button>
                </Link>
              </div>
            )}
            <div className="mt-6">
              <GameArtStrip />
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- FEATURED TOURNAMENTS ---------------- */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Open events"
          title="Featured tournaments"
          description="Register for open events across the supported titles."
          action={
            <Link to="/tournaments" className="group flex items-center gap-1 text-sm font-semibold text-accent">
              All tournaments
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
            {featured.map((tournament) => (
              <StaggerItem key={tournament.id} className="h-full">
                <TournamentCard tournament={tournament} />
              </StaggerItem>
            ))}
          </Stagger>
        )}
      </section>

      {/* ---------------- GAMES ---------------- */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Choose your arena"
          title="Games we run"
          description="Seven titles with their own formats, identifiers and ranking paths."
          action={
            <Link to="/games" className="group flex items-center gap-1 text-sm font-semibold text-accent">
              See all games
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
            {games?.slice(0, 4).map((game) => (
              <StaggerItem key={game.id} className="h-full">
                <GameCard game={game} />
              </StaggerItem>
            ))}
          </Stagger>
        )}
      </section>

      {/* ---------------- HOW COMPETITION WORKS ---------------- */}
      <section className="border-y border-line bg-surface/40 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <p className="eyebrow justify-center">The pathway</p>
            <h2 className="mt-2 font-display text-3xl font-bold text-white">From signup to verified rank</h2>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {[
              {
                icon: Swords,
                title: 'Find your event',
                text: 'Browse tournaments, filter by format and entry, then register your spot.',
              },
              {
                icon: Trophy,
                title: 'Play the bracket',
                text: 'Check in, follow each round and submit results for review.',
              },
              {
                icon: ShieldCheck,
                title: 'Earn a verified rank',
                text: 'Build a team, collect rank points from confirmed matches and climb the standings.',
              },
            ].map((item) => (
              <div key={item.title} className="surface h-full p-6">
                <span className="mb-5 grid h-11 w-11 place-items-center rounded-md border border-line bg-surface-raised text-accent">
                  <item.icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="font-display text-lg font-bold text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/55">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- FINAL CTA ---------------- */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="surface px-6 py-12 text-center sm:px-12">
          <Crown className="mx-auto mb-4 h-6 w-6 text-accent" aria-hidden="true" />
          <h2 className="font-display text-3xl font-bold text-white">Your next match is waiting</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/55">
            Create a free player profile, find an event and start competing.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link to="/auth">
              <Button size="lg">
                Create free account
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
            <Link to="/leaderboards">
              <Button size="lg" variant="ghost">
                View leaderboards
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </PageTransition>
  )
}
