import { Pause, Play } from 'lucide-react'
import { useSyncExternalStore } from 'react'

const MOTION_KEY = 'tretmax:motion'
const CHANGE_EVENT = 'tretmax:motion-change'

/** Reads the persisted pause flag without throwing in privacy-mode browsers. */
export function isMotionPaused(): boolean {
  if (typeof localStorage === 'undefined') return false
  try {
    return localStorage.getItem(MOTION_KEY) === 'paused'
  } catch {
    return false
  }
}

function subscribe(listener: () => void) {
  if (typeof window === 'undefined') return () => {}
  const onStorage = (event: StorageEvent) => {
    if (event.key === MOTION_KEY) listener()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(CHANGE_EVENT, listener)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(CHANGE_EVENT, listener)
  }
}

/** Shared pause state used by the control, entrance hooks and MotionConfig. */
export function useMotionPaused(): boolean {
  return useSyncExternalStore(subscribe, isMotionPaused, () => false)
}

export function setMotionPaused(paused: boolean) {
  try {
    localStorage.setItem(MOTION_KEY, paused ? 'paused' : 'on')
  } catch {
    // The pause still applies for this tab even when storage is unavailable.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function MotionControls({ className }: { className?: string }) {
  const paused = useMotionPaused()

  return (
    <button
      type="button"
      aria-label={paused ? 'Resume motion' : 'Pause motion'}
      aria-pressed={paused}
      onClick={() => setMotionPaused(!paused)}
      className={className ?? 'grid h-9 w-9 place-items-center rounded-md border border-line bg-surface-raised text-muted transition-opacity hover:text-text'}
    >
      {paused ? (
        <Play className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <Pause className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      )}
    </button>
  )
}
