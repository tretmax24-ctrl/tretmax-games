import { Link } from 'react-router-dom'
import { ArrowUpRight, Swords, Users } from 'lucide-react'
import { gameById } from '@/data/fixtures/games'
import { gameIcons } from '@/lib/gameIcons'
import { formatNumber } from '@/lib/utils'
import { GameArtBackdrop } from '@/components/art/GameArt'
import { HoloCard } from '@/components/motion/Motion'
import type { Game } from '@/types'

export function GameCard({ game }: { game: Game }) {
  const Icon = gameIcons[game.icon] ?? Swords
  return (
    <HoloCard className="glass-gradient gradient-border-soft interactive h-full overflow-hidden">
      <Link to={`/games/${game.id}`} className="group block h-full p-5">
        <div className="relative mb-5 h-28 overflow-hidden rounded-2xl ring-1 ring-white/10">
          <GameArtBackdrop gameId={game.id} className="absolute inset-0" />
          <span className="absolute left-3 top-3 grid h-8 w-8 place-items-center rounded-lg border border-white/20 bg-ink-950/45 backdrop-blur-sm">
            <Icon className="h-4 w-4 text-white/85 transition-transform duration-500 group-hover:scale-110" strokeWidth={1.8} />
          </span>
          <span className="absolute bottom-2 right-3 rounded-md bg-black/40 px-1.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-widest text-white/85 backdrop-blur-sm">
            {game.shortName}
          </span>
        </div>
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="line-clamp-2 font-display text-lg font-bold leading-tight text-white">{game.name}</h3>
            <p className="mt-1 truncate text-xs text-white/45">{game.genre}</p>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-white/30 transition group-hover:text-volt" />
        </div>
        <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-white/50">{game.tagline}</p>
        <div className="mt-5 flex items-center justify-between gap-2 border-t border-white/[0.08] pt-4">
          <span className="min-w-0 text-xs text-white/50">
            <strong className="font-display tabular-nums text-white">{game.activeTournaments}</strong> live events
          </span>
          <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-white/40">
            <Users className="h-3.5 w-3.5" />
            {formatNumber(game.totalPlayers)}
          </span>
        </div>
      </Link>
    </HoloCard>
  )
}

export function GamePill({ gameId }: { gameId: string }) {
  const game = gameById[gameId]
  if (!game) return null
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-white/50">
      <span className="h-2 w-2 rounded-full" style={{ background: game.accent }} />
      {game.shortName}
    </span>
  )
}
