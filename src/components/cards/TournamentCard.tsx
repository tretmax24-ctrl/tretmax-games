import { Link } from 'react-router-dom'
import { CalendarDays, MapPin, Users } from 'lucide-react'
import { gameById, formatLabels } from '@/data/fixtures/games'
import { formatCurrency, formatDate, timeUntil } from '@/lib/utils'
import { GameArtBackdrop } from '@/components/art/GameArt'
import { Badge, Progress } from '@/components/ui/primitives'
import { HoloCard } from '@/components/motion/Motion'
import type { Tournament } from '@/types'

const statusTone = {
  registering: 'success',
  'check-in': 'info',
  upcoming: 'neutral',
  live: 'danger',
  completed: 'neutral',
} as const

export function TournamentCard({ tournament }: { tournament: Tournament }) {
  const game = gameById[tournament.gameId]
  const fill = (tournament.currentParticipants / tournament.maxParticipants) * 100
  const full = tournament.currentParticipants >= tournament.maxParticipants

  return (
    <HoloCard className="surface h-full overflow-hidden">
      <Link to={`/tournaments/${tournament.id}`} className="block h-full">
        <div className="relative h-36 overflow-hidden border-b border-line">
          <GameArtBackdrop gameId={tournament.gameId} className="absolute inset-0" />
          <div className="absolute left-4 top-4 flex items-center gap-2">
            <Badge tone={statusTone[tournament.status]} dot={tournament.status === 'live'}>
              {tournament.status === 'check-in' ? 'Check-in' : tournament.status}
            </Badge>
            {tournament.featured && <Badge tone="accent">Featured</Badge>}
          </div>
          <div className="absolute bottom-4 left-4 right-4 flex min-w-0 items-end justify-between gap-2">
            <span className="min-w-0 truncate font-display text-xs font-semibold text-text">{game?.shortName}</span>
            <span className="numeric shrink-0 text-right font-display text-lg font-semibold tabular-nums text-text">
              {formatCurrency(tournament.prizePool, tournament.currency)}
            </span>
          </div>
        </div>

        <div className="min-w-0 p-5">
          <h3 className="line-clamp-2 min-w-0 font-display text-lg font-semibold leading-tight text-text">
            {tournament.title}
          </h3>
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted">{tournament.description}</p>

          <div className="mt-4 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
            <span className="flex min-w-0 items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
              <span className="numeric tabular-nums">{formatDate(tournament.startDate)}</span>
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate">{tournament.region}</span>
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              <Users className="h-3.5 w-3.5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate">{formatLabels[tournament.format] ?? tournament.format}</span>
            </span>
          </div>

          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between gap-2 text-xs">
              <span className={full ? 'text-danger' : 'text-muted'}>
                {full ? 'Bracket full' : `${tournament.maxParticipants - tournament.currentParticipants} slots left`}
              </span>
              <span className="numeric shrink-0 tabular-nums text-text">
                {tournament.currentParticipants}/{tournament.maxParticipants}
              </span>
            </div>
            <Progress value={fill} />
          </div>

          <div className="mt-5 flex items-center justify-between gap-2 border-t border-line pt-4">
            <span className="min-w-0 truncate text-xs tabular-nums text-muted">
              {tournament.entryType === 'free' ? (
                <span className="font-semibold text-success">Free entry</span>
              ) : (
                <>Entry {formatCurrency(tournament.entryFee, tournament.currency)}</>
              )}
            </span>
            <span className="shrink-0 text-xs font-semibold tabular-nums text-accent">
              {tournament.status === 'registering' ? timeUntil(tournament.registrationDeadline) + ' left' : 'View event'}
            </span>
          </div>
        </div>
      </Link>
    </HoloCard>
  )
}
