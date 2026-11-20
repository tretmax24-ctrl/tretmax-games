import { Link } from 'react-router-dom'
import { ArrowUpRight, Swords, Users } from 'lucide-react'
import { gameById } from '@/data/fixtures/games'
import { gameIcons } from '@/lib/gameIcons'
import { formatNumber } from '@/lib/utils'
import { HoloCard } from '@/components/motion/Motion'
import type { Game } from '@/types'

export function GameCard({ game }: { game: Game }) {
  const Icon = gameIcons[game.icon] ?? Swords
  return (
    <HoloCard className="glass-gradient gradient-border-soft interactive h-full overflow-hidden">
      <Link to={`/games/${game.id}`} className="group block h-full p-5">
        <div
          className="relative mb-5 grid h-24 place-items-center overflow-hidden rounded-2xl ring-1 ring-white/10"
          style={{ background: game.gradient }}
        >
          <span className="absolute inset-0 opacity-25 [background-image:repeating-linear-gradient(45deg,transparent,transparent_8px,rgba(255,255,255,0.35)_8px,rgba(255,255,255,0.35)_9px)]" />
          <span className="absolute -bottom-10 left-1/2 h-24 w-24 -translate-x-1/2 rounded-full bg-white/25 blur-2xl transition group-hover:bg-white/40" />
          <Icon className="relative h-10 w-10 text-white drop-shadow-lg transition duration-500 group-hover:scale-110" strokeWidth={1.8} />
          <span className="absolute bottom-2 right-3 rounded-md bg-black/25 px-1.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-widest text-white/80 backdrop-blur-sm">
            {game.shortName}
          </span>
        </div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold leading-tight text-white">{game.name}</h3>
            <p className="mt-1 text-xs text-white/45">{game.genre}</p>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-white/30 transition group-hover:text-volt" />
        </div>
        <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-white/50">{game.tagline}</p>
        <div className="mt-5 flex items-center justify-between border-t border-white/[0.08] pt-4">
          <span className="text-xs text-white/50">
            <strong className="font-display text-white">{game.activeTournaments}</strong> live events
          </span>
          <span className="flex items-center gap-1 text-xs text-white/40">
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
