import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Gamepad2, Link2, ShieldCheck, Trash2 } from 'lucide-react'
import { isSupabaseMode, repository } from '@/data'
import { gameById } from '@/data/fixtures/games'
import {
  changeEmail,
  changePassword,
  signOutOtherDevices,
  supabaseAuthClient,
} from '@/lib/authAdapter'
import { queryKeys } from '@/lib/query'
import { formatDate } from '@/lib/utils'
import { useAuth } from '@/store/useAuth'
import { Badge, Button, CardSkeleton, ErrorState, Panel, StatusChip } from '@/components/ui/primitives'
import { PageTransition } from '@/components/motion/Motion'
import type { PrivacySettings, SocialLink, VerificationRequest } from '@/types'

const LOCAL_CREDENTIAL_NOTE =
  'No password is stored in the local workspace. Use Supabase mode to change credentials.'

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'

const defaultPrivacy: PrivacySettings = {
  profileVisibility: 'public',
  hideStats: false,
  hideFromSearch: false,
}

const download = (filename: string, content: string, type: string) => {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL?.(url)
}

export function SettingsPage() {
  const { playerId, email, signOut, setEmail } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [privacy, setPrivacy] = useState<PrivacySettings>(defaultPrivacy)
  const [gameIdentifiers, setGameIdentifiers] = useState<Record<string, string>>({})
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([])
  const [proofNote, setProofNote] = useState('')
  const [confirmation, setConfirmation] = useState('')

  const { data: player, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.player(playerId!),
    queryFn: () => repository.getPlayer(playerId!),
    enabled: Boolean(playerId),
  })
  const { data: requests = [] } = useQuery({
    queryKey: queryKeys.verificationRequests(),
    queryFn: () => repository.getVerificationRequests(),
    enabled: Boolean(playerId),
  })

  useEffect(() => {
    if (!player) return
    setPrivacy(player.privacy ?? defaultPrivacy)
    setGameIdentifiers(Object.fromEntries(player.gameIds.map((item) => [item.gameId, item.identifier])))
    setSocialLinks(player.socialLinks ?? [])
  }, [player])

  if (isError) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16">
        <ErrorState message="Account settings could not be loaded." onRetry={() => void refetch()} />
      </div>
    )
  }

  if (isLoading || !player) {
    return <div className="mx-auto max-w-5xl px-4 py-16"><CardSkeleton /></div>
  }

  const ownRequests = requests.filter((request) => request.playerId === playerId)
  const latest: VerificationRequest | undefined = ownRequests[0]
  const pending = latest?.status === 'pending'

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.player(playerId!) }),
      queryClient.invalidateQueries({ queryKey: ['verification-requests'] }),
    ])
  }

  const run = async (key: string, message: string, action: () => Promise<void>) => {
    setBusy(key)
    setStatus('')
    try {
      await action()
      setStatus(message)
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'That action could not be completed.')
    } finally {
      setBusy('')
    }
  }

  const savePrivacy = () => run('privacy', 'Privacy settings saved', async () => {
    await repository.updatePlayer(playerId!, { privacy })
    await refresh()
  })

  const saveIdentifiers = () => run('identifiers', 'Game IDs and social links saved', async () => {
    await repository.updatePlayer(playerId!, {
      gameIds: player.gameIds.map((item) => ({
        gameId: item.gameId,
        identifier: gameIdentifiers[item.gameId] ?? item.identifier,
      })),
      socialLinks,
    })
    await refresh()
  })

  const submitVerification = () => run('verification', 'Verification request submitted', async () => {
    await repository.submitVerificationRequest(playerId!, proofNote)
    setProofNote('')
    await refresh()
  })

  const exportData = (format: 'json' | 'csv') => run(`export-${format}`, 'Export downloaded', async () => {
    const content = await repository.exportOwnData(playerId!, format)
    download(`tretmax-my-data.${format}`, content, format === 'json' ? 'application/json' : 'text/csv')
  })

  const deleteAccount = () => {
    if (confirmation !== 'DELETE') {
      setStatus('Type DELETE to confirm before deleting your account.')
      return
    }
    if (!window.confirm('Delete your account? Your player profile will be anonymised and this device will be signed out.')) {
      setStatus('Deletion cancelled.')
      return
    }
    void run('delete', 'Account deleted', async () => {
      await repository.requestAccountDeletion(playerId!, 'DELETE')
      await signOut()
      navigate('/')
    })
  }

  return (
    <PageTransition>
      <section className="border-b border-line bg-canvas py-8">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <p className="eyebrow">Player record</p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-text">Account settings</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Manage credentials, visibility, verification and your own data in one place.
          </p>
        </div>
      </section>

      <section className="mx-auto grid max-w-5xl gap-6 px-4 py-10 sm:px-6 lg:px-8">
        <p
          role="status"
          aria-live="polite"
          className="min-h-5 rounded-r4 border border-line bg-surface px-3 py-2 text-xs font-medium text-[color:var(--status-live)]"
        >
          {status}
        </p>

        <Panel className="rounded-r5 border-line bg-panel p-5" data-settings-section="account">
          <h2 className="mb-4 border-b border-line pb-4 font-display text-lg font-semibold text-text">Account</h2>
          <p className="text-xs text-muted">Email</p>
          <p className="numeric mt-1 text-sm font-semibold text-text">{email ?? '—'}</p>
          {isSupabaseMode ? (
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">New email</span>
                <input type="email" className="field rounded-r4 border-line" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} />
              </label>
              <Button
                variant="secondary"
                loading={busy === 'email'}
                onClick={() => void run('email', 'Email update requested', async () => {
                  await changeEmail(supabaseAuthClient, newEmail)
                  setEmail(newEmail)
                })}
              >
                Change email
              </Button>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">New password</span>
                <input type="password" className="field rounded-r4 border-line" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
              </label>
              <Button
                variant="secondary"
                loading={busy === 'password'}
                onClick={() => void run('password', 'Password updated', async () => {
                  await changePassword(supabaseAuthClient, newPassword)
                  setNewPassword('')
                })}
              >
                Change password
              </Button>
              <Button
                variant="secondary"
                className="sm:col-span-2"
                loading={busy === 'devices'}
                onClick={() => void run('devices', 'Other devices signed out', () => signOutOtherDevices(supabaseAuthClient))}
              >
                Sign out other devices
              </Button>
            </div>
          ) : (
            <p className="mt-5 text-xs leading-relaxed text-muted">{LOCAL_CREDENTIAL_NOTE}</p>
          )}
        </Panel>

        <Panel className="rounded-r5 border-line bg-panel p-5" data-settings-section="privacy">
          <h2 className="mb-4 border-b border-line pb-4 font-display text-lg font-semibold text-text">Profile visibility</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted">Who can see my profile</span>
              <select
                className="field rounded-r4 border-line"
                value={privacy.profileVisibility}
                onChange={(event) => setPrivacy({ ...privacy, profileVisibility: event.target.value as PrivacySettings['profileVisibility'] })}
              >
                <option value="public">Public</option>
                <option value="friends">My teams</option>
                <option value="private">Private</option>
              </select>
            </label>
            <div className="space-y-3 self-end rounded-r4 border border-line bg-elevated p-3">
              <label className="flex items-center gap-2.5 text-xs text-text">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded-r2 border-line"
                  checked={privacy.hideStats}
                  onChange={(event) => setPrivacy({ ...privacy, hideStats: event.target.checked })}
                />
                Hide my stats
              </label>
              <label className="flex items-center gap-2.5 text-xs text-text">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded-r2 border-line"
                  checked={privacy.hideFromSearch}
                  onChange={(event) => setPrivacy({ ...privacy, hideFromSearch: event.target.checked })}
                />
                Hide me from search
              </label>
            </div>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted">
            My teams means your team mates. No separate friends graph exists in this release.
          </p>
          <Button className={`mt-4 ${FOCUS_RING}`} loading={busy === 'privacy'} onClick={() => void savePrivacy()}>
            Save privacy settings
          </Button>
        </Panel>

        <Panel className="rounded-r5 border-line bg-panel p-5" data-settings-section="identifiers">
          <h2 className="mb-4 flex items-center gap-2 border-b border-line pb-4 font-display text-lg font-semibold text-text">
            <Gamepad2 className="h-4 w-4 text-muted" aria-hidden="true" />
            Game IDs &amp; social links
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {player.gameIds.map((item) => (
              <label key={item.gameId} className="block">
                <span className="mb-1.5 block text-xs font-medium text-muted">
                  {gameById[item.gameId]?.playerIdLabel ?? 'Player ID'}
                </span>
                <input
                  className="field rounded-r4 border-line"
                  value={gameIdentifiers[item.gameId] ?? item.identifier}
                  onChange={(event) => setGameIdentifiers({ ...gameIdentifiers, [item.gameId]: event.target.value })}
                />
              </label>
            ))}
          </div>
          <div className="mt-5 space-y-3">
            {socialLinks.map((link, index) => (
              <div key={`${index}-${link.label}`} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto]">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-muted">Label</span>
                  <input
                    className="field rounded-r4 border-line"
                    value={link.label}
                    onChange={(event) => setSocialLinks(socialLinks.map((item, position) =>
                      position === index ? { ...item, label: event.target.value } : item))}
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-muted">URL</span>
                  <input
                    type="url"
                    className="field rounded-r4 border-line"
                    value={link.url}
                    onChange={(event) => setSocialLinks(socialLinks.map((item, position) =>
                      position === index ? { ...item, url: event.target.value } : item))}
                  />
                </label>
                <Button
                  variant="ghost"
                  className="self-end"
                  onClick={() => setSocialLinks(socialLinks.filter((_, position) => position !== index))}
                >
                  Remove link
                </Button>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setSocialLinks([...socialLinks, { label: '', url: '' }])}>
              <Link2 className="h-4 w-4" aria-hidden="true" />
              Add link
            </Button>
            <Button loading={busy === 'identifiers'} onClick={() => void saveIdentifiers()}>
              Save game IDs &amp; social links
            </Button>
          </div>
        </Panel>

        <Panel className="rounded-r5 border-line bg-panel p-5" data-settings-section="verification">
          <h2 className="mb-4 flex items-center gap-2 border-b border-line pb-4 font-display text-lg font-semibold text-text">
            <ShieldCheck className="h-4 w-4 text-muted" aria-hidden="true" />
            Verification
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted">Status</span>
            {latest
              ? <Badge tone={latest.status === 'approved' ? 'success' : latest.status === 'pending' ? 'warning' : 'danger'}>{latest.status}</Badge>
              : <StatusChip tone="neutral">Not submitted</StatusChip>}
            {latest?.reviewNote && <span className="text-xs text-muted">{latest.reviewNote}</span>}
          </div>
          <label className="mt-4 block">
            <span className="mb-1.5 block text-xs font-medium text-muted">Proof reference</span>
            <textarea
              className="field min-h-24 resize-none rounded-r4 border-line"
              placeholder="Text reference only — no document upload in this release"
              value={proofNote}
              onChange={(event) => setProofNote(event.target.value)}
            />
          </label>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button loading={busy === 'verification'} disabled={pending} onClick={() => void submitVerification()}>
              Submit verification request
            </Button>
            {pending && <span className="text-xs text-warning">A verification request is already pending</span>}
            {latest?.submittedAt && <span className="text-xs text-muted">Submitted {formatDate(latest.submittedAt)}</span>}
          </div>
        </Panel>

        <Panel className="rounded-r5 border-line bg-panel p-5" data-settings-section="data-rights">
          <h2 className="mb-4 border-b border-line pb-4 font-display text-lg font-semibold text-text">Data rights</h2>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" loading={busy === 'export-json'} onClick={() => void exportData('json')}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Export my data (JSON)
            </Button>
            <Button variant="secondary" loading={busy === 'export-csv'} onClick={() => void exportData('csv')}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Export my data (CSV)
            </Button>
          </div>
          <div className="mt-6 border-t border-line pt-5">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted">Type DELETE to confirm</span>
              <input className="field max-w-xs rounded-r4 border-line" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
            </label>
            <Button
              variant="danger"
              className={`mt-3 ${FOCUS_RING}`}
              loading={busy === 'delete'}
              disabled={confirmation !== 'DELETE'}
              onClick={deleteAccount}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Delete my account
            </Button>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Deletion anonymises your player record and clears game IDs. The local workspace also removes memberships and registrations. The auth user row is retained; this is a soft delete, not a hard account removal.
            </p>
          </div>
        </Panel>
      </section>
    </PageTransition>
  )
}
