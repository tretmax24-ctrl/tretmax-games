import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  ChevronRight,
  Crown,
  Play,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
  Zap,
} from 'lucide-react'
import { repository } from '@/data'
import { queryKeys } from '@/lib/query'
import { GameCard } from '@/components/cards/GameCard'
import { TournamentCard } from '@/components/cards/TournamentCard'
import { GameArtStrip } from '@/components/art/GameArt'
import { Badge, Button, CardSkeleton, SectionHeading, Skeleton, StatTile } from '@/components/ui/primitives'
import { ArenaLights, CountUp, CrystalLiveCard, CrystalScan, PageTransition, Reveal, Stagger, StaggerItem, Ticker } from '@/components/motion/Motion'
import { LottieAsset } from '@/components/motion/LottieAsset'

const ACTIVE_TOURNAMENT_STATUSES = new Set(['registering', 'check-in', 'upcoming', 'live'])

export function LandingPage() {
  const { data: games, isLoading: gamesLoading } = useQuery({ queryKey: queryKeys.games, queryFn: repository.getGames })
  const { data: tournaments, isLoading: tournamentsLoading } = useQuery({
    queryKey: queryKeys.tournaments({}),
    queryFn: () => repository.getTournaments(),
  })

  const featured = tournaments?.filter((item) => item.featured || item.status === 'live').slice(0, 3) ?? []
  const live = tournaments?.filter((item) => item.status === 'live') ?? []
  const activeTournaments = tournaments?.filter((item) => ACTIVE_TOURNAMENT_STATUSES.has(item.status)).length ?? 0
  const totalPlayers = (games ?? []).reduce((sum, game) => sum + game.totalPlayers, 0)
  const heroTournament = featured[0] ?? live[0]
  const heroGame = heroTournament ? games?.find((game) => game.id === heroTournament.gameId) : undefined

  return (
    <PageTransition>
      {/* ---------------- HERO ---------------- */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -left-40 top-10 h-[30rem] w-[30rem] rounded-full bg-volt/10 blur-[120px]" />
        <div className="pointer-events-none absolute -right-32 top-0 h-[32rem] w-[32rem] rounded-full bg-violet/20 blur-[140px]" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-aqua/10 blur-[120px]" />

        <div className="mx-auto grid max-w-7xl items-center gap-14 px-4 pb-20 pt-20 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:pb-28 lg:pt-28">
          <div>
            <Reveal>
              <Badge tone="volt" dot className="mb-6">
                Season 3 · Now live in Uganda
              </Badge>
            </Reveal>
            <Reveal delay={0.08}>
              <h1 className="font-display text-5xl font-bold leading-[1.02] tracking-tight text-white sm:text-6xl lg:text-7xl">
                Competitive gaming,
                <br />
                <span className="gradient-text">amplified.</span>
              </h1>
            </Reveal>
            <Reveal delay={0.16}>
              <p className="mt-6 max-w-xl text-base leading-relaxed text-white/55 sm:text-lg">
                Discover tournaments, build your squad, and climb the ranks on Uganda's most ambitious esports platform.
                Every match counts. Every legend starts somewhere.
              </p>
            </Reveal>
            <Reveal delay={0.24}>
              <div className="mt-9 flex flex-wrap items-center gap-3">
                <Link to="/tournaments">
                  <Button size="lg" className="group">
                    Explore tournaments
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </Button>
                </Link>
                <Link to="/games">
                  <Button size="lg" variant="ghost">
                    <Play className="h-4 w-4" />
                    Browse games
                  </Button>
                </Link>
              </div>
            </Reveal>
            <Reveal delay={0.32}>
              {gamesLoading || tournamentsLoading ? (
                <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-4" aria-busy="true">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i}>
                      <Skeleton className="h-7 w-24" />
                      <Skeleton className="mt-2 h-3 w-20" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-4">
                  {[
                    { value: (games ?? []).length, suffix: '', label: 'games supported' },
                    { value: totalPlayers, suffix: '', label: 'registered players' },
                    { value: activeTournaments, suffix: '', label: 'active tournaments' },
                    { value: live.length, suffix: '', label: 'live events' },
                  ].map((stat) => (
                    <div key={stat.label}>
                      <div className="font-display text-2xl font-bold text-white">
                        <CountUp value={stat.value} suffix={stat.suffix} />
                      </div>
                      <div className="text-xs text-white/40">{stat.label}</div>
                    </div>
                  ))}
                </div>
              )}
            </Reveal>
          </div>

          {/* Hero visual — Crystal Broadcast glass card over drifting lights */}
          <Reveal delay={0.2} className="relative">
            <div className="relative mx-auto w-full max-w-lg">
              <ArenaLights />
              {tournamentsLoading || gamesLoading ? (
                <div className="glass-gradient relative overflow-hidden p-6 sm:p-8" aria-busy="true">
                  <Skeleton className="h-10 w-40" />
                  <Skeleton className="mt-5 h-7 w-3/4" />
                  <Skeleton className="mt-3 h-3 w-full" />
                  <Skeleton className="mt-2 h-3 w-5/6" />
                  <Skeleton className="mt-6 h-1.5 w-full" />
                </div>
              ) : heroTournament ? (
                <div className="glass-gradient relative overflow-hidden p-6 sm:p-8">
                  <CrystalScan />
                  <CrystalLiveCard tournament={heroTournament} game={heroGame} />
                </div>
              ) : (
                <div className="glass-gradient relative overflow-hidden p-6 text-center sm:p-8">
                  <h2 className="relative font-display text-xl font-bold text-white">No featured tournament yet</h2>
                  <p className="relative mt-2 text-sm leading-relaxed text-white/55">
                    The next arena is being prepared. Check back soon.
                  </p>
                  <Link to="/tournaments" className="relative mt-5 inline-flex">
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
          </Reveal>
        </div>

        {/* ticker */}
        <div className="relative border-y border-white/[0.08] bg-white/[0.02] py-3">
          <Ticker>
            {[
              ...live.map((event) => ({ id: event.id, title: event.title, label: 'Live bracket updating' })),
              ...(games ?? []).map((game) => ({ id: game.id, title: game.name, label: 'Registration open' })),
            ].map((item) => (
              <span key={item.id} className="flex shrink-0 items-center gap-2 text-xs text-white/45">
                <span className="h-1.5 w-1.5 rounded-full bg-volt" />
                <strong className="font-semibold text-white/70">{item.title}</strong>
                <span>·</span>
                <span>{item.label}</span>
              </span>
            ))}
          </Ticker>
        </div>
      </section>

      {/* ---------------- STATS ---------------- */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <Stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Registered players', value: '52,410', icon: <Users className="h-4 w-4" />, gradient: 'var(--aurora)' },
            { label: 'Tournaments hosted', value: '318', icon: <Trophy className="h-4 w-4" />, gradient: 'linear-gradient(90deg,#FF5E3A,#FF2E7E)' },
            { label: 'Prizes distributed', value: 'UGX 84M', icon: <Zap className="h-4 w-4" />, gradient: 'linear-gradient(90deg,#35E0FF,#8B5CF6)' },
            { label: 'Fair play score', value: '99.2%', icon: <ShieldCheck className="h-4 w-4" />, gradient: 'linear-gradient(90deg,#C6FF4A,#22C55E)' },
          ].map((tile) => (
            <StaggerItem key={tile.label}>
              <StatTile {...tile} />
            </StaggerItem>
          ))}
        </Stagger>
      </section>

      {/* ---------------- FEATURED TOURNAMENTS ---------------- */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Don't miss out"
          title={
            <>
              Featured <span className="gradient-text">tournaments</span>
            </>
          }
          description="Hand-picked events with the biggest stakes and the fiercest competition."
          action={
            <Link to="/tournaments" className="group flex items-center gap-1 text-sm font-semibold text-volt">
              All tournaments
              <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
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
      <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Choose your arena"
          title={
            <>
              Games we <span className="gradient-text-ember">run</span>
            </>
          }
          description="Seven battlegrounds, each with its own formats, rules and road to glory."
          action={
            <Link to="/games" className="group flex items-center gap-1 text-sm font-semibold text-volt">
              See all games
              <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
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

      {/* ---------------- HOW IT WORKS ---------------- */}
      <section className="relative overflow-hidden border-y border-white/[0.08] bg-white/[0.015] py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto mb-14 max-w-2xl text-center">
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.24em] text-volt/80">The pathway</p>
            <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
              From signup to <span className="gradient-text">champion</span>
            </h2>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {[
              {
                step: '01',
                icon: Swords,
                title: 'Build your identity',
                text: 'Claim a handle, link your game IDs and create or join a team. Your competitive profile lives here.',
                gradient: 'var(--aurora)',
              },
              {
                step: '02',
                icon: Trophy,
                title: 'Enter the arena',
                text: 'Find tournaments that fit your game and schedule. Register, check in, and get your bracket slot.',
                gradient: 'linear-gradient(135deg,#FF5E3A,#FF2E7E)',
              },
              {
                step: '03',
                icon: Crown,
                title: 'Climb & collect',
                text: 'Submit results, earn rank points and unlock achievements as you rise up the leaderboards.',
                gradient: 'linear-gradient(135deg,#8B5CF6,#35E0FF)',
              },
            ].map((item, index) => (
              <Reveal key={item.step} delay={index * 0.1}>
                <div className="glass-gradient relative h-full overflow-hidden p-7">
                  <span className="absolute -right-2 -top-4 font-display text-7xl font-bold text-white/[0.04]">{item.step}</span>
                  <div className="relative">
                    <span className="mb-6 grid h-12 w-12 place-items-center rounded-2xl" style={{ background: item.gradient }}>
                      <item.icon className="h-5 w-5 text-white" />
                    </span>
                    {index === 2 && (
                      <LottieAsset src="/motion/trophy.json" label="Trophy animation" className="absolute -right-14 -top-4 h-20 w-20" />
                    )}
                  </div>
                  <h3 className="font-display text-xl font-bold text-white">{item.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-white/50">{item.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- FINAL CTA ---------------- */}
      <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <Reveal>
          <div className="glass-gradient scanlines relative overflow-hidden px-6 py-16 text-center sm:px-12">
            <div className="absolute -left-20 -top-20 h-64 w-64 rounded-full bg-volt/20 blur-[100px]" />
            <div className="absolute -bottom-24 -right-16 h-72 w-72 rounded-full bg-violet/25 blur-[100px]" />
            <div className="relative">
              <span className="mb-5 inline-block h-1 w-16 rounded-full bg-[var(--aurora)]" />
              <h2 className="font-display text-3xl font-bold text-white sm:text-5xl">
                Your next match is <span className="gradient-text">waiting</span>
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-white/50">
                Create your free player profile and step into the arena today.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link to="/auth">
                  <Button size="lg">
                    Create free account
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/leaderboards">
                  <Button size="lg" variant="ghost">
                    View leaderboards
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </Reveal>
      </section>
    </PageTransition>
  )
}
