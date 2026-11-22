import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Award, Check, Edit3, Gamepad2, MapPin, Save, ShieldCheck, Trophy, X } from 'lucide-react'
import { isSupabaseMode, repository } from '@/data'
import { gameById } from '@/data/fixtures/games'
import { useAccess } from '@/lib/access'
import { permissionsForContext, primaryRole, roleMeta } from '@/lib/rbac'
import { queryKeys } from '@/lib/query'
import { rankTier } from '@/lib/ranking'
import { cn, formatCurrency, formatDate, formatNumber } from '@/lib/utils'
import { useAuth } from '@/store/useAuth'
import { Avatar, Badge, Button, CardSkeleton, Progress, StatTile } from '@/components/ui/primitives'
import { PageTransition, Reveal, Stagger, StaggerItem } from '@/components/motion/Motion'
import type { Player } from '@/types'

export function ProfilePage() {
  const { playerId, email, updateHandle } = useAuth()
  const access = useAccess()
  const category = primaryRole(access)
  const role = roleMeta[category]
  const permissions = permissionsForContext(access)
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<Partial<Player>>({})
  const [saved, setSaved] = useState(false)

  const { data: player, isLoading } = useQuery({ queryKey: queryKeys.player(playerId!), queryFn: () => repository.getPlayer(playerId!) })
  const { data: tournaments } = useQuery({ queryKey: queryKeys.tournaments({}), queryFn: () => repository.getTournaments() })

  const update = useMutation({
    mutationFn: () => repository.updatePlayer(playerId!, form),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.player(playerId!) })
      queryClient.invalidateQueries({ queryKey: queryKeys.players })
      queryClient.invalidateQueries({ queryKey: queryKeys.leaderboards('') })
      if (updated.handle) updateHandle(updated.handle)
      setEditing(false)
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    },
  })

  if (isLoading || !player) return <div className="mx-auto max-w-7xl px-4 py-16"><CardSkeleton /></div>

  const tier = rankTier(player.stats.rankPoints)
  const history = tournaments?.filter((event) => event.status === 'completed' || event.registeredPlayerIds.includes(playerId!)) ?? []

  const openEditor = () => {
    setForm({ handle: player.handle, displayName: player.displayName, bio: player.bio, city: player.city })
    setEditing(true)
  }

  return (
    <PageTransition>
      {/* Cover */}
      <section className="relative h-52 overflow-hidden border-b border-white/[0.08]">
        <div className="absolute inset-0 bg-[linear-gradient(120deg,#C6FF4A,#35E0FF,#8B5CF6)] opacity-25" />
        <div className="absolute inset-0 [background-image:linear-gradient(rgba(255,255,255,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.05)_1px,transparent_1px)] [background-size:32px_32px]" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-transparent to-transparent" />
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Identity */}
        <div className="relative -mt-20 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-end gap-5">
            <div className="rounded-full ring-4 ring-ink-950">
              <Avatar name={player.handle} gradient={player.avatarGradient} size="xl" />
            </div>
            <div className="pb-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-3xl font-bold text-white">@{player.handle}</h1>
                {player.verified && <ShieldCheck className="h-5 w-5 text-aqua" />}
                {saved && <span className="flex items-center gap-1 text-xs text-volt"><Check className="h-3.5 w-3.5" /> Saved</span>}
              </div>
              <p className="mt-1 text-sm text-white/45">{player.displayName}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge tone="violet">{tier.label}</Badge>
                <span className="flex items-center gap-1 text-xs text-white/45"><MapPin className="h-3 w-3" />{player.city}, {player.country}</span>
                <span className="text-xs text-white/35">Joined {formatDate(player.joinedAt)}</span>
              </div>
            </div>
          </div>
          <Button variant="ghost" onClick={openEditor} className="mb-2">
            <Edit3 className="h-4 w-4" />
            Edit profile
          </Button>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-10">
            <div>
              <p className="max-w-2xl text-sm leading-relaxed text-white/55">{player.bio}</p>
            </div>

            <Stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Rank points', value: formatNumber(player.stats.rankPoints), gradient: 'var(--aurora)' },
                { label: 'Win rate', value: `${player.stats.winRate}%`, gradient: 'linear-gradient(90deg,#35E0FF,#8B5CF6)' },
                { label: 'Tournaments', value: player.stats.tournaments, gradient: 'linear-gradient(90deg,#FF5E3A,#FF2E7E)' },
                { label: 'Earnings', value: formatCurrency(player.stats.earnings), gradient: 'linear-gradient(90deg,#C6FF4A,#22C55E)' },
              ].map((tile) => (
                <StaggerItem key={tile.label}><StatTile {...tile} /></StaggerItem>
              ))}
            </Stagger>

            {/* Game IDs */}
            <div>
              <h2 className="mb-4 font-display text-xl font-bold text-white">Game identities</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {player.gameIds.map((gameId) => {
                  const game = gameById[gameId.gameId]
                  return (
                    <div key={gameId.gameId} className="glass-gradient flex items-center gap-4 p-4">
                      <span className="grid h-11 w-11 place-items-center rounded-xl" style={{ background: game?.gradient }}>
                        <Gamepad2 className="h-5 w-5 text-white" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-wider text-white/40">{game?.playerIdLabel ?? 'Player ID'}</p>
                        <p className="truncate font-display text-sm font-semibold text-white">{gameId.identifier}</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Achievements */}
            <div>
              <h2 className="mb-4 flex items-center gap-2 font-display text-xl font-bold text-white">
                <Award className="h-5 w-5 text-volt" />
                Achievements
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {player.achievements.map((achievement) => {
                  const tone = {
                    common: 'text-white/50',
                    rare: 'text-aqua',
                    epic: 'text-violet',
                    legendary: 'text-magenta',
                  }[achievement.rarity]
                  return (
                    <div key={achievement.id} className="glass-gradient flex items-center gap-4 p-4">
                      <span className={cn('grid h-11 w-11 place-items-center rounded-xl bg-white/5', tone)}>
                        <Trophy className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="font-display text-sm font-bold text-white">{achievement.title}</p>
                          <Badge tone={achievement.rarity === 'legendary' ? 'magenta' : achievement.rarity === 'epic' ? 'violet' : 'neutral'}>
                            {achievement.rarity}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-white/45">{achievement.description}</p>
                      </div>
                      {achievement.unlockedAt && <Check className="h-4 w-4 shrink-0 text-volt" />}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* History */}
            <div>
              <h2 className="mb-4 font-display text-xl font-bold text-white">Tournament history</h2>
              <div className="glass-gradient divide-y divide-white/[0.06] overflow-hidden">
                {history.length ? history.map((event) => (
                  <Link key={event.id} to={`/tournaments/${event.id}`} className="flex items-center gap-4 p-4 transition hover:bg-white/[0.03]">
                    <span className="h-10 w-1 rounded-full" style={{ background: event.gradient }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white">{event.title}</p>
                      <p className="mt-0.5 text-xs text-white/40">{gameById[event.gameId]?.name} · {formatDate(event.startDate)}</p>
                    </div>
                    <Badge tone={event.status === 'completed' ? 'neutral' : 'volt'}>{event.status}</Badge>
                  </Link>
                )) : (
                  <p className="p-6 text-center text-sm text-white/45">No tournament history yet.</p>
                )}
              </div>
            </div>
          </div>

          <aside className="space-y-6">
            <div className="glass-gradient p-6" data-role-panel>
              <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
                <ShieldCheck className="h-4 w-4 text-violet" aria-hidden="true" />
                Access & permissions
              </h3>
              <div className="mt-4 space-y-3 text-xs text-white/50">
                <div className="flex items-center justify-between gap-3">
                  <span>Role</span>
                  <Badge tone={role.tone} dot>{role.label}</Badge>
                </div>
                <div className="flex justify-between"><span>Access level</span><span className="text-white/80">{role.accessLevel}</span></div>
              </div>
              <p className="mt-4 text-[10px] font-bold uppercase tracking-wider text-white/40">Permissions</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {permissions.map((permission) => (
                  <Badge key={permission} tone="neutral">{permission}</Badge>
                ))}
              </div>
              <p className="mt-4 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-[11px] leading-relaxed text-white/45">
                {isSupabaseMode
                  ? 'Permissions are enforced by Postgres/RLS and staff assignments scoped to tournaments.'
                  : 'Mock role preview only — switch roles from the account menu to see how access changes.'}
              </p>
            </div>

            <div className="glass-gradient p-6">
              <h3 className="font-display text-base font-bold text-white">Rank progression</h3>
              <p className="mt-1 text-xs text-white/40">Current tier: <span style={{ color: tier.color }}>{tier.label}</span></p>
              <div className="mt-5">
                <div className="mb-2 flex justify-between text-xs text-white/45">
                  <span>{formatNumber(player.stats.rankPoints)} RP</span>
                  <span>{formatNumber(tier.next)} RP</span>
                </div>
                <Progress value={((player.stats.rankPoints - tier.floor) / (tier.next - tier.floor)) * 100} gradient={`linear-gradient(90deg, ${tier.color}, #35E0FF)`} />
              </div>
              <div className="mt-6 space-y-3 border-t border-white/[0.08] pt-5">
                <div className="flex justify-between text-xs"><span className="text-white/45">Wins</span><span className="font-display font-bold text-volt">{player.stats.wins}</span></div>
                <div className="flex justify-between text-xs"><span className="text-white/45">Losses</span><span className="font-display font-bold text-ember">{player.stats.losses}</span></div>
                <div className="flex justify-between text-xs"><span className="text-white/45">Win rate</span><span className="font-display font-bold text-white">{player.stats.winRate}%</span></div>
              </div>
            </div>

            <Reveal>
              <div className="glass-gradient p-6">
                <h3 className="font-display text-base font-bold text-white">Account & privacy</h3>
                <div className="mt-4 space-y-3 text-xs text-white/50">
                  <div className="flex items-center justify-between"><span>Email</span><span className="text-white/80">{email ?? '—'}</span></div>
                  <div className="flex items-center justify-between"><span>Profile visibility</span><span className="text-white/80">Public</span></div>
                  <div className="flex items-center justify-between"><span>Account status</span><span className="text-volt">Active</span></div>
                </div>
                <p className="mt-5 rounded-xl border border-ember/20 bg-ember/[0.06] p-3 text-[11px] leading-relaxed text-white/45">
                  Privacy controls are displayed for demonstration. Server-backed settings arrive with the Supabase integration.
                </p>
              </div>
            </Reveal>
          </aside>
        </div>
      </section>

      {/* Edit modal */}
      {editing && (
          <div className="fixed inset-0 z-[80] grid place-items-center p-4">
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setEditing(false)} />
            <div className="glass-gradient relative w-full max-w-lg p-6">
              <div className="mb-6 flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-white">Edit profile</h2>
                <button onClick={() => setEditing(false)} className="text-white/40 hover:text-white"><X className="h-5 w-5" /></button>
              </div>
              <div className="space-y-4">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-white/55">Handle</span>
                  <input className="field" value={form.handle ?? ''} onChange={(event) => setForm({ ...form, handle: event.target.value })} />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-white/55">Display name</span>
                  <input className="field" value={form.displayName ?? ''} onChange={(event) => setForm({ ...form, displayName: event.target.value })} />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-white/55">City</span>
                  <input className="field" value={form.city ?? ''} onChange={(event) => setForm({ ...form, city: event.target.value })} />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-white/55">Bio</span>
                  <textarea className="field min-h-24 resize-none" value={form.bio ?? ''} onChange={(event) => setForm({ ...form, bio: event.target.value })} />
                </label>
              </div>
              <div className="mt-6 flex gap-3">
                <Button className="flex-1" loading={update.isPending} onClick={() => update.mutate()}><Save className="h-4 w-4" /> Save changes</Button>
                <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
              </div>
              {update.isError && <p className="mt-3 text-xs text-ember">{(update.error as Error).message}</p>}
            </div>
          </div>
      )}
    </PageTransition>
  )
}
