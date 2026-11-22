import type { ReactNode } from 'react'
import type { BracketMatch, Match, MatchStatus } from '@/types'
import { cn, formatDateTime } from '@/lib/utils'
import { Badge } from '@/components/ui/primitives'

type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info'

const statusTone: Record<MatchStatus | BracketMatch['status'], Tone> = {
  scheduled: 'neutral',
  'check-in': 'warning',
  'in-progress': 'success',
  live: 'danger',
  'result-submitted': 'info',
  'under-review': 'warning',
  completed: 'success',
  cancelled: 'neutral',
  disputed: 'danger',
  forfeited: 'danger',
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
      className={cn(compact ? 'rounded-md border border-line bg-surface p-3' : 'surface p-5')}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted">
              Round {match.round} · Match {match.position + 1}
            </span>
            <Badge tone={statusTone[match.status]} dot={match.status === 'live' || match.status === 'in-progress'}>
              {statusLabel(match.status)}
            </Badge>
            {full && match.matchType === 'team' && <Badge tone="neutral">Team</Badge>}
          </div>
          <h3 className={cn('font-display font-semibold text-text', compact ? 'mt-1.5 text-sm' : 'mt-2 text-lg')}>
            {aLabel} <span className="text-muted">vs</span> {bLabel}
          </h3>
          {!compact && scheduledAt && (
            <p className="mt-1 text-xs text-muted">
              {formatDateTime(scheduledAt)}
              {refereeId ? ` · Referee ${refereeId}` : ' · No referee assigned'}
            </p>
          )}
        </div>
        {(scoreA !== undefined || scoreB !== undefined) && (
          <p className={cn(
            'numeric rounded-md border border-line font-semibold text-text',
            compact ? 'px-2 py-1 text-xs' : 'px-3 py-1.5 text-sm',
          )}
          >
            {scoreA ?? '—'} : {scoreB ?? '—'}
          </p>
        )}
      </div>

      {!compact && winnerId && (
        <p className="mt-3 text-xs text-success">
          Winner: {[match.a, match.b].find((side) => side?.id === winnerId)?.label ?? winnerId}
        </p>
      )}
      {evidence && <p className={cn('text-muted', compact ? 'mt-1 text-xs' : 'mt-2 text-xs')}>Evidence: {evidence}</p>}
      {note && <p className="mt-1 text-xs text-muted">Review note: {note}</p>}
      {compact && statusLabel(match.status) === 'in progress' && (
        <p className="mt-1.5 text-xs font-semibold text-danger">Live match</p>
      )}

      {children && <div className={cn(compact ? 'mt-3' : 'mt-4')}>{children}</div>}
    </article>
  )
}
