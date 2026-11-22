import { motion } from 'framer-motion'
import { useMotionPreference } from './Motion'

/**
 * One-shot success drawing adapted from the CC0 `check-draw.svg` asset in
 * public/motion. The final check is always visible; reduced motion skips draw.
 */
export function SuccessSignal({
  label = 'Success',
  className,
}: {
  label?: string
  className?: string
}) {
  const enabled = useMotionPreference() === 'on'

  return (
    <svg
      className={className}
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#5FD1A1"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={label}
    >
      <motion.path
        data-motion-check
        d="M5 12 10 17 20 6"
        pathLength={1}
        strokeDasharray={1}
        initial={enabled ? { strokeDashoffset: 1 } : false}
        animate={{ strokeDashoffset: 0 }}
        transition={enabled ? { duration: 0.26, ease: 'easeOut' } : { duration: 0 }}
      />
    </svg>
  )
}
