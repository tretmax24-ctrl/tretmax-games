import { Link, useLocation } from 'react-router-dom'
import { AlertTriangle, RefreshCw, ShieldAlert } from 'lucide-react'
import { isSupabaseMode } from '@/data'
import { useAccess } from '@/lib/access'
import { hasPermission } from '@/lib/rbac'
import { useAuth } from '@/store/useAuth'
import { Button, EmptyState } from '@/components/ui/primitives'

/**
 * In mock mode this is a demo guard: the role flag lives in localStorage and
 * can be changed by anyone. In Supabase mode the role comes from `user_roles`
 * via RLS, so there is deliberately no client-side bypass.
 */
export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { playerId, loading, initialized, initialize, signInAsDemoAdmin } = useAuth()
  const access = useAccess()
  const location = useLocation()
  const canAdmin = hasPermission(access, 'admin.view')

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
          description={
            isSupabaseMode
              ? 'Sign in with an account that has admin access to open the command center.'
              : 'The command center preview requires a local demo session. Sign in first, then switch to the demo admin role.'
          }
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
          title={isSupabaseMode ? 'Admin access required' : 'Demo admin role required'}
          description={
            isSupabaseMode
              ? 'Your account does not have an admin role. Permissions are checked by the server.'
              : 'This is a local preview of the command center. Enable the demo role to explore it — no real permissions are granted.'
          }
          icon={<ShieldAlert className="h-6 w-6" />}
          action={
            !isSupabaseMode ? <Button onClick={() => void signInAsDemoAdmin()}>Enable demo admin role</Button> : undefined
          }
        />
      </div>
    )
  }

  return <>{children}</>
}
