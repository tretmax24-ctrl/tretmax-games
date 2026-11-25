import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCheck, Inbox } from 'lucide-react'
import { repository } from '@/data'
import { queryKeys } from '@/lib/query'
import { reminderLabels } from '@/lib/reminders'
import { cn, formatDateTime } from '@/lib/utils'
import { Badge, Button, CardSkeleton, EmptyState, ErrorState, Panel, StatusChip } from '@/components/ui/primitives'
import { PageTransition } from '@/components/motion/Motion'
import { SuccessSignal } from '@/components/motion/SuccessSignal'
import { notificationIcons, notificationTones } from '@/components/ui/notificationIcons'
import { useAuth } from '@/store/useAuth'
import type { ReminderType } from '@/types'

const REMINDER_TYPES: ReminderType[] = [
  'checkin-opens', 'checkin-closes', 'match-start', 'registration-deadline',
]

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
const PANEL_SURFACE = 'rounded-r5 border-line bg-panel'

export function NotificationsPage() {
  const { playerId } = useAuth()
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const [confirmed, setConfirmed] = useState(false)
  const [responded, setResponded] = useState<string[]>([])
  const [pendingResponseIds, setPendingResponseIds] = useState<string[]>([])
  const [invitationStatus, setInvitationStatus] = useState('')
  const [invitationError, setInvitationError] = useState('')
  const [reminderDraft, setReminderDraft] = useState<Partial<Record<ReminderType, boolean>>>({})
  const [reminderStatus, setReminderStatus] = useState('')
  const { data: notifications, isLoading, isError, refetch } = useQuery({ queryKey: queryKeys.notifications, queryFn: repository.getNotifications })
  const { data: invitations } = useQuery({
    queryKey: queryKeys.teamInvitations,
    queryFn: () => repository.getTeamInvitations(),
    enabled: !!playerId,
  })
  const { data: reminderPreferences } = useQuery({
    queryKey: queryKeys.reminderPreferences(playerId ?? 'visitor'),
    queryFn: () => repository.getReminderPreferences(playerId!),
    enabled: Boolean(playerId),
  })

  const saveReminders = useMutation({
    mutationFn: () => Promise.all(REMINDER_TYPES.map((type) => repository.setReminderPreference(
      playerId!,
      type,
      reminderDraft[type] ?? reminderPreferences?.find((row) => row.type === type)?.enabled ?? true,
    ))),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.reminderPreferences(playerId ?? 'visitor') })
      setReminderStatus('Preferences saved')
    },
    onError: (error: Error) => setReminderStatus(`Could not save preferences: ${error.message}`),
  })

  const actionableInvitationIds = new Set(
    invitations?.filter((item) => item.status === 'pending' && item.inviteeId === playerId).map((item) => item.id) ?? [],
  )

  const respond = useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) => repository.respondToInvitation(id, accept),
    onMutate: ({ id }) => setPendingResponseIds((ids) => [...ids, id]),
    onSuccess: (invitation) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
      queryClient.invalidateQueries({ queryKey: queryKeys.teams })
      queryClient.invalidateQueries({ queryKey: queryKeys.players })
      queryClient.invalidateQueries({ queryKey: queryKeys.teamInvitations })
      setResponded((ids) => [...ids, invitation.id])
      setInvitationStatus(invitation.status === 'accepted' ? 'Invitation accepted.' : 'Invitation declined.')
      setInvitationError('')
    },
    onError: (caught: Error) => {
      // A failed response must stay retryable; only success settles the invitation.
      setInvitationError(`Unable to respond: ${caught.message}`)
      setInvitationStatus('')
    },
    onSettled: (_data, _error, { id }) => setPendingResponseIds((ids) => ids.filter((pendingId) => pendingId !== id)),
  })

  const settle = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
    setConfirmed(true)
    window.setTimeout(() => setConfirmed(false), 2500)
  }
  const markAll = useMutation({ mutationFn: repository.markAllNotificationsRead, onSuccess: settle })
  const markOne = useMutation({ mutationFn: (id: string) => repository.markNotificationRead(id), onSuccess: settle })

  const visible = (notifications ?? []).filter((item) => filter === 'all' || !item.read)
  const unread = (notifications ?? []).filter((item) => !item.read).length

  if (isError) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
        <ErrorState message="Notifications could not be loaded." onRetry={() => void refetch()} />
      </div>
    )
  }

  return (
    <PageTransition>
      <section className="border-b border-line bg-canvas py-12">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <p className="eyebrow mb-4"><Bell className="h-3 w-3" strokeWidth={1.75} /> Communication hub</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-text sm:text-4xl">Notifications</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">Match alerts, bracket updates and platform announcements — all in one place.</p>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            {(['all', 'unread'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setFilter(option)}
                aria-pressed={filter === option}
                className={cn(
                  'rounded-r4 border border-line px-3 py-2 text-xs',
                  'font-medium capitalize transition-colors', FOCUS_RING,
                  filter === option
                    ? 'bg-surface text-text'
                    : 'bg-panel text-muted hover:text-text',
                )}
              >
                {option} {option === 'unread' && unread > 0 && `(${unread})`}
              </button>
            ))}
          </div>
          <Button variant="ghost" size="sm" onClick={() => markAll.mutate()} disabled={unread === 0}>
            <CheckCheck className="h-4 w-4" /> Mark all read
          </Button>
        </div>

        {confirmed && (
          <div
            role="status"
            className={cn(
              'data-row mb-5 rounded-r4 border border-line bg-panel px-3 py-2',
              'text-xs text-[color:var(--status-live)]',
            )}
          >
            <span className="flex items-center gap-2"><SuccessSignal label="Notifications updated" className="h-4 w-4" /> Notifications updated.</span>
          </div>
        )}

        <p
          role="status"
          aria-live="polite"
          className={cn(
            'text-xs',
            (invitationError || invitationStatus) &&
              'data-row mb-5 rounded-r4 border border-line bg-surface px-3 py-2',
            invitationError ? 'text-ember' : 'text-[color:var(--status-live)]',
          )}
        >
          {invitationError || invitationStatus}
        </p>

        {Boolean(playerId) && (
          <Panel className={`${PANEL_SURFACE} mb-6 p-6`} data-reminder-preferences>
            <h2 className="font-display text-base font-semibold text-text">Reminder preferences</h2>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Local reminders fire while this tab is open. Server-side scheduling is not configured in this release.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {REMINDER_TYPES.map((type) => {
                const checked = reminderDraft[type] ?? reminderPreferences?.find((row) => row.type === type)?.enabled ?? true
                return (
                  <label key={type} htmlFor={`reminder-${type}`} className="flex items-center gap-2 text-sm text-text">
                    <input
                      id={`reminder-${type}`}
                      type="checkbox"
                      className="h-4 w-4 rounded-r2 border-line"
                      checked={checked}
                      onChange={(event) => setReminderDraft((draft) => ({ ...draft, [type]: event.target.checked }))}
                    />
                    {reminderLabels[type]}
                  </label>
                )
              })}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button
                size="sm"
                loading={saveReminders.isPending}
                onClick={() => saveReminders.mutate()}
              >
                Save preferences
              </Button>
              <p role="status" aria-live="polite" data-reminder-status className="text-xs text-muted">{reminderStatus}</p>
            </div>
          </Panel>
        )}

        {isLoading ? (
          <div className="space-y-3"><CardSkeleton /><CardSkeleton /><CardSkeleton /></div>
        ) : visible.length ? (
          <Panel className={PANEL_SURFACE}>
            {visible.map((item) => (
              <div
                key={item.id}
                data-notification-id={item.id}
                className={cn(
                  'flex flex-wrap items-start gap-4 rounded-r4 border border-line',
                  'bg-panel p-4 transition-colors hover:bg-elevated',
                  !item.read && 'border-l-2 border-l-info',
                )}
              >
                <button
                  type="button"
                  onClick={() => !item.read && markOne.mutate(item.id)}
                  className="flex min-w-0 flex-1 items-start gap-4 text-left"
                >
                  {(() => {
                    const Icon = notificationIcons[item.type]
                    return (
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-r4 border border-line bg-elevated text-muted">
                        <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </span>
                    )
                  })()}
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-semibold text-text">{item.title}</span>
                      <Badge tone={notificationTones[item.type]}>{item.type}</Badge>
                      {!item.read && <StatusChip tone="info">New</StatusChip>}
                    </span>
                    <span className="mt-1.5 block text-xs leading-relaxed text-muted">{item.body}</span>
                    <span className="numeric mt-2 block text-[10px] text-muted">{formatDateTime(item.createdAt)}</span>
                  </span>
                </button>
                {!item.read && (
                  <button
                    type="button"
                    onClick={() => markOne.mutate(item.id)}
                    className={cn(
                      'mt-1 shrink-0 rounded-r4 border border-line bg-surface',
                      'px-2 py-1 text-[10px] font-semibold text-muted', FOCUS_RING,
                    )}
                  >
                    Mark read
                  </button>
                )}
                {item.type === 'invitation' && item.invitationId &&
                  (actionableInvitationIds.has(item.invitationId) || responded.includes(item.invitationId)) && (
                  <div className="flex w-full gap-2 sm:w-auto">
                    <Button
                      size="sm"
                      disabled={responded.includes(item.invitationId)}
                      loading={pendingResponseIds.includes(item.invitationId)}
                      onClick={() => respond.mutate({ id: item.invitationId!, accept: true })}
                    >
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={responded.includes(item.invitationId)}
                      loading={pendingResponseIds.includes(item.invitationId)}
                      onClick={() => respond.mutate({ id: item.invitationId!, accept: false })}
                    >
                      Decline
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </Panel>
        ) : (
          <Panel className={`${PANEL_SURFACE} p-6`}>
            <EmptyState
              title={filter === 'unread' ? "You're all caught up" : 'No notifications yet'}
              description={filter === 'unread' ? 'No unread alerts. Check back after your next match.' : 'Tournament and match updates will appear here.'}
              icon={<Inbox className="h-6 w-6" />}
            />
          </Panel>
        )}
      </section>
    </PageTransition>
  )
}
