import type { ReactNode } from 'react'
import type { BracketMatch, Match, MatchStatus } from '@/types'
import { cn, formatDateTime } from '@/lib/utils'
import { Badge } from '@/components/ui/primitives'

type Tone = 'volt' | 'aqua' | 'violet' | 'ember' | 'neutral'

const statusTone: Record<MatchStatus | BracketMatch['status'], Tone> = {
  scheduled: 'neutral',
  'check-in': 'aqua',
  'in-progress': 'volt',
  live: 'volt',
  'result-submitted': 'violet',
  'under-review': 'violet',
  completed: 'volt',
  cancelled: 'neutral',
  disputed: 'ember',
  forfeited: 'ember',
}

const statusLabel = (status: MatchStatus | BracketMatch['status']) =>
  status === 'in-progress' ? 'In progress' : status.replace(/-/g, ' ')

/** One scoreboard language for the admin console and the public bracket. */
export function MatchCard({
  match,
  children,
  compact = false,
  publicView = false,
}: {
  match: Match | BracketMatch
  children?: ReactNode
  compact?: boolean
  publicView?: boolean
}) {
  const full = 'tournamentId' in match
  const verified = match.status === 'completed'
  const aLabel = match.a?.label ?? 'TBD'
  const bLabel = match.b?.label ?? 'TBD'
  const scoreA = full ? (publicView && !verified ? undefined : match.scoreA) : match.a.score
  const scoreB = full ? (publicView && !verified ? undefined : match.scoreB) : match.b.score
  const winnerId = full ? match.winnerId : undefined
  const scheduledAt = match.scheduledAt
  const evidence = full && !publicView ? match.resultEvidence : undefined
  const note = full && !publicView ? match.resultNote : undefined
  const refereeId = full && !publicView ? match.refereeId : undefined

  return (
    <article
      data-match-id={match.id}
      className={cn(compact ? 'rounded-xl border border-white/[0.08] bg-white/[0.03] p-3' : 'glass p-5')}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-white/35">
              Round {match.round} · Match {match.position + 1}
            </span>
            <Badge tone={statusTone[match.status]} dot>{statusLabel(match.status)}</Badge>
            {full && match.matchType === 'team' && <Badge tone="violet">Team</Badge>}
          </div>
          <h3 className={cn('font-display font-semibold text-white', compact ? 'mt-1.5 text-sm' : 'mt-2 text-base')}>
            {aLabel} <span className="text-white/30">vs</span> {bLabel}
          </h3>
          {!compact && scheduledAt && (
            <p className="mt-1 text-[10px] text-white/35">
              {formatDateTime(scheduledAt)}
              {refereeId ? ` · Referee ${refereeId}` : ' · No referee assigned'}
            </p>
          )}
        </div>
        {(scoreA !== undefined || scoreB !== undefined) && (
          <p className={cn(
            'numeric rounded-lg border border-white/10 font-semibold text-white',
            compact ? 'px-2 py-1 text-xs' : 'px-3 py-1.5 text-sm',
          )}
          >
            {scoreA ?? '—'} : {scoreB ?? '—'}
          </p>
        )}
      </div>

      {!compact && winnerId && (
        <p className="mt-3 text-xs text-volt">
          Winner: {[match.a, match.b].find((side) => side?.id === winnerId)?.label ?? winnerId}
        </p>
      )}
      {evidence && <p className={cn('text-white/45', compact ? 'mt-1 text-[10px]' : 'mt-2 text-[11px]')}>Evidence: {evidence}</p>}
      {note && <p className="mt-1 text-[11px] text-white/45">Review note: {note}</p>}
      {compact && statusLabel(match.status) === 'in progress' && (
        <p className="mt-1.5 flex items-center gap-1.5 text-[10px] font-semibold text-ember">Live match</p>
      )}

      {children && <div className={cn(compact ? 'mt-3' : 'mt-4')}>{children}</div>}
    </article>
  )
}
