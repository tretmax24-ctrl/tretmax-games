import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { Button, EmptyState } from '@/components/ui/primitives'

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-28">
      <p className="mb-4 text-center font-display text-8xl font-bold gradient-text">404</p>
      <EmptyState
        title="Off the map"
        description="The page you're looking for doesn't exist or has moved."
        icon={<Compass className="h-6 w-6" />}
        action={<Link to="/"><Button>Back to home</Button></Link>}
      />
    </div>
  )
}
