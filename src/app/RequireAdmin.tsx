import { Link, useLocation } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { useAuth } from '@/store/useAuth'
import { Button, EmptyState } from '@/components/ui/primitives'

/**
 * Demo guard only. The role flag lives in localStorage and can be changed by
 * anyone — it exists so the admin preview can be explored, not to protect data.
 */
export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { playerId, role, signInAsDemoAdmin } = useAuth()
  const location = useLocation()

  if (!playerId) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24">
        <EmptyState
          title="Sign in to continue"
          description="The command center preview requires a local demo session. Sign in first, then switch to the demo admin role."
          action={
            <Link to="/auth" state={{ from: location.pathname }}>
              <Button><ShieldAlert className="h-4 w-4" /> Sign in</Button>
            </Link>
          }
        />
      </div>
    )
  }

  if (role !== 'admin') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24">
        <EmptyState
          title="Demo admin role required"
          description="This is a local preview of the command center. Enable the demo role to explore it — no real permissions are granted."
          icon={<ShieldAlert className="h-6 w-6" />}
          action={<Button onClick={signInAsDemoAdmin}>Enable demo admin role</Button>}
        />
      </div>
    )
  }

  return <>{children}</>
}
