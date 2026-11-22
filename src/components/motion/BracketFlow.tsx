import { motion } from 'framer-motion'
import type { BracketMatch } from '@/types'
import { useMotionPreference } from './Motion'

const COLUMN = 176
const ROW = 76

/**
 * Draws only the connections between stored bracket rounds. Connector paths
 * animate once when a bracket changes and are static under reduced motion.
 */
export function BracketFlow({
  matches,
  className,
}: {
  matches: BracketMatch[]
  className?: string
}) {
  const enabled = useMotionPreference() === 'on'
  const rounds = [...new Set(matches.map((match) => match.round))].sort((a, b) => a - b)
  const width = Math.max(1, rounds.length) * COLUMN
  const maxRows = Math.max(
    1,
    ...rounds.map((round) => matches.filter((match) => match.round === round).length),
  )
  const height = maxRows * ROW

  const connectors = rounds.slice(0, -1).flatMap((round, roundIndex) => {
    const current = matches
      .filter((match) => match.round === round)
      .sort((a, b) => a.position - b.position)
    const next = matches
      .filter((match) => match.round === rounds[roundIndex + 1])
      .sort((a, b) => a.position - b.position)

    return current.flatMap((match, index) => {
      const target = next[Math.floor(index / 2)]
      if (!target) return []
      const x1 = roundIndex * COLUMN + 148
      const x2 = (roundIndex + 1) * COLUMN + 20
      const y1 = match.position * ROW + 28
      const y2 = target.position * ROW + 28
      const middle = x1 + (x2 - x1) / 2
      return [{
        id: `${match.id}-${target.id}`,
        d: `M ${x1} ${y1} H ${middle} V ${y2} H ${x2}`,
      }]
    })
  })

  return (
    <svg
      className={className}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      fill="none"
      stroke="var(--line)"
      strokeWidth="1"
      role="img"
      aria-label="Bracket progression"
    >
      {connectors.map((connector) => (
        <motion.path
          key={connector.id}
          d={connector.d}
          pathLength={1}
          strokeDasharray={1}
          initial={enabled ? { strokeDashoffset: 1 } : false}
          animate={{ strokeDashoffset: 0 }}
          transition={enabled ? { duration: 0.24, ease: 'easeOut' } : { duration: 0 }}
        />
      ))}
    </svg>
  )
}
