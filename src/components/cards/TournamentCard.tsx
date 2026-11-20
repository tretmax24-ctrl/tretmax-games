import { Link } from 'react-router-dom'
import { CalendarDays, MapPin, Users } from 'lucide-react'
import { gameById, formatLabels } from '@/data/fixtures/games'
import { formatCurrency, formatDate, timeUntil } from '@/lib/utils'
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
        <div className="relative h-36 overflow-hidden" style={{ background: tournament.gradient }}>
          <div
            className="absolute inset-0 opacity-30"
            style={
              tournament.coverPattern === 'grid'
                ? { backgroundImage: 'linear-gradient(rgba(255,255,255,.2) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.2) 1px, transparent 1px)', backgroundSize: '22px 22px' }
                : { backgroundImage: 'radial-gradient(circle at 30% 30%, rgba(255,255,255,.35), transparent 55%)' }
            }
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/20 to-transparent" />
          <div className="absolute left-4 top-4 flex items-center gap-2">
            <Badge tone={statusTone[tournament.status]} dot={tournament.status === 'live'}>
              {tournament.status === 'live' && <LivePulse className="mr-0.5" />}
              {tournament.status === 'check-in' ? 'Check-in' : tournament.status}
            </Badge>
            {tournament.featured && <Badge tone="magenta">Featured</Badge>}
          </div>
          <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-2">
            <span className="font-display text-xs font-bold uppercase tracking-widest text-white/75">{game?.shortName}</span>
            <span className="text-right font-display text-lg font-bold text-white drop-shadow">
              {formatCurrency(tournament.prizePool, tournament.currency)}
            </span>
          </div>
        </div>

        <div className="p-5">
          <h3 className="font-display text-lg font-bold leading-tight text-white transition group-hover:text-volt">
            {tournament.title}
          </h3>
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-white/50">{tournament.description}</p>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-white/45">
            <span className="flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 text-white/30" />
              {formatDate(tournament.startDate)}
            </span>
            <span className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-white/30" />
              {tournament.region}
            </span>
            <span className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-white/30" />
              {formatLabels[tournament.format] ?? tournament.format}
            </span>
          </div>

          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between text-[11px]">
              <span className={full ? 'text-ember' : 'text-white/45'}>
                {full ? 'Bracket full' : `${tournament.maxParticipants - tournament.currentParticipants} slots left`}
              </span>
              <span className="text-white/60">
                {tournament.currentParticipants}/{tournament.maxParticipants}
              </span>
            </div>
            <Progress value={fill} gradient={tournament.gradient} />
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-white/[0.08] pt-4">
            <span className="text-xs text-white/45">
              {tournament.entryType === 'free' ? (
                <span className="font-semibold text-volt">Free entry</span>
              ) : (
                <>Entry {formatCurrency(tournament.entryFee, tournament.currency)}</>
              )}
            </span>
            <span className="text-xs font-semibold text-white/70 transition group-hover:text-volt">
              {tournament.status === 'registering' ? timeUntil(tournament.registrationDeadline) + ' left' : 'View event →'}
            </span>
          </div>
        </div>
      </Link>
    </HoloCard>
  )
}
