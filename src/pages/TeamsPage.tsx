import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Crown, Plus, Users, X } from 'lucide-react'
import { repository } from '@/data'
import { gameById, games } from '@/data/fixtures/games'
import { queryKeys } from '@/lib/query'
import { formatDate, formatNumber } from '@/lib/utils'
import { useAuth } from '@/store/useAuth'
import { Avatar, Badge, Button, CardSkeleton, EmptyState, Panel, ProgressBar } from '@/components/ui/primitives'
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

  const { data: teams, isLoading } = useQuery({ queryKey: queryKeys.teams, queryFn: repository.getTeams })
  const { data: players } = useQuery({ queryKey: queryKeys.players, queryFn: repository.getPlayers })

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

  return (
    <PageTransition>
      <section className="relative border-b border-white/[0.08] py-14">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-end md:justify-between lg:px-8">
          <div>
            <p className="eyebrow mb-4"><Users className="h-3 w-3" /> Squads</p>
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
        <h2 className="mb-5 font-display text-lg font-semibold text-text">Your teams</h2>
        {myTeams.length ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {myTeams.map((team) => <TeamCard key={team.id} team={team} players={players} viewerId={playerId!} />)}
          </div>
        ) : (
          <EmptyState title="No teams yet" description="Create a team or accept an invitation to start competing together." action={<Button onClick={() => setCreating(true)}>Create your first team</Button>} />
        )}

        <h2 className="mb-5 mt-14 font-display text-lg font-bold text-white">All teams</h2>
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
            <div className="absolute inset-0 bg-black/80" onClick={() => setCreating(false)} />
            <form
              onSubmit={submit}
              className="panel relative w-full max-w-lg p-7"
            >
              <div className="mb-6 flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-white">Create a team</h2>
                <button type="button" onClick={() => setCreating(false)} className="text-white/40 hover:text-white"><X className="h-5 w-5" /></button>
              </div>
              <div className="space-y-4">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-white/60">Team name</span>
                  <input className="field" placeholder="e.g. Phantom Squad" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
                </label>
                <div className="grid grid-cols-2 gap-4">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-white/60">Tag</span>
                    <input className="field uppercase" maxLength={5} placeholder="PHNM" value={form.tag} onChange={(event) => setForm({ ...form, tag: event.target.value })} />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-white/60">Region</span>
                    <input className="field" placeholder="Kampala" value={form.region} onChange={(event) => setForm({ ...form, region: event.target.value })} />
                  </label>
                </div>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-white/60">Main game</span>
                  <select className="field" value={form.gameId} onChange={(event) => setForm({ ...form, gameId: event.target.value as GameId })}>
                    {games.map((game) => <option key={game.id} value={game.id}>{game.name}</option>)}
                  </select>
                </label>
              </div>
              {error && <p className="mt-4 rounded-lg border border-ember/30 bg-ember/10 px-3 py-2 text-xs text-ember">{error}</p>}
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
  const members = players?.filter((player) => team.memberIds.includes(player.id)) ?? []
  return (
    <Panel className="h-full p-5">
      <div className="flex items-start gap-4">
        <span className="numeric grid h-12 w-12 shrink-0 place-items-center rounded border border-line bg-surface-raised font-display text-sm font-semibold text-accent">
          {team.tag.slice(0, 3)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="truncate font-display text-base font-bold text-white">{team.name}</h3>
            {team.captainId === viewerId && <Crown className="h-4 w-4 shrink-0 text-volt" />}
          </div>
          <p className="mt-0.5 text-xs text-white/45">{gameById[team.gameId]?.shortName} · {team.region}</p>
          <div className="mt-2 flex gap-2">
            <Badge tone="neutral">{team.memberIds.length} members</Badge>
            {team.captainId === viewerId && <Badge tone="volt">Captain</Badge>}
          </div>
        </div>
      </div>
      <div className="mt-5">
        <div className="mb-2 flex justify-between text-xs">
          <span className="text-white/40">{team.wins}W · {team.losses}L</span>
          <span className="font-display font-bold text-white">{formatNumber(team.rankPoints)} RP</span>
        </div>
        <ProgressBar value={team.rankPoints} max={8000} label="Rank points" tone="accent" />
      </div>
      <div className="mt-5 flex items-center justify-between border-t border-white/[0.08] pt-4">
        <div className="flex -space-x-2">
          {members.slice(0, 4).map((member) => (
            <div key={member.id} className="rounded-full ring-2 ring-ink-900">
              <Avatar name={member.handle} avatarUrl={member.avatarUrl} gradient={member.avatarGradient} size="xs" />
            </div>
          ))}
        </div>
        <span className="text-[10px] text-muted">Since {formatDate(team.createdAt, { year: undefined })}</span>
      </div>
    </Panel>
  )
}
