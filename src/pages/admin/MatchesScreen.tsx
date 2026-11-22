import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { CalendarClock, Swords } from 'lucide-react'
import { repository } from '@/data'
import { useAccess } from '@/lib/access'
import { canTransition } from '@/lib/matchup'
import { modeNote } from '@/lib/modeCopy'
import { queryKeys } from '@/lib/query'
import { hasPermission, primaryRole } from '@/lib/rbac'
import type { Match, MatchStatus } from '@/types'
import { formatDateTime } from '@/lib/utils'
import { ActionMessage, AdminPanel, DemoNote } from '@/components/admin/AdminPrimitives'
import { Badge, Button, EmptyState } from '@/components/ui/primitives'
import { useAdminInvalidate } from './useAdminInvalidate'

const statusFilters: Array<{ value: 'all' | MatchStatus; label: string }> = [
  { value: 'all', label: 'All statuses' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'check-in', label: 'Check-in' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'result-submitted', label: 'Result submitted' },
  { value: 'under-review', label: 'Under review' },
  { value: 'completed', label: 'Completed' },
  { value: 'disputed', label: 'Disputed' },
]

const statusTone: Record<MatchStatus, 'volt' | 'aqua' | 'violet' | 'ember' | 'neutral'> = {
  scheduled: 'neutral',
  'check-in': 'aqua',
  'in-progress': 'volt',
  'result-submitted': 'violet',
  'under-review': 'violet',
  completed: 'volt',
  cancelled: 'neutral',
  disputed: 'ember',
  forfeited: 'ember',
}

const demoReferee = 'p_referee'

/** Referee-controlled result verification for single-elimination matchups. */
export function MatchesScreen() {
  const invalidate = useAdminInvalidate()
  const access = useAccess()
  const canManage = hasPermission(access, 'admin.matches.manage')
  const canReferee = hasPermission(access, 'admin.matches.referee')
  const role = primaryRole(access)

  const { data: tournaments } = useQuery({
    queryKey: queryKeys.tournaments({}),
    queryFn: () => repository.getTournaments(),
  })
  const [selectedId, setSelectedId] = useState('')
  const selected = tournaments?.find((item) => item.id === selectedId) ?? tournaments?.[0]
  const { data: matches } = useQuery({
    queryKey: queryKeys.matches(selected?.id),
    queryFn: () => repository.getMatches(selected!.id),
    enabled: Boolean(selected),
  })
  const { data: players } = useQuery({ queryKey: queryKeys.players, queryFn: repository.getPlayers })
  const [filter, setFilter] = useState<'all' | MatchStatus>('all')
  const [scoreA, setScoreA] = useState<Record<string, string>>({})
  const [scoreB, setScoreB] = useState<Record<string, string>>({})
  const [evidence, setEvidence] = useState<Record<string, string>>({})
  const [reviewNote, setReviewNote] = useState<Record<string, string>>({})
  const [refereeDraft, setRefereeDraft] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const onSuccess = (text: string) => {
    invalidate()
    setError(null)
    setMessage(text)
  }
  const onError = (err: Error) => {
    setMessage(null)
    setError(err.message)
  }

  const generateMutation = useMutation({
    mutationFn: (tournamentId: string) => repository.generateMatches(tournamentId),
    onSuccess: (created) => onSuccess(`Generated ${created.length} matches.`),
    onError,
  })
  const checkInMutation = useMutation({
    mutationFn: ({ id, participantId }: { id: string; participantId: string }) => repository.checkInMatch(id, participantId),
    onSuccess: () => onSuccess('Check-in recorded.'), onError,
  })
  const startMutation = useMutation({
    mutationFn: (id: string) => repository.startMatch(id),
    onSuccess: () => onSuccess('Match is live.'), onError,
  })
  const submitMutation = useMutation({
    mutationFn: ({ id, match }: { id: string; match: Match }) => repository.submitMatchResult(id, {
      scoreA: Number(scoreA[id]),
      scoreB: Number(scoreB[id]),
      evidence: evidence[id] ?? '',
      submittedBy: match.a?.id ?? '',
    }),
    onSuccess: () => onSuccess('Result submitted for referee review.'), onError,
  })
  const refereeMutation = useMutation({
    mutationFn: ({ id, refereeId }: { id: string; refereeId: string }) => repository.assignReferee(id, refereeId),
    onSuccess: () => onSuccess('Referee assigned.'), onError,
  })
  const reviewMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approved' | 'rejected' }) =>
      repository.reviewMatchResult(id, decision, reviewNote[id] ?? '', access.playerId ?? 'referee'),
    onSuccess: (_match, variables) => onSuccess(variables.decision === 'approved' ? 'Result verified and bracket advanced.' : 'Result returned to dispute.'),
    onError,
  })
  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: MatchStatus }) => repository.setMatchStatus(id, status),
    onSuccess: (_match, variables) => onSuccess(`Match marked ${variables.status}.`), onError,
  })

  const visibleMatches = (matches ?? []).filter((match) => filter === 'all' || match.status === filter)

  return (
    <div className="space-y-6" data-admin-screen="matches">
      <DemoNote>
        {modeNote(
          'Brackets, check-ins and verified results live in this browser. Referee review advances the bracket immediately.',
          'Match writes are checked against tournament-scoped RLS policies; approvals are appended to the audit log.',
        )}
      </DemoNote>

      <AdminPanel
        title="Match operations"
        subtitle="Generate a single-elimination bracket, then run check-in → result → review"
        action={<Swords aria-hidden="true" className="h-4 w-4 text-white/40" />}
      >
        <ActionMessage message={message} error={error} />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="matches-tournament" className="block text-[10px] font-bold uppercase tracking-wider text-white/40">Tournament</label>
            <select
              id="matches-tournament"
              className="field mt-1.5"
              value={selected?.id ?? ''}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              {tournaments?.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="matches-filter" className="block text-[10px] font-bold uppercase tracking-wider text-white/40">Status</label>
            <select
              id="matches-filter"
              className="field mt-1.5"
              value={filter}
              onChange={(event) => setFilter(event.target.value as 'all' | MatchStatus)}
            >
              {statusFilters.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </div>
          {canManage && (
            <Button
              size="sm"
              loading={generateMutation.isPending}
              disabled={!selected || selected.format !== 'single-elimination'}
              onClick={() => selected && generateMutation.mutate(selected.id)}
            >
              Generate bracket
            </Button>
          )}
        </div>
        {selected && selected.format !== 'single-elimination' && (
          <p className="mt-3 text-[11px] text-ember">Only single-elimination brackets are supported in this release.</p>
        )}
        {!canManage && canReferee && (
          <p className="mt-3 text-[11px] text-white/50">Referee access: verify submitted results below. Bracket generation is reserved for organizers.</p>
        )}
        {role === 'player' && !canManage && !canReferee && (
          <p className="mt-3 text-[11px] text-white/50">You have read-only visibility in this preview.</p>
        )}
      </AdminPanel>

      {visibleMatches.length === 0 ? (
        <div className="glass p-8">
          <EmptyState
            icon={<CalendarClock className="h-6 w-6" />}
            title="No matches to show"
            description="Generate a bracket for the selected tournament, or change the status filter."
          />
        </div>
      ) : (
        <div className="space-y-4">
          {visibleMatches.map((match) => (
            <article key={match.id} data-match-id={match.id} className="glass p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/35">Round {match.round} · Match {match.position + 1}</span>
                    <Badge tone={statusTone[match.status]} dot>{match.status}</Badge>
                    {match.matchType === 'team' && <Badge tone="violet">Team</Badge>}
                  </div>
                  <h3 className="mt-2 font-display text-base font-semibold text-white">
                    {match.a?.label ?? 'TBD'} <span className="text-white/30">vs</span> {match.b?.label ?? 'TBD'}
                  </h3>
                  <p className="mt-1 text-[10px] text-white/35">
                    {formatDateTime(match.scheduledAt)}
                    {match.refereeId ? ` · Referee ${match.refereeId}` : ' · No referee assigned'}
                  </p>
                </div>
                {(match.scoreA !== undefined || match.scoreB !== undefined) && (
                  <p className="numeric rounded-lg border border-white/10 px-3 py-1.5 text-sm font-semibold text-white">
                    {match.scoreA ?? '—'} : {match.scoreB ?? '—'}
                  </p>
                )}
              </div>

              {match.status === 'completed' && match.winnerId && (
                <p className="mt-3 text-xs text-volt">Winner: {[match.a, match.b].find((item) => item?.id === match.winnerId)?.label ?? match.winnerId}</p>
              )}
              {match.resultEvidence && (
                <p className="mt-2 text-[11px] text-white/45">Evidence: {match.resultEvidence}</p>
              )}
              {match.resultNote && (
                <p className="mt-1 text-[11px] text-white/45">Review note: {match.resultNote}</p>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                {canManage && ['scheduled', 'check-in'].includes(match.status) && (
                  <>
                    {match.a && !match.checkedInA && (
                      <Button size="sm" variant="outline-volt" aria-label={`Check in ${match.a.label}`} loading={checkInMutation.isPending} onClick={() => checkInMutation.mutate({ id: match.id, participantId: match.a!.id })}>Check in {match.a.label}</Button>
                    )}
                    {match.b && !match.checkedInB && (
                      <Button size="sm" variant="outline-volt" aria-label={`Check in ${match.b.label}`} loading={checkInMutation.isPending} onClick={() => checkInMutation.mutate({ id: match.id, participantId: match.b!.id })}>Check in {match.b.label}</Button>
                    )}
                    {canTransition(match, { type: 'start' }) && (
                      <Button size="sm" aria-label={`Start match ${match.id}`} loading={startMutation.isPending} onClick={() => startMutation.mutate(match.id)}>Start match</Button>
                    )}
                  </>
                )}

                {canManage && canTransition(match, { type: 'submit-result' }) && (
                  <div className="flex w-full flex-wrap items-end gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                    <div>
                      <label htmlFor={`score-a-${match.id}`} className="block text-[10px] uppercase tracking-wider text-white/40">Score for {match.a?.label ?? 'A'}</label>
                      <input id={`score-a-${match.id}`} aria-label={`Score for ${match.a?.label ?? 'A'}`} className="field mt-1 w-20" inputMode="numeric" value={scoreA[match.id] ?? ''} onChange={(event) => setScoreA({ ...scoreA, [match.id]: event.target.value })} />
                    </div>
                    <div>
                      <label htmlFor={`score-b-${match.id}`} className="block text-[10px] uppercase tracking-wider text-white/40">Score for {match.b?.label ?? 'B'}</label>
                      <input id={`score-b-${match.id}`} aria-label={`Score for ${match.b?.label ?? 'B'}`} className="field mt-1 w-20" inputMode="numeric" value={scoreB[match.id] ?? ''} onChange={(event) => setScoreB({ ...scoreB, [match.id]: event.target.value })} />
                    </div>
                    <div className="min-w-[180px] flex-1">
                      <label htmlFor={`evidence-${match.id}`} className="block text-[10px] uppercase tracking-wider text-white/40">Result evidence</label>
                      <input id={`evidence-${match.id}`} aria-label={`Result evidence for ${match.id}`} className="field mt-1" value={evidence[match.id] ?? ''} onChange={(event) => setEvidence({ ...evidence, [match.id]: event.target.value })} placeholder="Scoreboard screenshot or match link" />
                    </div>
                    <Button size="sm" loading={submitMutation.isPending} onClick={() => submitMutation.mutate({ id: match.id, match })}>Submit result</Button>
                  </div>
                )}

                {canManage && (
                  <div className="flex w-full flex-wrap items-end gap-2">
                    <div>
                      <label htmlFor={`referee-${match.id}`} className="block text-[10px] uppercase tracking-wider text-white/40">Referee</label>
                      <select
                        id={`referee-${match.id}`}
                        aria-label={`Referee for ${match.id}`}
                        className="field mt-1"
                        value={refereeDraft[match.id] ?? match.refereeId ?? ''}
                        onChange={(event) => setRefereeDraft({ ...refereeDraft, [match.id]: event.target.value })}
                      >
                        <option value="">Select referee</option>
                        {players?.map((player) => <option key={player.id} value={player.id}>{player.handle}</option>)}
                        <option value={demoReferee}>Demo referee ({demoReferee})</option>
                      </select>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Assign referee for ${match.id}`}
                      loading={refereeMutation.isPending}
                      onClick={() => {
                        const refereeId = refereeDraft[match.id] ?? match.refereeId
                        if (!refereeId) {
                          setError('Select a referee before assigning.')
                          return
                        }
                        refereeMutation.mutate({ id: match.id, refereeId })
                      }}
                    >Assign referee</Button>
                  </div>
                )}

                {canReferee && canTransition(match, { type: 'review' }) && (
                  <div className="flex w-full flex-wrap items-end gap-2 rounded-xl border border-violet/20 bg-violet/[0.05] p-3">
                    <div className="min-w-[180px] flex-1">
                      <label htmlFor={`review-${match.id}`} className="block text-[10px] uppercase tracking-wider text-white/40">Review note (required)</label>
                      <input id={`review-${match.id}`} aria-label={`Review note for ${match.id}`} className="field mt-1" value={reviewNote[match.id] ?? ''} onChange={(event) => setReviewNote({ ...reviewNote, [match.id]: event.target.value })} placeholder="Evidence checked" />
                    </div>
                    <Button size="sm" aria-label={`Approve result for ${match.id}`} loading={reviewMutation.isPending} onClick={() => reviewMutation.mutate({ id: match.id, decision: 'approved' })}>Approve result</Button>
                    <Button size="sm" variant="ember" aria-label={`Reject result for ${match.id}`} loading={reviewMutation.isPending} onClick={() => reviewMutation.mutate({ id: match.id, decision: 'rejected' })}>Reject result</Button>
                  </div>
                )}
                {!canReferee && ['result-submitted', 'under-review'].includes(match.status) && (
                  <span className="text-[11px] text-white/45">Awaiting referee review</span>
                )}

                {canManage && (
                  <div className="flex w-full flex-wrap gap-2 border-t border-white/[0.06] pt-3">
                    {canTransition(match, { type: 'dispute' }) && (
                      <Button size="sm" variant="ghost" aria-label={`Dispute match ${match.id}`} loading={statusMutation.isPending} onClick={() => statusMutation.mutate({ id: match.id, status: 'disputed' })}>Mark disputed</Button>
                    )}
                    {['scheduled', 'check-in', 'in-progress'].includes(match.status) && match.a && (
                      <Button size="sm" variant="ghost" aria-label={`Forfeit ${match.a.label}`} loading={statusMutation.isPending} onClick={() => statusMutation.mutate({ id: match.id, status: 'forfeited' })}>Forfeit {match.a.label}</Button>
                    )}
                    {canTransition(match, { type: 'cancel' }) && (
                      <Button size="sm" variant="ghost" aria-label={`Cancel match ${match.id}`} loading={statusMutation.isPending} onClick={() => statusMutation.mutate({ id: match.id, status: 'cancelled' })}>Cancel match</Button>
                    )}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
