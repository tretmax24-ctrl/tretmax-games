import { useQuery } from '@tanstack/react-query'
import { Megaphone } from 'lucide-react'
import { repository } from '@/data'
import { queryKeys } from '@/lib/query'
import { formatDateTime } from '@/lib/utils'
import { AdminPanel, ControlNote } from '@/components/admin/AdminPrimitives'
import { Badge, EmptyState, ErrorState } from '@/components/ui/primitives'

/** Read-only view of published announcements; authoring is a later slice. */
export function ContentScreen() {
  const { data: notifications, isError, refetch } = useQuery({
    queryKey: queryKeys.notifications,
    queryFn: repository.getNotifications,
  })

  if (isError) {
    return (
      <div data-admin-screen="content">
        <ErrorState message="Announcements could not be loaded." onRetry={() => void refetch()} />
      </div>
    )
  }

  return (
    <div className="space-y-6" data-admin-screen="content">
      <ControlNote>
        <span className="font-semibold text-text">Read-only in this release</span> · This screen lists notices already visible to players.
      </ControlNote>
      <AdminPanel
        title="Announcements"
        subtitle="Notifications delivered to registered players"
        className="rounded-r5 border-line bg-panel shadow-panel"
        action={<Megaphone aria-hidden="true" className="h-4 w-4 text-muted" />}
      >
        {(notifications ?? []).length === 0 ? (
          <EmptyState title="No announcements yet" description="Published notices will appear here." />
        ) : (
          <div className="divide-y divide-line">
            {notifications?.map((item) => (
              <div key={item.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-text">{item.title}</p>
                    <Badge tone="neutral">{item.type}</Badge>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{item.body}</p>
                </div>
                <p className="shrink-0 text-[10px] text-muted">{formatDateTime(item.createdAt)}</p>
              </div>
            ))}
          </div>
        )}
      </AdminPanel>
    </div>
  )
}
