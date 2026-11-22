import { useQuery } from '@tanstack/react-query'
import { Megaphone } from 'lucide-react'
import { repository } from '@/data'
import { queryKeys } from '@/lib/query'
import { formatDateTime } from '@/lib/utils'
import { AdminPanel, DemoNote } from '@/components/admin/AdminPrimitives'
import { Badge, EmptyState } from '@/components/ui/primitives'

/** Read-only view of published announcements; authoring is a later slice. */
export function ContentScreen() {
  const { data: notifications } = useQuery({
    queryKey: queryKeys.notifications,
    queryFn: repository.getNotifications,
  })

  return (
    <div className="space-y-6" data-admin-screen="content">
      <DemoNote>
        Publishing tools are deferred. This screen lists notifications already visible to players so staff can review
        what has been communicated.
      </DemoNote>
      <AdminPanel
        title="Announcements"
        subtitle="Notifications delivered to registered players"
        action={<Megaphone aria-hidden="true" className="h-4 w-4 text-white/40" />}
      >
        {(notifications ?? []).length === 0 ? (
          <EmptyState title="No announcements yet" description="Published notices will appear here." />
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {notifications?.map((item) => (
              <div key={item.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    <Badge tone="violet">{item.type}</Badge>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-white/55">{item.body}</p>
                </div>
                <p className="shrink-0 text-[10px] text-white/35">{formatDateTime(item.createdAt)}</p>
              </div>
            ))}
          </div>
        )}
      </AdminPanel>
    </div>
  )
}
