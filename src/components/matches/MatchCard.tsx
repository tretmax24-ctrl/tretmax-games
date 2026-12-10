import type { ReactNode } from 'react'
import type { BracketMatch, Match } from '@/types'
import { cn, formatDateTime } from '@/lib/utils'
import { isPublicResultPending, matchStatusCopy, matchStatusTone } from '@/lib/statusCopy'
import { StatusChip } from '@/components/ui/primitives'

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
  const pending = isPublicResultPending(match, publicView)

  return (
    <article
      data-match-id={match.id}
      className={cn(
        'min-w-0',
        compact ? 'border border-line bg-canvas p-3' : 'panel p-5',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="numeric text-xs text-muted">
              Round {match.round} · Match {match.position + 1}
            </span>
            <StatusChip
              tone={matchStatusTone[match.status]}
              dot={match.status === 'live' || match.status === 'in-progress'}
            >
              {matchStatusCopy[match.status]}
            </StatusChip>
            {full && match.matchType === 'team' && <StatusChip>Team</StatusChip>}
          </div>
          <h3 className={cn('font-display font-semibold text-text', compact ? 'mt-1.5 text-sm' : 'mt-2 text-lg')}>
            {aLabel} <span className="text-muted">vs</span> {bLabel}
          </h3>
          {!compact && scheduledAt && (
            <p className="numeric mt-1 text-xs text-muted">
              {formatDateTime(scheduledAt)}
              {refereeId ? ` · Referee ${refereeId}` : ' · No referee assigned'}
            </p>
          )}
        </div>
        {(scoreA !== undefined || scoreB !== undefined) && (
          <p className={cn(
            'numeric border border-line font-semibold tabular-nums text-text',
            compact ? 'px-2 py-1 text-xs' : 'px-3 py-1.5 text-sm',
          )}
          >
            {scoreA ?? '—'} : {scoreB ?? '—'}
          </p>
        )}
      </div>

      {pending && <p className="mt-1.5 text-xs font-medium text-warning">Result pending</p>}
      {!compact && winnerId && (
        <p className="mt-3 text-xs text-success">
          Winner: {[match.a, match.b].find((side) => side?.id === winnerId)?.label ?? winnerId}
        </p>
      )}
      {evidence && <p className="text-muted">Evidence: {evidence}</p>}
      {note && <p className="mt-1 text-xs text-muted">Review note: {note}</p>}
      {compact && (match.status === 'live' || match.status === 'in-progress') && (
        <p className="mt-1.5 text-xs font-semibold text-danger">Live match</p>
      )}

      {children && <div className={cn(compact ? 'mt-3' : 'mt-4')}>{children}</div>}
    </article>
  )
}
