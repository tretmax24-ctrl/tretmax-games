import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Check, Circle, X } from 'lucide-react'
import { repository } from '@/data'
import { queryKeys } from '@/lib/query'
import { cn } from '@/lib/utils'
import { useAuth } from '@/store/useAuth'
import { Panel } from '@/components/ui/primitives'

const DISMISS_KEY = 'tretmax:onboarding:v1'

const steps = [
  { key: 'profileCompleted', label: 'Complete your profile', href: '/profile' },
  { key: 'teamJoined', label: 'Join or create a team', href: '/teams' },
  { key: 'tournamentEntered', label: 'Register for a tournament', href: '/tournaments' },
  { key: 'checkedIn', label: 'Check in', href: '/tournaments' },
] as const

const readDismissed = (): boolean => {
  if (typeof localStorage === 'undefined') return false
  try {
    return Boolean(JSON.parse(localStorage.getItem(DISMISS_KEY) ?? '{}').dismissed)
  } catch {
    return false
  }
}

/** First-run guidance derived from repository data; dismissal is device-local. */
export function OnboardingChecklist() {
  const { playerId } = useAuth()
  const [dismissed, setDismissed] = useState(readDismissed)
  const { data: progress } = useQuery({
    queryKey: queryKeys.onboarding(playerId ?? undefined),
    queryFn: () => repository.getOnboardingProgress(playerId!),
    enabled: Boolean(playerId),
  })

  if (dismissed) return null

  const hide = () => {
    try {
      localStorage.setItem(DISMISS_KEY, JSON.stringify({ dismissed: true }))
    } catch {
      // A blocked store still hides the panel for this session.
    }
    setDismissed(true)
  }

  return (
    <Panel className="p-5" data-onboarding-checklist>
      <div className="mb-4 flex items-center justify-between gap-4 border-b border-line pb-4">
        <h2 className="font-display text-base font-semibold text-text">Get started</h2>
        <button
          type="button"
          onClick={hide}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted transition-opacity hover:text-text"
          aria-label="Hide checklist"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          Hide checklist
        </button>
      </div>
      <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step) => {
          const done = Boolean(progress?.[step.key])
          return (
            <li key={step.key} className="flex items-center gap-2.5">
              <span
                aria-label={`${step.label} ${done ? 'complete' : 'incomplete'}`}
                className={cn(
                  'grid h-6 w-6 shrink-0 place-items-center rounded-full border',
                  done ? 'border-[color:var(--status-live)] bg-[color:var(--status-live)]/10 text-[color:var(--status-live)]' : 'border-line text-muted',
                )}
              >
                {done
                  ? <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  : <Circle className="h-3 w-3" aria-hidden="true" />}
              </span>
              <Link to={step.href} className="text-xs font-medium text-text transition-opacity hover:text-accent">
                {step.label}
              </Link>
            </li>
          )
        })}
      </ol>
    </Panel>
  )
}
