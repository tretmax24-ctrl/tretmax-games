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
 * Decorative official artwork layer with a gradient fallback and a dark glass
 * scrim. Position it inside a relatively positioned parent; the artwork itself
 * is never announced to assistive technology.
 */
export function GameArtBackdrop({ gameId, className, eager }: GameArtBackdropProps) {
  const art = getGameArt(gameId)
  const gradient = gameById[gameId]?.gradient ?? fallbackArt

  return (
    <div
      data-game-art={gameId}
      aria-hidden="true"
      className={cn('pointer-events-none relative overflow-hidden', className)}
    >
      <div
        data-art-fallback=""
        aria-hidden="true"
        className="absolute inset-0"
        style={{ background: gradient }}
      />
      {art && (
        <img
          src={art.src}
          alt=""
          aria-hidden="true"
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/40 to-ink-950/10"
      />
      <div aria-hidden="true" className="scanlines absolute inset-0 opacity-30" />
    </div>
  )
}

export function GameArtStrip({ className }: { className?: string }) {
  return (
    <div className={cn('grid grid-cols-4 gap-2 sm:grid-cols-7', className)}>
      {games.map((game) => (
        <div
          key={game.id}
          className="relative overflow-hidden rounded-xl border border-white/10"
        >
          <GameArtBackdrop gameId={game.id} className="absolute inset-0" />
          <div className="relative flex h-20 flex-col justify-end p-2.5">
            <span className="truncate font-display text-[10px] font-bold uppercase tracking-widest text-white/85">
              {game.shortName}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}
