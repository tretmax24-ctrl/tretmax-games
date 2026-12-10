import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { Button, EmptyState } from '@/components/ui/primitives'

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-28 text-muted">
      <p className="mb-4 text-center">
        <span className="inline-flex rounded-r4 border border-line bg-panel px-4 py-2 font-display text-4xl font-bold text-text shadow-panel">404</span>
      </p>
      <EmptyState
        title="Off the map"
        description="The page you're looking for doesn't exist or has moved."
        icon={<Compass className="h-6 w-6" />}
        action={<Link to="/"><Button>Back to home</Button></Link>}
      />
    </div>
  )
}
