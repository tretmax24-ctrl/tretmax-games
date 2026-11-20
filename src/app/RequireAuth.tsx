import { Link, useLocation } from 'react-router-dom'
import { LockKeyhole } from 'lucide-react'
import { useAuth } from '@/store/useAuth'
import { Button, EmptyState } from '@/components/ui/primitives'

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { playerId } = useAuth()
  const location = useLocation()
  if (!playerId) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24">
        <EmptyState
          title="Sign in to continue"
          description="This area is part of your player account. Demo sign-in takes one click."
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
