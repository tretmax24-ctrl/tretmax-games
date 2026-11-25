import { type ChangeEvent, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Award, Check, Edit3, Gamepad2, ImagePlus, MapPin, Save, ShieldCheck, Trophy, X } from 'lucide-react'
import { isSupabaseMode, repository } from '@/data'
import { gameById } from '@/data/fixtures/games'
import { useAccess } from '@/lib/access'
import { permissionsForContext, primaryRole, roleMeta } from '@/lib/rbac'
import { queryKeys } from '@/lib/query'
import { readProfilePicture } from '@/lib/profilePicture'
import { rankTier } from '@/lib/ranking'
import { cn, formatDate, formatNumber } from '@/lib/utils'
import { useAuth } from '@/store/useAuth'
import {
  Avatar,
  Badge,
  Button,
  CardSkeleton,
  DataRow,
  ErrorState,
  Panel,
  ProgressBar,
  StatusChip,
} from '@/components/ui/primitives'
import { AnimatedNumber, PageTransition } from '@/components/motion/Motion'
import { SuccessSignal } from '@/components/motion/SuccessSignal'
import type { Player } from '@/types'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
const PANEL_SURFACE = 'rounded-r5 border-line bg-panel'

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
  // undefined = unchanged, '' = remove, a data URL = the selected picture.
  const [picture, setPicture] = useState<string | undefined>(undefined)
  const [pictureBusy, setPictureBusy] = useState(false)
  const [pictureError, setPictureError] = useState('')
  const dialogRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!editing) return
    const dialog = dialogRef.current
    if (!dialog) return
    const focusable = () => Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
    ;(focusable()[0] ?? dialog).focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setEditing(false)
        return
      }
      if (event.key !== 'Tab') return
      const elements = focusable()
      if (elements.length === 0) {
        event.preventDefault()
        dialog.focus()
        return
      }
      const first = elements[0]
      const last = elements[elements.length - 1]
      const active = document.activeElement
      if (event.shiftKey && (active === first || !dialog.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      triggerRef.current?.focus()
    }
  }, [editing])

  const { data: player, isLoading, isError, refetch } = useQuery({ queryKey: queryKeys.player(playerId!), queryFn: () => repository.getPlayer(playerId!) })
  const { data: tournaments } = useQuery({ queryKey: queryKeys.tournaments({}), queryFn: () => repository.getTournaments() })

  const update = useMutation({
    mutationFn: async () => {
      const patch = { ...form }
      if (picture !== undefined) patch.avatarUrl = picture
      return repository.updatePlayer(playerId!, patch)
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.player(playerId!) })
      queryClient.invalidateQueries({ queryKey: queryKeys.players })
      queryClient.invalidateQueries({ queryKey: queryKeys.leaderboardsRoot })
      if (updated.handle) updateHandle(updated.handle)
      setEditing(false)
      setPicture(undefined)
      setPictureError('')
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    },
  })

  if (isError) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16">
        <ErrorState message="Profile could not be loaded." onRetry={() => void refetch()} />
      </div>
    )
  }

  if (isLoading || !player) return <div className="mx-auto max-w-7xl px-4 py-16"><CardSkeleton /></div>

  const tier = rankTier(player.stats.rankPoints)
  const history = tournaments?.filter((event) => event.status === 'completed' || event.registeredPlayerIds.includes(playerId!)) ?? []

  const openEditor = () => {
    setForm({ handle: player.handle, displayName: player.displayName, bio: player.bio, city: player.city })
    setPicture(undefined)
    setPictureBusy(false)
    setPictureError('')
    setEditing(true)
  }

  const choosePicture = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setPictureError('')
    setPictureBusy(true)
    try {
      setPicture(await readProfilePicture(file))
    } catch (error) {
      setPictureError(error instanceof Error ? error.message : 'Could not read that image.')
    } finally {
      setPictureBusy(false)
    }
  }

  return (
    <PageTransition>
      <section className="border-b border-line bg-canvas py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="eyebrow">Player record</p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {/* Identity */}
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-end gap-5">
            <Avatar name={player.handle} avatarUrl={player.avatarUrl} size="xl" ring />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-3xl font-semibold tracking-tight text-text">@{player.handle}</h1>
                {player.verified && <><ShieldCheck aria-hidden="true" className="h-4 w-4 text-[color:var(--status-live)]" /><StatusChip tone="success">Verified</StatusChip></>}
                {saved && <span className="flex items-center gap-2 text-xs text-[color:var(--status-live)]"><SuccessSignal label="Profile saved" className="h-4 w-4" /> Saved</span>}
              </div>
              <p className="mt-1 text-sm text-muted">{player.displayName}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <StatusChip tone="info">{tier.label}</StatusChip>
                <span className="flex items-center gap-1 text-xs text-muted"><MapPin className="h-3 w-3" />{player.city}, {player.country}</span>
                <span className="text-xs text-muted">Joined {formatDate(player.joinedAt)}</span>
              </div>
            </div>
          </div>
          <Button
            variant="ghost"
            onClick={(event) => {
              triggerRef.current = event.currentTarget
              openEditor()
            }}
            className="mb-2"
          >
            <Edit3 className="h-4 w-4" />
            Edit profile
          </Button>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-10">
            <div>
              <p className="max-w-2xl text-sm leading-relaxed text-muted">{player.bio}</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Rank points', value: player.stats.rankPoints },
                { label: 'Win rate', value: player.stats.winRate, suffix: '%' },
                { label: 'Tournaments', value: player.stats.tournaments },
                { label: 'Earnings', value: player.stats.earnings, prefix: 'UGX ' },
              ].map((tile) => (
                <Panel tight key={tile.label} className="rounded-r4 border-line bg-surface">
                  <p className="text-xs font-medium text-muted">{tile.label}</p>
                  <p className="mt-3 font-display text-2xl font-semibold text-text">
                    {tile.prefix}<AnimatedNumber value={tile.value} suffix={tile.suffix} />
                  </p>
                </Panel>
              ))}
            </div>

            {/* Game IDs */}
            <div>
              <h2 className="mb-4 font-display text-xl font-bold text-text">
                Game identities
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {player.gameIds.map((gameId) => {
                  const game = gameById[gameId.gameId]
                  return (
                    <Panel tight key={gameId.gameId} className="flex items-center gap-4">
                      <span className="grid h-10 w-10 place-items-center rounded-r4 border border-line bg-elevated text-muted">
                        <Gamepad2 className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs text-muted">{game?.playerIdLabel ?? 'Player ID'}</p>
                        <p className="numeric truncate text-sm font-semibold text-text">{gameId.identifier}</p>
                      </div>
                    </Panel>
                  )
                })}
              </div>
            </div>

            {/* Achievements */}
            <div>
              <h2 className="mb-4 flex items-center gap-2 font-display text-xl font-bold text-text">
                <Award className="h-5 w-5 text-volt" />
                Achievements
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {player.achievements.map((achievement) => {
                  const tone = {
                    common: 'text-muted',
                    rare: 'text-aqua',
                    epic: 'text-violet',
                    legendary: 'text-magenta',
                  }[achievement.rarity]
                  return (
                    <Panel tight key={achievement.id} className="flex items-center gap-4">
                      <span className={cn(
                        'grid h-10 w-10 place-items-center rounded-r4',
                        'border border-line bg-elevated', tone,
                      )}>
                        <Trophy className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="font-display text-sm font-bold text-text">
                            {achievement.title}
                          </p>
                          <Badge tone={achievement.rarity === 'legendary' ? 'magenta' : achievement.rarity === 'epic' ? 'violet' : 'neutral'}>
                            {achievement.rarity}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted">
                          {achievement.description}
                        </p>
                      </div>
                      {achievement.unlockedAt && <Check className="h-4 w-4 shrink-0 text-[color:var(--status-live)]" />}
                    </Panel>
                  )
                })}
              </div>
            </div>

            {/* History */}
            <div>
              <h2 className="mb-4 font-display text-xl font-bold text-text">
                Tournament history
              </h2>
              <Panel className={PANEL_SURFACE}>
                {history.length ? history.map((event) => (
                  <Link key={event.id} to={`/tournaments/${event.id}`} className="block">
                    <DataRow
                      label={<span className="truncate text-sm font-semibold text-text">{event.title}</span>}
                      meta={<span className="text-[11px] text-muted">{formatDate(event.startDate)}</span>}
                    >
                      <span className="truncate text-xs text-muted">{gameById[event.gameId]?.name}</span>
                    </DataRow>
                  </Link>
                )) : (
                  <p className="px-1 py-6 text-center text-sm text-muted">No tournament history yet.</p>
                )}
              </Panel>
            </div>
          </div>

          <aside className="space-y-6">
            <Panel data-role-panel className={`${PANEL_SURFACE} p-5`}>
              <div className="mb-4 flex items-center gap-2 border-b border-line pb-4">
                <ShieldCheck className="h-4 w-4 text-muted" aria-hidden="true" />
                <h3 className="font-display text-base font-semibold text-text">Access & permissions</h3>
              </div>
              <DataRow label="Role"><Badge tone={role.tone} dot>{role.label}</Badge></DataRow>
              <DataRow label="Access level" value={<span className="text-sm text-text">{role.accessLevel}</span>} />
              <div className="border-t border-line px-4 py-3">
                <p className="mb-2 text-xs text-muted">Permissions</p>
                <div className="flex flex-wrap gap-1.5">
                  {permissions.map((permission) => (
                    <Badge key={permission} tone="neutral">{permission}</Badge>
                  ))}
                </div>
              </div>
              <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-muted">
                {isSupabaseMode
                  ? 'Permissions are enforced by Postgres/RLS and staff assignments scoped to tournaments.'
                  : 'Permissions come from your account role and local staff or team assignments.'}
              </p>
            </Panel>

            <Panel className={`${PANEL_SURFACE} p-5`}>
              <h3 className="font-display text-base font-semibold text-text">
                Rank progression
              </h3>
              <p className="mt-1 text-xs text-muted">Current tier: {tier.label}</p>
              <div className="mt-5">
                <ProgressBar
                  value={((player.stats.rankPoints - tier.floor) / (tier.next - tier.floor)) * 100}
                  label={`${formatNumber(player.stats.rankPoints)} / ${formatNumber(tier.next)} RP`}
                  tone="info"
                />
              </div>
              <div className="mt-5 border-t border-line pt-2">
                <DataRow label="Wins" value={<span className="numeric font-semibold text-[color:var(--status-live)]">{player.stats.wins}</span>} />
                <DataRow label="Losses" value={<span className="numeric font-semibold text-[color:var(--status-blocked)]">{player.stats.losses}</span>} />
                <DataRow label="Win rate" value={<span className="numeric font-semibold text-text">{player.stats.winRate}%</span>} />
              </div>
            </Panel>

            <Panel className={`${PANEL_SURFACE} p-5`}>
              <h3 className="mb-4 border-b border-line pb-4 font-display text-base font-semibold text-text">
                Account
              </h3>
              <DataRow label="Email" value={<span className="text-sm text-text">{email ?? '—'}</span>} />
              <DataRow label="Account status" value={<StatusChip tone="success">Active</StatusChip>} />
              <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-muted">
                {isSupabaseMode
                  ? 'Handle, display name, city and bio are stored with your player record. Profile pictures stay on this device.'
                  : 'Handle, display name, city, bio and profile pictures are stored in this local workspace.'}
              </p>
            </Panel>
          </aside>
        </div>
      </section>

      {/* Edit modal */}
      {editing && (
          <div className="fixed inset-0 z-[80] grid place-items-center p-4">
            <div
              className="absolute inset-0 bg-canvas/80"
              onClick={() => setEditing(false)}
            />
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-profile-title"
              tabIndex={-1}
              className={cn(
                'panel relative max-h-[90vh] w-full max-w-lg overflow-y-auto p-6',
                'rounded-r5 border-line bg-panel',
              )}
            >
              <div className="mb-6 flex items-center justify-between">
                <h2 id="edit-profile-title" className="font-display text-xl font-bold text-text">
                  Edit profile
                </h2>
                <button
                  type="button"
                  aria-label="Close edit profile"
                  onClick={() => setEditing(false)}
                  className={cn('rounded-r4 p-1 text-muted hover:text-text', FOCUS_RING)}
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <div className="space-y-4">
                <div data-profile-picture-editor>
                  <span className="mb-1.5 block text-xs font-medium text-muted">Profile picture</span>
                  <div className="flex items-center gap-4">
                    <Avatar
                      name={player.handle}
                      avatarUrl={picture === '' ? undefined : (picture ?? player.avatarUrl)}
                      size="lg"
                    />
                    <div className="min-w-0 flex-1">
                      <input
                        id="profile-picture-input"
                        aria-label="Profile picture"
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="sr-only"
                        onChange={choosePicture}
                      />
                      <label
                        htmlFor="profile-picture-input"
                        className="inline-flex cursor-pointer items-center gap-2 rounded-r4 border border-line bg-elevated px-3 py-2 text-xs font-semibold text-text transition-opacity hover:opacity-80"
                      >
                        <ImagePlus className="h-4 w-4" aria-hidden="true" />
                        Choose image
                      </label>
                      <p className="mt-2 text-[11px] leading-relaxed text-muted">
                        JPG, PNG, WebP or GIF up to 8 MB. Cropped to a square JPEG and kept on this device.
                      </p>
                      {(picture || player.avatarUrl) && (
                        <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => setPicture('')}>
                          Remove picture
                        </Button>
                      )}
                    </div>
                  </div>
                  {pictureError && <p role="alert" className="mt-2 text-xs text-danger">{pictureError}</p>}
                </div>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-muted">Handle</span>
                  <input className="field rounded-r4 border-line" value={form.handle ?? ''} onChange={(event) => setForm({ ...form, handle: event.target.value })} />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-muted">Display name</span>
                  <input className="field rounded-r4 border-line" value={form.displayName ?? ''} onChange={(event) => setForm({ ...form, displayName: event.target.value })} />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-muted">City</span>
                  <input className="field rounded-r4 border-line" value={form.city ?? ''} onChange={(event) => setForm({ ...form, city: event.target.value })} />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-muted">Bio</span>
                  <textarea className="field min-h-24 resize-none rounded-r4 border-line" value={form.bio ?? ''} onChange={(event) => setForm({ ...form, bio: event.target.value })} />
                </label>
              </div>
              <div className="mt-6 flex gap-3">
                <Button className="flex-1" loading={update.isPending} disabled={pictureBusy} onClick={() => update.mutate()}><Save className="h-4 w-4" /> Save changes</Button>
                <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
              </div>
              {update.isError && <p className="mt-3 text-xs text-ember">{(update.error as Error).message}</p>}
            </div>
          </div>
      )}
    </PageTransition>
  )
}
