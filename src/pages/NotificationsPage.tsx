import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCheck, Inbox } from 'lucide-react'
import { mockRepository } from '@/data/mockRepository'
import { queryKeys } from '@/lib/query'
import { cn, formatDateTime } from '@/lib/utils'
import { Badge, Button, CardSkeleton, EmptyState } from '@/components/ui/primitives'
import { PageTransition, Reveal } from '@/components/motion/Motion'
import type { AppNotification } from '@/types'

const icons: Record<AppNotification['type'], string> = {
  tournament: '🏆',
  registration: '✅',
  match: '🎯',
  checkin: '⏰',
  bracket: '🌳',
  result: '📊',
  team: '👥',
  announcement: '📣',
}

const tones: Record<AppNotification['type'], 'volt' | 'aqua' | 'violet' | 'ember' | 'magenta' | 'neutral'> = {
  tournament: 'violet',
  registration: 'volt',
  match: 'ember',
  checkin: 'aqua',
  bracket: 'violet',
  result: 'volt',
  team: 'aqua',
  announcement: 'magenta',
}

export function NotificationsPage() {
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const { data: notifications, isLoading } = useQuery({ queryKey: queryKeys.notifications, queryFn: mockRepository.getNotifications })

  const markAll = useMutation({
    mutationFn: mockRepository.markAllNotificationsRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.notifications }),
  })
  const markOne = useMutation({
    mutationFn: (id: string) => mockRepository.markNotificationRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.notifications }),
  })

  const visible = (notifications ?? []).filter((item) => filter === 'all' || !item.read)
  const unread = (notifications ?? []).filter((item) => !item.read).length

  return (
    <PageTransition>
      <section className="relative border-b border-white/[0.08] py-14">
        <div className="pointer-events-none absolute right-1/3 top-0 h-72 w-72 rounded-full bg-magenta/15 blur-[120px]" />
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <Badge tone="magenta" className="mb-4"><Bell className="h-3 w-3" /> Communication hub</Badge>
            <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">Notifications</h1>
            <p className="mt-3 text-sm text-white/50">Match alerts, bracket updates and platform announcements — all in one place.</p>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            {(['all', 'unread'] as const).map((option) => (
              <button
                key={option}
                onClick={() => setFilter(option)}
                className={cn(
                  'rounded-full border px-4 py-2 text-xs font-semibold capitalize transition',
                  filter === option ? 'border-volt/50 bg-volt/10 text-volt' : 'border-white/10 text-white/50 hover:text-white',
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

        {isLoading ? (
          <div className="space-y-3"><CardSkeleton /><CardSkeleton /><CardSkeleton /></div>
        ) : visible.length ? (
          <div className="space-y-3">
            {visible.map((item) => (
              <button
                key={item.id}
                onClick={() => !item.read && markOne.mutate(item.id)}
                className={cn(
                  'glass-gradient flex w-full items-start gap-4 p-5 text-left transition hover:border-volt/25',
                  !item.read && 'ring-1 ring-volt/20',
                )}
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/5 text-xl">{icons[item.type]}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-sm font-bold text-white">{item.title}</p>
                    <Badge tone={tones[item.type]}>{item.type}</Badge>
                    {!item.read && <span className="h-1.5 w-1.5 rounded-full bg-volt" />}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-white/50">{item.body}</p>
                  <p className="mt-2 text-[10px] text-white/30">{formatDateTime(item.createdAt)}</p>
                </div>
                {!item.read && <span className="mt-1 text-[10px] font-semibold text-volt">Mark read</span>}
              </button>
            ))}
          </div>
        ) : (
          <EmptyState
            title={filter === 'unread' ? "You're all caught up" : 'No notifications yet'}
            description={filter === 'unread' ? 'No unread alerts. Check back after your next match.' : 'Tournament and match updates will appear here.'}
            icon={<Inbox className="h-6 w-6" />}
          />
        )}
      </section>
    </PageTransition>
  )
}
