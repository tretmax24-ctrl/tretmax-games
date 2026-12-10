import { Link } from 'react-router-dom'
import { Activity, Users } from 'lucide-react'
import { gameById } from '@/data/fixtures/games'
import { gameIcons } from '@/lib/gameIcons'
import { formatNumber } from '@/lib/utils'
import { GameArtBackdrop } from '@/components/art/GameArt'
import { StatusChip } from '@/components/ui/primitives'
import { HoloCard } from '@/components/motion/Motion'
import type { Game } from '@/types'

export function GameCard({
  game,
  liveEvents = 0,
  participants = 0,
}: {
  game: Game
  liveEvents?: number
  participants?: number
}) {
  const Icon = gameIcons[game.icon] ?? Activity

  return (
    <HoloCard className="panel h-full overflow-hidden rounded-r5 border-line bg-panel shadow-panel">
      <Link
        to={`/games/${game.id}`}
        className="flex h-full flex-col rounded-r5 p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
      >
        <div className="relative mb-5 h-28 overflow-hidden rounded-r4 border border-line">
          <GameArtBackdrop gameId={game.id} className="absolute inset-0" />
          <span className="absolute left-3 top-3 grid h-8 w-8 place-items-center rounded-r4 border border-line bg-surface text-text">
            <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="absolute bottom-2 right-3 rounded-r4 border border-line bg-surface px-1.5 py-0.5 font-display text-[10px] font-semibold tabular-nums text-text">
            {game.shortName}
          </span>
        </div>

        <div className="min-w-0">
          <h3 className="line-clamp-2 font-display text-lg font-semibold leading-tight text-text">{game.name}</h3>
          <p className="mt-1 truncate text-xs text-muted">{game.genre}</p>
        </div>
        <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-muted">{game.tagline}</p>

        <div className="mt-4 flex flex-wrap gap-2">
          <StatusChip>
            {game.scope === 'both' ? 'Solo and team' : `${game.scope} only`}
          </StatusChip>
          <StatusChip>{game.platforms.join(' / ')}</StatusChip>
        </div>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4">
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
            <Activity className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="truncate">
              <strong className="numeric tabular-nums text-text">
                {`${liveEvents} ${liveEvents === 1 ? 'live event' : 'live events'}`}
              </strong>
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted">
            <Users className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            {formatNumber(participants)}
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
      <span className="h-2 w-2 rounded-full bg-muted" />
      {game.shortName}
    </span>
  )
}
