import { Link, useLocation } from 'react-router-dom'
import { AlertTriangle, RefreshCw, ShieldAlert } from 'lucide-react'
import { isSupabaseMode } from '@/data'
import { useAccess } from '@/lib/access'
import { hasPermission } from '@/lib/rbac'
import { useAuth } from '@/store/useAuth'
import { Button, EmptyState } from '@/components/ui/primitives'

/** Admin access is derived from the account role and repository assignments. */
export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { playerId, loading, initialized, initialize } = useAuth()
  const access = useAccess()
  const location = useLocation()
  const canAdmin = hasPermission(access, 'admin.view')

  if (access.loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center text-sm text-white/50" role="status">
        Checking your access…
      </div>
    )
  }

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
          description="We could not reach Supabase to verify your session. Check your connection and try again."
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
          description="Sign in with an account that has operations access to open the Admin dashboard."
          action={
            <Link to="/auth" state={{ from: location.pathname }}>
              <Button><ShieldAlert className="h-4 w-4" /> Sign in</Button>
            </Link>
          }
        />
      </div>
    )
  }

  if (!canAdmin) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24">
        <EmptyState
          title="Operations access required"
          description="Your account does not have an admin or staff assignment. Local sessions reset to player after sign-out, and Supabase roles are server-assigned; there is no escalation path in the app."
          icon={<ShieldAlert className="h-6 w-6" />}
        />
      </div>
    )
  }

  return <>{children}</>
}
