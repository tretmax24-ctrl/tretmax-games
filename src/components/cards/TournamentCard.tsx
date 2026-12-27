import { Link } from 'react-router-dom'
import { CalendarDays, MapPin, Swords, Users } from 'lucide-react'
import { gameById, formatLabels } from '@/data/fixtures/games'
import { formatCurrency, formatDate, timeUntil } from '@/lib/utils'
import { tournamentStatusCopy, tournamentStatusTone } from '@/lib/statusCopy'
import { GameArtBackdrop } from '@/components/art/GameArt'
import { StatusChip } from '@/components/ui/primitives'
import { HoloCard, ProgressTrack } from '@/components/motion/Motion'
import type { Tournament } from '@/types'

export function TournamentCard({ tournament }: { tournament: Tournament }) {
  const game = gameById[tournament.gameId]
  const full = tournament.currentParticipants >= tournament.maxParticipants
  const status = tournamentStatusCopy[tournament.status]
  const registrationCountdown = timeUntil(tournament.registrationDeadline)

  return (
    <HoloCard className="panel h-full overflow-hidden rounded-r5 border-line bg-panel shadow-panel">
      <Link
        to={`/tournaments/${tournament.id}`}
        className="flex h-full flex-col rounded-r5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
      >
        <div className="relative h-36 overflow-hidden rounded-t-r5 border-b border-line">
          <GameArtBackdrop gameId={tournament.gameId} className="absolute inset-0" />
          <div className="absolute left-4 top-4 flex flex-wrap gap-2">
            <StatusChip tone={tournamentStatusTone[tournament.status]} dot={tournament.status === 'live'}>
              {status}
            </StatusChip>
            {tournament.featured && <StatusChip>Featured</StatusChip>}
          </div>
          <div className="absolute bottom-4 left-4 right-4 flex min-w-0 items-end justify-between gap-2">
            <span className="min-w-0 truncate font-display text-xs font-semibold text-text">{game?.shortName}</span>
            <span className="numeric shrink-0 text-right font-display text-lg font-semibold tabular-nums text-text">
              {formatCurrency(tournament.prizePool, tournament.currency)}
            </span>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col p-5">
          <h3 className="line-clamp-2 min-w-0 font-display text-lg font-semibold leading-tight text-text">
            {tournament.title}
          </h3>
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted">{tournament.description}</p>

          <div className="mt-4 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
            <span className="flex min-w-0 items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="numeric tabular-nums">{formatDate(tournament.startDate)}</span>
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="min-w-0 truncate">{tournament.region}</span>
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              <Swords className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate">{formatLabels[tournament.format] ?? tournament.format}</span>
            </span>
          </div>

          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between gap-2 text-xs">
              <span className={full ? 'text-danger' : 'text-muted'}>
                {full ? 'Bracket full' : `${tournament.maxParticipants - tournament.currentParticipants} slots left`}
              </span>
              <span className="numeric shrink-0 tabular-nums text-text">
                {tournament.currentParticipants}/{tournament.maxParticipants} participants
              </span>
            </div>
            <ProgressTrack
              value={tournament.currentParticipants}
              max={tournament.maxParticipants}
              label={`${tournament.title} registration`}
              tone={full ? 'warning' : tournament.status === 'live' ? 'danger' : 'info'}
            />
          </div>

          <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-4">
            <span className="min-w-0 truncate text-xs tabular-nums text-muted">
              {tournament.entryType === 'free' ? (
                <span className="font-semibold text-success">Free entry</span>
              ) : (
                <>Entry {formatCurrency(tournament.entryFee, tournament.currency)}</>
              )}
            </span>
            <span className="flex shrink-0 items-center gap-1 text-xs font-semibold tabular-nums text-text">
              <Users className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              {tournament.status === 'registering'
                ? registrationCountdown === 'Started' ? 'Check event status' : `${registrationCountdown} left`
                : 'View event'}
            </span>
          </div>
        </div>
      </Link>
    </HoloCard>
  )
}
