import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { CalendarClock, Swords } from 'lucide-react'
import { repository } from '@/data'
import { useAccess } from '@/lib/access'
import { canTransition, parseScoreInput } from '@/lib/matchup'
import { modeNote } from '@/lib/modeCopy'
import { queryKeys } from '@/lib/query'
import { hasPermission, primaryRole, tournamentsInScope } from '@/lib/rbac'
import type { Match, MatchStatus, Player, RoomScope } from '@/types'
import { ActionMessage, AdminPanel, ControlNote } from '@/components/admin/AdminPrimitives'
import { MatchCard } from '@/components/matches/MatchCard'
import { Button, EmptyState, ErrorState } from '@/components/ui/primitives'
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

const staffRefereeId = 'p_referee'
const MATCH_SLOT_MS = 90 * 60 * 1000

const toLocalInput = (iso: string) => {
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

const toIsoOrUndefined = (value: string) => {
  const parsed = new Date(value)
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : undefined
}

interface MatchScheduleControlProps {
  match: Match
  value: string
  saving: boolean
  onChange: (value: string) => void
  onSave: () => void
}

/** Non-blocking participant conflict hint kept beside the schedule control. */
function MatchScheduleControl({ match, value, saving, onChange, onSave }: MatchScheduleControlProps) {
  const startsAt = toIsoOrUndefined(value)
  const input = startsAt
    ? {
        participantIds: [match.a?.id, match.b?.id].filter((id): id is string => Boolean(id)),
        startsAt,
        endsAt: new Date(Date.parse(startsAt) + MATCH_SLOT_MS).toISOString(),
        excludeMatchId: match.id,
      }
    : undefined
  const { data: conflicts } = useQuery({
    queryKey: queryKeys.schedulingConflicts(input),
    queryFn: () => repository.findMatchConflicts(input!),
    enabled: Boolean(input),
  })
  const conflict = conflicts?.[0]

  return (
    <div className="flex w-full flex-wrap items-end gap-2">
      <div>
        <label htmlFor={`schedule-${match.id}`} className="block text-[10px] font-semibold text-muted">
          Scheduled at
        </label>
        <input
          id={`schedule-${match.id}`}
          aria-label={`Scheduled at for ${match.id}`}
          className="field mt-1 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
          type="datetime-local"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
      <Button
        size="sm"
        variant="secondary"
        aria-label={`Save schedule for ${match.id}`}
        loading={saving}
        onClick={onSave}
      >
        Save schedule
      </Button>
      {conflict && (
        <p role="status" className="w-full text-[11px] text-danger">
          Scheduling conflict: {conflict.label} overlaps this time.
        </p>
      )}
    </div>
  )
}

/** Referee selection with a blocking conflict check; participants are never overridable. */
function RefereeAssignmentControl({
  match,
  players,
  value,
  assigning,
  onChange,
  onAssign,
}: {
  match: Match
  players: Player[]
  value: string
  assigning: boolean
  onChange: (value: string) => void
  onAssign: () => void
}) {
  const selectedId = value || match.refereeId || ''
  const { data: conflicts } = useQuery({
    queryKey: queryKeys.refereeConflicts(match.id, selectedId || undefined),
    queryFn: () => repository.findRefereeConflicts(match.id, selectedId),
    enabled: Boolean(selectedId),
  })
  const reason = conflicts?.[0]?.reason

  return (
    <div className="flex w-full flex-wrap items-end gap-2">
      <div>
        <label htmlFor={`referee-${match.id}`} className="block text-[10px] font-semibold text-muted">Referee</label>
        <select
          id={`referee-${match.id}`}
          aria-label={`Referee for ${match.id}`}
          className="field mt-1 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">Select referee</option>
          {players.map((player) => <option key={player.id} value={player.id}>{player.handle}</option>)}
          <option value={staffRefereeId}>Referee ({staffRefereeId})</option>
        </select>
      </div>
      <Button
        size="sm"
        variant="ghost"
        aria-label={`Assign referee for ${match.id}`}
        loading={assigning}
        disabled={Boolean(reason)}
        onClick={onAssign}
      >Assign referee</Button>
      {reason && (
        <p role="alert" className="w-full text-[11px] text-danger">Referee conflict: {reason}</p>
      )}
    </div>
  )
}

/** Referee-controlled result verification for single-elimination matchups. */
export function MatchesScreen() {
  const invalidate = useAdminInvalidate()
  const access = useAccess()
  const canManage = hasPermission(access, 'admin.matches.manage')
  const canReferee = hasPermission(access, 'admin.matches.referee')
  const role = primaryRole(access)

  const {
    data: tournaments,
    isError: tournamentsError,
    refetch: refetchTournaments,
  } = useQuery({
    queryKey: queryKeys.tournaments({}),
    queryFn: () => repository.getTournaments(),
  })
  const [selectedId, setSelectedId] = useState('')
  const availableTournaments = tournamentsInScope(access, tournaments ?? [])
  const selected = availableTournaments.find((item) => item.id === selectedId) ?? availableTournaments[0]
  const {
    data: matches,
    isError: matchesError,
    refetch: refetchMatches,
  } = useQuery({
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
  const [roomScope, setRoomScope] = useState<RoomScope>('tournament')
  const [roomMatchId, setRoomMatchId] = useState('')
  const [roomId, setRoomId] = useState('')
  const [joinLink, setJoinLink] = useState('')
  const [opensAt, setOpensAt] = useState('')
  const [closesAt, setClosesAt] = useState('')
  const [roomPrefix, setRoomPrefix] = useState('bracket')
  const [selectedMatchIds, setSelectedMatchIds] = useState<string[]>([])
  const [roomMessage, setRoomMessage] = useState('')
  const [roomError, setRoomError] = useState('')
  const [scheduleDraft, setScheduleDraft] = useState<Record<string, string>>({})

  const { data: roomAssignments } = useQuery({
    queryKey: queryKeys.rooms({ tournamentId: selected?.id }),
    queryFn: () => repository.getRoomAssignments({ tournamentId: selected!.id }),
    enabled: Boolean(selected) && canManage,
  })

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
      scoreA: parseScoreInput(scoreA[id] ?? ''),
      scoreB: parseScoreInput(scoreB[id] ?? ''),
      evidence: evidence[id] ?? '',
      submittedBy: access.playerId ?? match.a?.id ?? '',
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
  const scheduleMutation = useMutation({
    mutationFn: ({ id, scheduledAt }: { id: string; scheduledAt: string }) => repository.scheduleMatch(id, scheduledAt),
    onSuccess: (updated) => {
      setScheduleDraft((current) => ({ ...current, [updated.id]: toLocalInput(updated.scheduledAt) }))
      onSuccess('Schedule saved. Conflicts remain advisory.')
    },
    onError,
  })
  const toIso = (value: string) => {
    const parsed = new Date(value)
    if (!Number.isFinite(parsed.getTime())) throw new Error('Enter valid room dates')
    return parsed.toISOString()
  }
  const roomMutation = useMutation({
    mutationFn: () => repository.setRoomAssignment({
      scope: roomScope,
      tournamentId: selected!.id,
      ...(roomScope === 'match' ? { matchId: roomMatchId } : {}),
      roomId: roomId.trim(),
      ...(joinLink.trim() ? { joinLink: joinLink.trim() } : {}),
      opensAt: toIso(opensAt),
      closesAt: toIso(closesAt),
    }),
    onSuccess: () => {
      invalidate()
      setRoomError('')
      setRoomMessage('Room assigned')
    },
    onError: (err: Error) => {
      setRoomMessage('')
      setRoomError(err.message)
    },
  })
  const bulkRoomMutation = useMutation({
    mutationFn: () => repository.bulkAssignRooms({
      tournamentId: selected!.id,
      matchIds: selectedMatchIds,
      roomPrefix: roomPrefix.trim(),
      ...(joinLink.trim() ? { joinLinkBase: joinLink.trim().replace(/\/$/, '') + '/' } : {}),
      opensAt: toIso(opensAt),
      closesAt: toIso(closesAt),
    }),
    onSuccess: (created) => {
      invalidate()
      setRoomError('')
      setRoomMessage(`${created.length} rooms assigned`)
    },
    onError: (err: Error) => {
      setRoomMessage('')
      setRoomError(err.message)
    },
  })

  if (tournamentsError || matchesError) {
    return (
      <div data-admin-screen="matches">
        <ErrorState
          message="Matches could not be loaded."
          onRetry={() => {
            if (tournamentsError) void refetchTournaments()
            if (matchesError) void refetchMatches()
          }}
        />
      </div>
    )
  }

  const copyRoomLink = async (link?: string) => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setRoomMessage('Link copied')
      setRoomError('')
    } catch {
      setRoomMessage('')
      setRoomError('Could not copy link')
    }
  }

  const roomWindowInvalid = Boolean(opensAt && closesAt) && (
    !Number.isFinite(Date.parse(opensAt)) ||
    !Number.isFinite(Date.parse(closesAt)) ||
    Date.parse(closesAt) <= Date.parse(opensAt)
  )
  const roomFormReady = Boolean(selected && roomId.trim() && opensAt && closesAt &&
    (roomScope === 'tournament' || roomMatchId) && !roomWindowInvalid)

  const visibleMatches = (matches ?? []).filter((match) => filter === 'all' || match.status === filter)

  return (
    <div className="space-y-6" data-admin-screen="matches">
      <ControlNote>
        {modeNote(
          'Check-ins and verified results update this local workspace. Referee approval advances the bracket.',
          'Match writes are checked against tournament-scoped policies; approvals are appended to the activity log.',
        )}
      </ControlNote>

      <AdminPanel
        title="Match operations"
        subtitle="Generate a single-elimination bracket, then run check-in → result → review"
        className="rounded-r5 border-line bg-panel shadow-panel"
        action={<Swords aria-hidden="true" className="h-4 w-4 text-muted" />}
      >
        <ActionMessage message={message} error={error} />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="matches-tournament" className="block text-[10px] font-semibold text-muted">Tournament</label>
            <select
              id="matches-tournament"
              className="field mt-1.5 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
              value={selected?.id ?? ''}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              {availableTournaments.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="matches-filter" className="block text-[10px] font-semibold text-muted">Status</label>
            <select
              id="matches-filter"
              className="field mt-1.5 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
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
          <p className="mt-3 text-[11px] text-danger">Only single-elimination brackets are supported in this release.</p>
        )}
        {!canManage && canReferee && (
          <p className="mt-3 text-[11px] text-muted">Referee access: verify submitted results below. Bracket generation is reserved for organizers.</p>
        )}
        {role === 'player' && !canManage && !canReferee && (
          <p className="mt-3 text-xs text-muted">You have view-only access to these matches.</p>
        )}
      </AdminPanel>

      {canManage && (
        <AdminPanel
          title="Room assignments"
          subtitle="Publish a room for the whole event or for individual matches"
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="room-scope" className="block text-[10px] font-semibold text-muted">Room scope</label>
              <select
                id="room-scope"
                aria-label="Room scope"
                className="field mt-1.5 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
                value={roomScope}
                onChange={(event) => setRoomScope(event.target.value as RoomScope)}
              >
                <option value="tournament">Tournament</option>
                <option value="match">Match</option>
              </select>
            </div>
            <div>
              <label htmlFor="room-match" className="block text-[10px] font-semibold text-muted">Match</label>
              <select
                id="room-match"
                aria-label="Match"
                className="field mt-1.5 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
                value={roomMatchId}
                disabled={roomScope !== 'match'}
                onChange={(event) => setRoomMatchId(event.target.value)}
              >
                <option value="">Select match</option>
                {(matches ?? []).map((match) => <option key={match.id} value={match.id}>{match.a?.label ?? match.id} vs {match.b?.label ?? 'TBD'}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="room-id" className="block text-[10px] font-semibold text-muted">Room ID</label>
              <input id="room-id" aria-label="Room ID" className="field mt-1.5 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas" value={roomId} onChange={(event) => setRoomId(event.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="room-link" className="block text-[10px] font-semibold text-muted">Join link</label>
              <input id="room-link" aria-label="Join link" className="field mt-1.5 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas" value={joinLink} onChange={(event) => setJoinLink(event.target.value)} />
            </div>
            <div>
              <label htmlFor="room-opens" className="block text-[10px] font-semibold text-muted">Opens at</label>
              <input id="room-opens" aria-label="Opens at" type="datetime-local" className="field mt-1.5 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas" value={opensAt} onChange={(event) => setOpensAt(event.target.value)} />
            </div>
            <div>
              <label htmlFor="room-closes" className="block text-[10px] font-semibold text-muted">Closes at</label>
              <input id="room-closes" aria-label="Closes at" type="datetime-local" className="field mt-1.5 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas" value={closesAt} onChange={(event) => setClosesAt(event.target.value)} />
            </div>
            <div className="flex items-end">
              <Button size="sm" disabled={!roomFormReady} loading={roomMutation.isPending} onClick={() => roomMutation.mutate()}>Assign room</Button>
            </div>
          </div>

          <div className="mt-5 border-t border-line pt-4">
            <label htmlFor="room-matches" className="block text-[10px] font-semibold text-muted">Matches</label>
            <select
              id="room-matches"
              aria-label="Matches"
              multiple
              className="field mt-1.5 min-h-24 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas"
              value={selectedMatchIds}
              onChange={(event) => setSelectedMatchIds(Array.from(event.target.selectedOptions, (option) => option.value))}
            >
              {(matches ?? []).map((match) => <option key={match.id} value={match.id}>{match.a?.label ?? match.id} vs {match.b?.label ?? 'TBD'}</option>)}
            </select>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="room-prefix" className="block text-[10px] font-semibold text-muted">Room prefix</label>
                <input id="room-prefix" aria-label="Room prefix" className="field mt-1.5 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas" value={roomPrefix} onChange={(event) => setRoomPrefix(event.target.value)} />
              </div>
              <Button
                size="sm"
                variant="ghost"
                disabled={!selected || selectedMatchIds.length === 0 || !opensAt || !closesAt || roomWindowInvalid}
                loading={bulkRoomMutation.isPending}
                onClick={() => bulkRoomMutation.mutate()}
              >
                Assign rooms to selected matches
              </Button>
            </div>
          </div>

          <p role="status" aria-live="polite" className="mt-4 text-xs text-success">{roomMessage}</p>
          <p role="alert" className="mt-1 text-xs text-danger">
            {roomError || (roomWindowInvalid ? 'Room closes must be after it opens.' : '')}
          </p>

          {(roomAssignments ?? []).length > 0 && (
            <div className="mt-4 space-y-2">
              {roomAssignments!.map((room) => (
                <div key={room.id} className="flex flex-wrap items-center justify-between gap-2 rounded-r4 border border-line bg-surface p-3 text-xs">
                  <span className="font-semibold text-text">{room.roomId}</span>
                  <span className="text-muted">{room.matchId ?? 'Tournament'}</span>
                  {room.joinLink && (
                    <Button size="sm" variant="ghost" onClick={() => copyRoomLink(room.joinLink)}>Copy link</Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </AdminPanel>
      )}

      {visibleMatches.length === 0 ? (
        <div className="rounded-r5 border border-line bg-panel p-8 shadow-panel">
          <EmptyState
            icon={<CalendarClock className="h-6 w-6" />}
            title="No matches to show"
            description="Generate a bracket for the selected tournament, or change the status filter."
          />
        </div>
      ) : (
        <div className="space-y-4">
          {visibleMatches.map((match) => (
            <MatchCard key={match.id} match={match}>
              <div className="flex flex-wrap gap-2">
                {canManage && ['scheduled', 'check-in'].includes(match.status) && (
                  <>
                    {match.a && !match.checkedInA && (
                      <Button size="sm" variant="secondary" aria-label={`Check in ${match.a.label}`} loading={checkInMutation.isPending} onClick={() => checkInMutation.mutate({ id: match.id, participantId: match.a!.id })}>Check in {match.a.label}</Button>
                    )}
                    {match.b && !match.checkedInB && (
                      <Button size="sm" variant="secondary" aria-label={`Check in ${match.b.label}`} loading={checkInMutation.isPending} onClick={() => checkInMutation.mutate({ id: match.id, participantId: match.b!.id })}>Check in {match.b.label}</Button>
                    )}
                    {canTransition(match, { type: 'start' }) && (
                      <Button size="sm" aria-label={`Start match ${match.id}`} loading={startMutation.isPending} onClick={() => startMutation.mutate(match.id)}>Start match</Button>
                    )}
                  </>
                )}

                {canManage && (
                  <MatchScheduleControl
                    match={match}
                    value={scheduleDraft[match.id] ?? toLocalInput(match.scheduledAt)}
                    saving={scheduleMutation.isPending}
                    onChange={(value) => setScheduleDraft((current) => ({ ...current, [match.id]: value }))}
                    onSave={() => {
                      const scheduledAt = toIsoOrUndefined(scheduleDraft[match.id] ?? toLocalInput(match.scheduledAt))
                      if (!scheduledAt) {
                        setError('Enter a valid schedule date')
                        return
                      }
                      setMessage(null)
                      scheduleMutation.mutate({ id: match.id, scheduledAt })
                    }}
                  />
                )}

                {canManage && canTransition(match, { type: 'submit-result' }) && (
                  <div className="flex w-full flex-wrap items-end gap-2 rounded-r4 border border-line bg-surface p-3">
                    <div>
                      <label htmlFor={`score-a-${match.id}`} className="block text-[10px] font-semibold text-muted">Score for {match.a?.label ?? 'A'}</label>
                      <input id={`score-a-${match.id}`} aria-label={`Score for ${match.a?.label ?? 'A'}`} className="field mt-1 w-20 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas" inputMode="numeric" value={scoreA[match.id] ?? ''} onChange={(event) => setScoreA({ ...scoreA, [match.id]: event.target.value })} />
                    </div>
                    <div>
                      <label htmlFor={`score-b-${match.id}`} className="block text-[10px] font-semibold text-muted">Score for {match.b?.label ?? 'B'}</label>
                      <input id={`score-b-${match.id}`} aria-label={`Score for ${match.b?.label ?? 'B'}`} className="field mt-1 w-20 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas" inputMode="numeric" value={scoreB[match.id] ?? ''} onChange={(event) => setScoreB({ ...scoreB, [match.id]: event.target.value })} />
                    </div>
                    <div className="min-w-[180px] flex-1">
                      <label htmlFor={`evidence-${match.id}`} className="block text-[10px] font-semibold text-muted">Result evidence</label>
                      <input id={`evidence-${match.id}`} aria-label={`Result evidence for ${match.id}`} className="field mt-1 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas" value={evidence[match.id] ?? ''} onChange={(event) => setEvidence({ ...evidence, [match.id]: event.target.value })} placeholder="Scoreboard screenshot or match link" />
                    </div>
                    <Button size="sm" loading={submitMutation.isPending} onClick={() => submitMutation.mutate({ id: match.id, match })}>Submit result</Button>
                  </div>
                )}

                {canManage && (
                  <RefereeAssignmentControl
                    match={match}
                    players={players ?? []}
                    value={refereeDraft[match.id] ?? match.refereeId ?? ''}
                    assigning={refereeMutation.isPending}
                    onChange={(value) => setRefereeDraft({ ...refereeDraft, [match.id]: value })}
                    onAssign={() => {
                      const refereeId = refereeDraft[match.id] ?? match.refereeId
                      if (!refereeId) {
                        setError('Select a referee before assigning.')
                        return
                      }
                      refereeMutation.mutate({ id: match.id, refereeId })
                    }}
                  />
                )}

                {canReferee && canTransition(match, { type: 'review' }) && (
                  <div className="flex w-full flex-wrap items-end gap-2 rounded-r4 border border-line bg-surface p-3">
                    <div className="min-w-[180px] flex-1">
                      <label htmlFor={`review-${match.id}`} className="block text-[10px] font-semibold text-muted">Review note (required)</label>
                      <input id={`review-${match.id}`} aria-label={`Review note for ${match.id}`} className="field mt-1 rounded-r4 border-line bg-elevated focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas" value={reviewNote[match.id] ?? ''} onChange={(event) => setReviewNote({ ...reviewNote, [match.id]: event.target.value })} placeholder="Evidence checked" />
                    </div>
                    <Button size="sm" aria-label={`Approve result for ${match.id}`} loading={reviewMutation.isPending} onClick={() => reviewMutation.mutate({ id: match.id, decision: 'approved' })}>Approve result</Button>
                    <Button size="sm" variant="danger" aria-label={`Reject result for ${match.id}`} loading={reviewMutation.isPending} onClick={() => reviewMutation.mutate({ id: match.id, decision: 'rejected' })}>Reject result</Button>
                  </div>
                )}
                {!canReferee && ['result-submitted', 'under-review'].includes(match.status) && (
                  <span className="text-[11px] text-muted">Awaiting referee review</span>
                )}

                {canManage && (
                  <div className="flex w-full flex-wrap gap-2 border-t border-line pt-3">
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
            </MatchCard>
          ))}
        </div>
      )}
    </div>
  )
}
