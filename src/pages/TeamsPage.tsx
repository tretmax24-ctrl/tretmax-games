import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Crown, Plus, Users, X } from 'lucide-react'
import { repository } from '@/data'
import { gameById, games } from '@/data/fixtures/games'
import { queryKeys } from '@/lib/query'
import { cn, formatDate, formatNumber } from '@/lib/utils'
import { useAuth } from '@/store/useAuth'
import { Avatar, Badge, Button, CardSkeleton, EmptyState, ErrorState, Panel, ProgressBar } from '@/components/ui/primitives'
import { PageTransition } from '@/components/motion/Motion'
import { SuccessSignal } from '@/components/motion/SuccessSignal'
import type { GameId } from '@/types'

export function TeamsPage() {
  const { playerId } = useAuth()
  const queryClient = useQueryClient()
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({ name: '', tag: '', gameId: 'codm' as GameId, region: '' })
  const [error, setError] = useState('')
  const [created, setCreated] = useState(false)
  const [pendingResponseIds, setPendingResponseIds] = useState<string[]>([])
  const [pendingRevokeIds, setPendingRevokeIds] = useState<string[]>([])
  const [invitationStatus, setInvitationStatus] = useState('')
  const [invitationError, setInvitationError] = useState('')

  const { data: teams, isLoading, isError, refetch } = useQuery({ queryKey: queryKeys.teams, queryFn: repository.getTeams })
  const { data: players } = useQuery({ queryKey: queryKeys.players, queryFn: repository.getPlayers })
  const { data: invitations, isLoading: invitationsLoading } = useQuery({
    queryKey: queryKeys.teamInvitations,
    queryFn: () => repository.getTeamInvitations(),
    enabled: !!playerId,
  })

  const invalidateTeamData = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.teams })
    queryClient.invalidateQueries({ queryKey: queryKeys.players })
    queryClient.invalidateQueries({ queryKey: queryKeys.teamInvitations })
    queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
  }

  const respond = useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) => repository.respondToInvitation(id, accept),
    onMutate: ({ id }) => setPendingResponseIds((ids) => [...ids, id]),
    onSuccess: (invitation) => {
      invalidateTeamData()
      setInvitationStatus(invitation.status === 'accepted' ? 'Invitation accepted.' : 'Invitation declined.')
      setInvitationError('')
    },
    onError: (caught: Error) => {
      setInvitationError(`Unable to respond: ${caught.message}`)
      setInvitationStatus('')
    },
    onSettled: (_data, _error, { id }) => setPendingResponseIds((ids) => ids.filter((pendingId) => pendingId !== id)),
  })
  const revoke = useMutation({
    mutationFn: (id: string) => repository.revokeInvitation(id),
    onMutate: (id) => setPendingRevokeIds((ids) => [...ids, id]),
    onSuccess: () => {
      invalidateTeamData()
      setInvitationStatus('Invitation revoked.')
      setInvitationError('')
    },
    onError: (caught: Error) => {
      setInvitationError(`Unable to revoke: ${caught.message}`)
      setInvitationStatus('')
    },
    onSettled: (_data, _error, id) => setPendingRevokeIds((ids) => ids.filter((pendingId) => pendingId !== id)),
  })

  const teamById = (id: string) => teams?.find((team) => team.id === id)
  const handleOf = (id: string) => players?.find((player) => player.id === id)?.handle ?? id
  const captainedTeamIds = teams?.filter((team) => team.captainId === playerId).map((team) => team.id) ?? []
  const incoming = invitations?.filter((item) =>
    item.status === 'pending' && !!playerId && item.inviteeId === playerId) ?? []
  const outgoing = invitations?.filter((item) =>
    item.status === 'pending' && !!playerId && item.inviterId === playerId && captainedTeamIds.includes(item.teamId)) ?? []

  const create = useMutation({
    mutationFn: () => repository.createTeam({ ...form, captainId: playerId! }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.teams })
      queryClient.invalidateQueries({ queryKey: queryKeys.players })
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
      setCreating(false)
      setForm({ name: '', tag: '', gameId: 'codm', region: '' })
      setCreated(true)
      window.setTimeout(() => setCreated(false), 2500)
    },
    onError: (error: Error) => setError(error.message),
  })

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (form.name.trim().length < 3) return setError('Team name must be at least 3 characters.')
    if (form.tag.trim().length < 2) return setError('Team tag must be at least 2 characters.')
    create.mutate()
  }

  const myTeams = teams?.filter((team) => playerId && team.memberIds.includes(playerId)) ?? []

  if (isError) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <ErrorState message="Teams could not be loaded." onRetry={() => void refetch()} />
      </div>
    )
  }

  return (
    <PageTransition>
      <section className="relative border-b border-line bg-panel py-14">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-end md:justify-between lg:px-8">
          <div>
            <p className="mb-4 flex items-center gap-2 text-xs text-muted"><Users className="h-3 w-3" /> Squads</p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-text">Team roster</h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">Create a team, manage its roster and track results across events.</p>
          </div>
          <Button onClick={() => { setError(''); setCreating(true) }}><Plus className="h-4 w-4" /> Create team</Button>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        {created && (
          <div className="data-row mb-5 text-xs text-[color:var(--status-live)]" role="status">
            <span className="flex items-center gap-2"><SuccessSignal label="Team created" className="h-4 w-4" /> Team created.</span>
          </div>
        )}
        {!!playerId && (
          <section aria-labelledby="team-invitations-heading" className="mb-12">
            <h2 id="team-invitations-heading" className="mb-5 font-display text-lg font-semibold text-text">Invitations</h2>
            <p
              role="status"
              aria-live="polite"
              className={cn(
                'text-xs',
                (invitationError || invitationStatus) && 'data-row mb-4',
                invitationError ? 'text-ember' : 'text-[color:var(--status-live)]',
              )}
            >
              {invitationError || invitationStatus}
            </p>
            {invitationsLoading ? (
              <p className="text-sm text-muted" role="status">Loading invitations…</p>
            ) : incoming.length || outgoing.length ? (
              <div className="grid gap-3 md:grid-cols-2">
                {incoming.map((invitation) => (
                  <Panel key={invitation.id} className="data-row flex flex-wrap items-center justify-between gap-3 p-4" data-invitation-id={invitation.id}>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-semibold text-text">{teamById(invitation.teamId)?.name ?? 'Team'}</p>
                      <p className="mt-1 text-xs text-muted">Invited by <span className="text-text">{handleOf(invitation.inviterId)}</span></p>
                      <p className="numeric mt-1 text-[10px] text-muted">Expires {formatDate(invitation.expiresAt)}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" loading={pendingResponseIds.includes(invitation.id)} onClick={() => respond.mutate({ id: invitation.id, accept: true })}>Accept</Button>
                      <Button size="sm" variant="secondary" loading={pendingResponseIds.includes(invitation.id)} onClick={() => respond.mutate({ id: invitation.id, accept: false })}>Decline</Button>
                    </div>
                  </Panel>
                ))}
                {outgoing.map((invitation) => (
                  <Panel key={invitation.id} className="data-row flex flex-wrap items-center justify-between gap-3 p-4" data-invitation-id={invitation.id}>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-semibold text-text">{teamById(invitation.teamId)?.name ?? 'Team'}</p>
                      <p className="mt-1 text-xs text-muted">Invited <span className="text-text">{handleOf(invitation.inviteeId)}</span></p>
                      <p className="numeric mt-1 text-[10px] text-muted">Expires {formatDate(invitation.expiresAt)}</p>
                    </div>
                    <Button size="sm" variant="danger" loading={pendingRevokeIds.includes(invitation.id)} onClick={() => revoke.mutate(invitation.id)}>Revoke</Button>
                  </Panel>
                ))}
              </div>
            ) : (
              <Panel className="p-6"><p className="text-sm text-muted">No team invitations</p></Panel>
            )}
          </section>
        )}

        <section aria-labelledby="your-teams-heading">
          <h2 id="your-teams-heading" className="mb-5 font-display text-lg font-semibold text-text">Your teams</h2>
          {myTeams.length ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {myTeams.map((team) => <TeamCard key={team.id} team={team} players={players} viewerId={playerId!} />)}
            </div>
          ) : (
            <EmptyState title="No teams yet" description="Create a team or accept an invitation to start competing together." action={<Button onClick={() => setCreating(true)}>Create your first team</Button>} />
          )}
        </section>

        <h2 className="mb-5 mt-14 font-display text-lg font-bold text-text">All teams</h2>
        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"><CardSkeleton /><CardSkeleton /><CardSkeleton /></div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {teams?.map((team) => (
              <TeamCard key={team.id} team={team} players={players} viewerId={playerId!} />
            ))}
          </div>
        )}
      </section>

      {creating && (
          <div className="fixed inset-0 z-[80] grid place-items-center p-4">
            <div className="absolute inset-0 bg-canvas/80" onClick={() => setCreating(false)} />
            <form
              onSubmit={submit}
              className="panel relative w-full max-w-lg rounded-r5 border-line bg-elevated p-7 shadow-dialog"
            >
              <div className="mb-6 flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-text">Create a team</h2>
                <button type="button" aria-label="Close" onClick={() => setCreating(false)} className="rounded-r4 text-muted hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"><X className="h-5 w-5" /></button>
              </div>
              <div className="space-y-4">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-muted">Team name</span>
                  <input className="field rounded-r4 focus-visible:ring-2 focus-visible:ring-accent" placeholder="e.g. Phantom Squad" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
                </label>
                <div className="grid grid-cols-2 gap-4">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-muted">Tag</span>
                    <input className="field uppercase rounded-r4 focus-visible:ring-2 focus-visible:ring-accent" maxLength={5} placeholder="PHNM" value={form.tag} onChange={(event) => setForm({ ...form, tag: event.target.value })} />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-muted">Region</span>
                    <input className="field rounded-r4 focus-visible:ring-2 focus-visible:ring-accent" placeholder="Kampala" value={form.region} onChange={(event) => setForm({ ...form, region: event.target.value })} />
                  </label>
                </div>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-muted">Main game</span>
                  <select className="field rounded-r4 focus-visible:ring-2 focus-visible:ring-accent" value={form.gameId} onChange={(event) => setForm({ ...form, gameId: event.target.value as GameId })}>
                    {games.map((game) => <option key={game.id} value={game.id}>{game.name}</option>)}
                  </select>
                </label>
              </div>
              {error && <p className="mt-4 rounded-r4 border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>}
              <div className="mt-6 flex gap-3">
                <Button type="submit" className="flex-1" loading={create.isPending}>Create team</Button>
                <Button type="button" variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
              </div>
            </form>
          </div>
      )}
    </PageTransition>
  )
}

function TeamCard({ team, players, viewerId }: { team: import('@/types').Team; players?: import('@/types').Player[]; viewerId: string }) {
  const queryClient = useQueryClient()
  const [managing, setManaging] = useState(false)
  const [invitee, setInvitee] = useState('')
  const [transferTo, setTransferTo] = useState('')
  const [rosterStatus, setRosterStatus] = useState('')
  const [rosterError, setRosterError] = useState('')
  const { data: stats, isLoading: statsLoading, isError: statsError } = useQuery({
    queryKey: queryKeys.teamStats(team.id),
    queryFn: () => repository.getTeamStats(team.id),
  })
  const members = players?.filter((player) => team.memberIds.includes(player.id)) ?? []
  const candidates = players?.filter((player) => !team.memberIds.includes(player.id)) ?? []
  const isCaptain = team.captainId === viewerId

  const invalidateRoster = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.teams })
    queryClient.invalidateQueries({ queryKey: queryKeys.players })
    queryClient.invalidateQueries({ queryKey: queryKeys.teamMemberships })
    queryClient.invalidateQueries({ queryKey: queryKeys.teamInvitations })
    queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
  }
  const invite = useMutation({
    mutationFn: (playerId: string) => repository.createTeamInvitation(team.id, playerId),
    onSuccess: (_invitation, playerId) => {
      invalidateRoster()
      setInvitee('')
      setRosterStatus(`${players?.find((player) => player.id === playerId)?.handle ?? 'Player'} invited to ${team.name}.`)
      setRosterError('')
    },
    onError: (caught: Error) => {
      setRosterError(`Unable to invite: ${caught.message}`)
      setRosterStatus('')
    },
  })
  const remove = useMutation({
    mutationFn: (playerId: string) => repository.removeTeamMember(team.id, playerId),
    onSuccess: (_team, playerId) => {
      invalidateRoster()
      setRosterStatus(`${players?.find((player) => player.id === playerId)?.handle ?? 'Player'} removed from ${team.name}.`)
      setRosterError('')
    },
    onError: (caught: Error) => {
      setRosterError(`Unable to remove: ${caught.message}`)
      setRosterStatus('')
    },
  })
  const transfer = useMutation({
    mutationFn: (playerId: string) => repository.transferCaptaincy(team.id, playerId),
    onSuccess: (_team, playerId) => {
      invalidateRoster()
      setTransferTo('')
      setRosterStatus(`${players?.find((player) => player.id === playerId)?.handle ?? 'Player'} is now captain of ${team.name}.`)
      setRosterError('')
    },
    onError: (caught: Error) => {
      setRosterError(`Unable to transfer captaincy: ${caught.message}`)
      setRosterStatus('')
    },
  })

  const requestTransfer = () => {
    if (!transferTo) return
    const handle = players?.find((player) => player.id === transferTo)?.handle ?? transferTo
    if (!window.confirm(`Transfer captaincy of ${team.name} to ${handle}?`)) return
    transfer.mutate(transferTo)
  }

  return (
    <Panel data-team-id={team.id} className="h-full p-5">
      <div className="flex items-start gap-4">
        <span className="numeric grid h-12 w-12 shrink-0 place-items-center rounded-r4 border border-line bg-elevated font-display text-sm font-semibold text-text">
          {team.tag.slice(0, 3)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="truncate font-display text-base font-bold text-text">{team.name}</h3>
            {team.captainId === viewerId && <Crown className="h-4 w-4 shrink-0 text-muted" />}
          </div>
          <p className="mt-0.5 text-xs text-muted">{gameById[team.gameId]?.shortName} · {team.region}</p>
          <div className="mt-2 flex gap-2">
            <Badge tone="neutral">{team.memberIds.length} members</Badge>
            {team.captainId === viewerId && <Badge tone="neutral">Captain</Badge>}
          </div>
        </div>
      </div>
      <div className="mt-5">
        <div className="mb-2 flex justify-between text-xs">
          <span className="text-muted">{team.wins}W · {team.losses}L</span>
          <span className="font-display font-bold text-text">{formatNumber(team.rankPoints)} RP</span>
        </div>
        <ProgressBar value={team.rankPoints} max={8000} label="Rank points" />
      </div>
      <div className="mt-4 border-t border-line pt-3">
        <p className="mb-1.5 text-xs font-medium text-muted">Team statistics</p>
        {statsLoading ? (
          <p role="status" className="text-xs text-muted">Loading team stats…</p>
        ) : statsError || !stats ? (
          <p className="text-xs text-danger">Team stats unavailable</p>
        ) : stats.matchesPlayed === 0 && stats.tournamentsEntered === 0 ? (
          <p className="text-xs text-muted">No recorded stats yet</p>
        ) : (
          <p className="numeric text-xs text-text">
            {stats.matchesPlayed} matches · {stats.wins}W · {stats.losses}L · {stats.tournamentsEntered} tournaments
          </p>
        )}
      </div>
      <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
        <div className="flex -space-x-2">
          {members.slice(0, 4).map((member) => (
            <div key={member.id} className="rounded-full ring-2 ring-canvas">
              <Avatar name={member.handle} avatarUrl={member.avatarUrl} gradient={member.avatarGradient} size="xs" />
            </div>
          ))}
        </div>
        <span className="text-[10px] text-muted">Since {formatDate(team.createdAt, { year: undefined })}</span>
      </div>
      {isCaptain && (
        <div className="mt-4 border-t border-line pt-4">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-3 rounded-r4 text-left text-xs font-semibold text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            aria-expanded={managing}
            aria-controls={`${team.id}-roster`}
            onClick={() => setManaging((open) => !open)}
          >
            Manage roster
            <span aria-hidden="true">{managing ? '−' : '+'}</span>
          </button>
          {managing && (
            <div id={`${team.id}-roster`} className="mt-4 space-y-4">
              <div className="flex flex-wrap items-end gap-2">
                <label className="min-w-0 flex-1">
                  <span className="mb-1.5 block text-xs font-medium text-muted">Invite player</span>
                  <select className="field rounded-r4 focus-visible:ring-2 focus-visible:ring-accent" value={invitee} onChange={(event) => setInvitee(event.target.value)}>
                    <option value="">Select a player</option>
                    {candidates.map((player) => (
                      <option key={player.id} value={player.id}>{player.handle}</option>
                    ))}
                  </select>
                </label>
                <Button size="sm" disabled={!invitee} loading={invite.isPending} onClick={() => invitee && invite.mutate(invitee)}>Invite</Button>
              </div>
              <div>
                <p className="mb-2 text-xs font-medium text-muted">Members</p>
                <ul className="space-y-2">
                  {members.map((member) => (
                    <li key={member.id} className="data-row flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="text-xs text-text">{member.handle}</span>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={member.id === team.captainId}
                        onClick={() => remove.mutate(member.id)}
                      >
                        Remove {member.handle}
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <label className="min-w-0 flex-1">
                  <span className="mb-1.5 block text-xs font-medium text-muted">Transfer captaincy to</span>
                  <select className="field rounded-r4 focus-visible:ring-2 focus-visible:ring-accent" value={transferTo} onChange={(event) => setTransferTo(event.target.value)}>
                    <option value="">Select a member</option>
                    {members.filter((member) => member.id !== team.captainId).map((member) => (
                      <option key={member.id} value={member.id}>{member.handle}</option>
                    ))}
                  </select>
                </label>
                <Button size="sm" variant="secondary" disabled={!transferTo} loading={transfer.isPending} onClick={requestTransfer}>
                  Transfer captaincy
                </Button>
              </div>
              <p
                role="status"
                aria-live="polite"
                className={cn(
                  'text-xs',
                  (rosterError || rosterStatus) && 'data-row',
                  rosterError ? 'text-ember' : 'text-[color:var(--status-live)]',
                )}
              >
                {rosterError || rosterStatus}
              </p>
            </div>
          )}
        </div>
      )}
    </Panel>
  )
}
