import { Link } from 'react-router-dom'
import { Swords, Users } from 'lucide-react'
import { gameById } from '@/data/fixtures/games'
import { gameIcons } from '@/lib/gameIcons'
import { formatNumber } from '@/lib/utils'
import { GameArtBackdrop } from '@/components/art/GameArt'
import { HoloCard } from '@/components/motion/Motion'
import type { Game } from '@/types'

export function GameCard({ game }: { game: Game }) {
  const Icon = gameIcons[game.icon] ?? Swords
  return (
    <HoloCard className="surface h-full overflow-hidden">
      <Link to={`/games/${game.id}`} className="block h-full p-5">
        <div className="relative mb-5 h-28 overflow-hidden rounded-md border border-line">
          <GameArtBackdrop gameId={game.id} className="absolute inset-0" />
          <span className="absolute left-3 top-3 grid h-8 w-8 place-items-center rounded border border-line bg-canvas/85 text-text">
            <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="absolute bottom-2 right-3 rounded bg-canvas/85 px-1.5 py-0.5 font-display text-[10px] font-semibold tabular-nums text-text">
            {game.shortName}
          </span>
        </div>
        <div className="min-w-0">
          <h3 className="line-clamp-2 font-display text-lg font-semibold leading-tight text-text">{game.name}</h3>
          <p className="mt-1 truncate text-xs text-muted">{game.genre}</p>
        </div>
        <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-muted">{game.tagline}</p>
        <div className="mt-5 flex items-center justify-between gap-2 border-t border-line pt-4">
          <span className="min-w-0 text-xs text-muted">
            <strong className="numeric tabular-nums text-text">{game.activeTournaments}</strong> live events
          </span>
          <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted">
            <Users className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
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
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      <span className="h-2 w-2 rounded-full" style={{ background: game.accent }} />
      {game.shortName}
    </span>
  )
}
