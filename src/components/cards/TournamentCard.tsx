import { Link } from 'react-router-dom'
import { CalendarDays, MapPin, Users } from 'lucide-react'
import { gameById, formatLabels } from '@/data/fixtures/games'
import { formatCurrency, formatDate, timeUntil } from '@/lib/utils'
import { GameArtBackdrop } from '@/components/art/GameArt'
import { Badge, Progress } from '@/components/ui/primitives'
import { HoloCard, LivePulse } from '@/components/motion/Motion'
import type { Tournament } from '@/types'

const statusTone = {
  registering: 'volt',
  'check-in': 'aqua',
  upcoming: 'violet',
  live: 'ember',
  completed: 'neutral',
} as const

export function TournamentCard({ tournament }: { tournament: Tournament }) {
  const game = gameById[tournament.gameId]
  const fill = (tournament.currentParticipants / tournament.maxParticipants) * 100
  const full = tournament.currentParticipants >= tournament.maxParticipants

  return (
    <HoloCard className="glass-gradient gradient-border-soft interactive h-full overflow-hidden">
      <Link to={`/tournaments/${tournament.id}`} className="group block h-full">
        <div className="relative h-36 overflow-hidden">
          <GameArtBackdrop gameId={tournament.gameId} className="absolute inset-0" />
          <div className="absolute left-4 top-4 flex items-center gap-2">
            <Badge tone={statusTone[tournament.status]} dot={tournament.status === 'live'}>
              {tournament.status === 'live' && <LivePulse className="mr-0.5" />}
              {tournament.status === 'check-in' ? 'Check-in' : tournament.status}
            </Badge>
            {tournament.featured && <Badge tone="magenta">Featured</Badge>}
          </div>
          <div className="absolute bottom-4 left-4 right-4 flex min-w-0 items-end justify-between gap-2">
            <span className="min-w-0 truncate font-display text-xs font-bold uppercase tracking-widest text-white/75">{game?.shortName}</span>
            <span className="shrink-0 text-right font-display text-lg font-bold tabular-nums text-white drop-shadow">
              {formatCurrency(tournament.prizePool, tournament.currency)}
            </span>
          </div>
        </div>

        <div className="min-w-0 p-5">
          <h3 className="line-clamp-2 min-w-0 font-display text-lg font-bold leading-tight text-white transition group-hover:text-volt">
            {tournament.title}
          </h3>
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-white/50">{tournament.description}</p>

          <div className="mt-4 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-white/45">
            <span className="flex min-w-0 items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-white/30" />
              <span className="tabular-nums">{formatDate(tournament.startDate)}</span>
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-white/30" />
              <span className="truncate">{tournament.region}</span>
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              <Users className="h-3.5 w-3.5 shrink-0 text-white/30" />
              <span className="truncate">{formatLabels[tournament.format] ?? tournament.format}</span>
            </span>
          </div>

          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
              <span className={full ? 'text-ember' : 'text-white/45'}>
                {full ? 'Bracket full' : `${tournament.maxParticipants - tournament.currentParticipants} slots left`}
              </span>
              <span className="shrink-0 tabular-nums text-white/60">
                {tournament.currentParticipants}/{tournament.maxParticipants}
              </span>
            </div>
            <Progress value={fill} gradient={tournament.gradient} />
          </div>

          <div className="mt-5 flex items-center justify-between gap-2 border-t border-white/[0.08] pt-4">
            <span className="min-w-0 truncate text-xs tabular-nums text-white/45">
              {tournament.entryType === 'free' ? (
                <span className="font-semibold text-volt">Free entry</span>
              ) : (
                <>Entry {formatCurrency(tournament.entryFee, tournament.currency)}</>
              )}
            </span>
            <span className="shrink-0 text-xs font-semibold tabular-nums text-white/70 transition group-hover:text-volt">
              {tournament.status === 'registering' ? timeUntil(tournament.registrationDeadline) + ' left' : 'View event →'}
            </span>
          </div>
        </div>
      </Link>
    </HoloCard>
  )
}
