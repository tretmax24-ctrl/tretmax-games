import { Link, useLocation } from 'react-router-dom'
import { AlertTriangle, LockKeyhole, RefreshCw } from 'lucide-react'
import { isSupabaseMode } from '@/data'
import { useAuth } from '@/store/useAuth'
import { Button, EmptyState } from '@/components/ui/primitives'

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { playerId, loading, initialized, authError, initialize } = useAuth()
  const location = useLocation()

  if (isSupabaseMode && loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center text-sm text-white/50" role="status">
        Checking your session…
      </div>
    )
  }

  if (isSupabaseMode && !initialized && !playerId) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24">
        <EmptyState
          title="Session check failed"
          description={authError ?? 'We could not reach Supabase to verify your session. Check your connection and try again.'}
          icon={<AlertTriangle className="h-6 w-6" />}
          action={<Button onClick={() => void initialize()}><RefreshCw className="h-4 w-4" /> Retry</Button>}
        />
      </div>
    )
  }

  if (!playerId) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24">
        <EmptyState
          title="Sign in to continue"
          description={
            isSupabaseMode
              ? 'This area belongs to your Supabase account. Sign in to continue.'
              : 'This area is part of your player account. Sign in to continue.'
          }
          action={
            <Link to="/auth" state={{ from: location.pathname }}>
              <Button>
                <LockKeyhole className="h-4 w-4" />
                Sign in
              </Button>
            </Link>
          }
        />
      </div>
    )
  }
  return <>{children}</>
}
