import { useQueryClient } from '@tanstack/react-query'

/** Invalidates every admin query an extracted screen writes through. */
export function useAdminInvalidate() {
  const queryClient = useQueryClient()
  return () => {
    queryClient.invalidateQueries({ queryKey: ['admin'] })
    queryClient.invalidateQueries({ queryKey: ['tournaments'] })
    queryClient.invalidateQueries({ queryKey: ['notifications'] })
    queryClient.invalidateQueries({ queryKey: ['matches'] })
    queryClient.invalidateQueries({ queryKey: ['registrations'] })
    queryClient.invalidateQueries({ queryKey: ['standing-snapshots'] })
    queryClient.invalidateQueries({ queryKey: ['standing-snapshot'] })
    queryClient.invalidateQueries({ queryKey: ['scheduling-conflicts'] })
  }
}
