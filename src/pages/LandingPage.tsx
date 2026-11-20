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
import { mockRepository } from '@/data/mockRepository'
import { queryKeys } from '@/lib/query'
import { GameCard } from '@/components/cards/GameCard'
import { TournamentCard } from '@/components/cards/TournamentCard'
import { Badge, Button, CardSkeleton, SectionHeading, StatTile } from '@/components/ui/primitives'
import { CountUp, LivePulse, PageTransition, Reveal, Stagger, StaggerItem, Ticker } from '@/components/motion/Motion'
import { LottieAsset } from '@/components/motion/LottieAsset'

export function LandingPage() {
  const { data: games, isLoading: gamesLoading } = useQuery({ queryKey: queryKeys.games, queryFn: mockRepository.getGames })
  const { data: tournaments, isLoading: tournamentsLoading } = useQuery({
    queryKey: queryKeys.tournaments({ featured: true }),
    queryFn: () => mockRepository.getTournaments(),
  })

  const featured = tournaments?.filter((item) => item.featured || item.status === 'live').slice(0, 3) ?? []
  const live = tournaments?.filter((item) => item.status === 'live') ?? []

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
              <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-4">
                {[
                  { value: 7, suffix: ' games', label: 'supported' },
                  { value: 52, suffix: 'K+', label: 'registered players' },
                  { value: 27, suffix: '', label: 'active tournaments' },
                ].map((stat) => (
                  <div key={stat.label}>
                    <div className="font-display text-2xl font-bold text-white">
                      <CountUp value={stat.value} suffix={stat.suffix} />
                    </div>
                    <div className="text-xs text-white/40">{stat.label}</div>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>

          {/* Hero visual — layered "arena" card */}
          <Reveal delay={0.2} className="relative">
            <div className="relative mx-auto aspect-square w-full max-w-lg">
              <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_180deg,rgba(198,255,74,0.35),rgba(53,224,255,0.2),rgba(139,92,246,0.35),transparent_70%)] blur-2xl" />
              <div className="absolute inset-6 rounded-full border border-white/10" />
              <div className="absolute inset-16 rounded-full border border-dashed border-volt/20 animate-spin-slow" />
              <div className="absolute inset-24 rounded-full border border-aqua/20" />

              <div className="absolute left-1/2 top-1/2 w-[78%] -translate-x-1/2 -translate-y-1/2 rotate-[-4deg]">
                <div className="glass-gradient scanlines clip-angle relative overflow-hidden p-6">
                  <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[var(--aurora)] opacity-20 blur-3xl" />
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--ember-grad)]">
                        <Trophy className="h-4 w-4 text-white" />
                      </span>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-white/40">Live now</p>
                        <p className="font-display text-sm font-bold text-white">Dust Storm Invitational</p>
                      </div>
                    </div>
                    <Badge tone="ember" dot>
                      Live
                    </Badge>
                  </div>
                  <div className="mt-6 space-y-2.5">
                    {[
                      { rank: '01', name: 'Phantom Squad', points: '98', color: 'linear-gradient(135deg,#C6FF4A,#35E0FF)', bar: 100 },
                      { rank: '02', name: 'Royal Renegades', points: '87', color: 'linear-gradient(135deg,#F5B942,#FF3D3D)', bar: 88 },
                      { rank: '03', name: 'Vortex Gaming', points: '76', color: 'linear-gradient(135deg,#FF5E3A,#FF2E7E)', bar: 77 },
                    ].map((row) => (
                      <div key={row.rank} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] p-3">
                        <span className="font-display text-xs font-bold text-white/35">{row.rank}</span>
                        <span className="h-7 w-7 rounded-lg" style={{ background: row.color }} />
                        <span className="flex-1 text-xs font-medium text-white/85">{row.name}</span>
                        <span className="font-display text-sm font-bold text-white">{row.points}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-5 h-1 w-full rounded-full bg-[var(--aurora)] opacity-70" />
                </div>
              </div>

              <div className="absolute bottom-8 right-0 rotate-[6deg]">
                <div className="glass flex items-center gap-3 px-4 py-3 shadow-glow-violet">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-violet/20 text-violet">
                    <Crown className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-white/40">Your rank</p>
                    <p className="font-display text-sm font-bold text-white">Master · 3,120 RP</p>
                  </div>
                </div>
              </div>
              <div className="absolute left-0 top-10 -rotate-[6deg]">
                <div className="glass flex items-center gap-2 px-3.5 py-2.5">
                  <LivePulse />
                  <span className="text-[11px] font-medium text-white/70">12 matches live</span>
                </div>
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
