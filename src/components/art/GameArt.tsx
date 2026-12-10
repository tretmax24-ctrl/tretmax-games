import { getGameArt } from '@/data/gameArt'
import { gameById, games } from '@/data/fixtures/games'
import { cn } from '@/lib/utils'

const fallbackArt = 'linear-gradient(135deg, #0a1018 0%, #121a27 48%, #25314a 100%)'

export interface GameArtBackdropProps {
  gameId: string
  className?: string
  eager?: boolean
}

/**
 * Decorative official artwork layer with its data-provided fallback colour.
 * Position it inside a relatively positioned parent; the artwork itself is
 * never announced to assistive technology.
 */
export function GameArtBackdrop({ gameId, className, eager }: GameArtBackdropProps) {
  const art = getGameArt(gameId)
  const gradient = gameById[gameId]?.gradient ?? fallbackArt

  return (
    <div
      data-game-art={gameId}
      aria-hidden="true"
      className={cn('pointer-events-none relative overflow-hidden rounded-r4', className)}
    >
      <div
        data-art-fallback=""
        aria-hidden="true"
        className="absolute inset-0 rounded-r4"
        style={{ background: gradient }}
      />
      {art && (
        <img
          src={art.src}
          alt=""
          aria-hidden="true"
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          className="absolute inset-0 h-full w-full rounded-r4 object-cover"
        />
      )}
    </div>
  )
}

export function GameArtStrip({ className }: { className?: string }) {
  return (
    <div className={cn('grid grid-cols-4 gap-2 sm:grid-cols-7', className)}>
      {games.map((game) => (
        <div
          key={game.id}
          className="overflow-hidden rounded-r4 border border-line bg-surface"
        >
          <div className="relative h-20">
            <GameArtBackdrop gameId={game.id} className="absolute inset-0" />
          </div>
          <div className="px-2.5 py-1.5">
            <span className="block truncate text-xs font-semibold text-muted">
              {game.shortName}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}
