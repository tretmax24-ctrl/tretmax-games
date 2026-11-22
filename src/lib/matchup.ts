/**
 * Single-elimination matchup engine.
 *
 * Pure functions only: the repository owns persistence and audit entries,
 * while this module owns bracket math and lifecycle rules. Byes are resolved
 * immediately so a top seed never has to play an empty slot.
 */

import type { BracketMatch, BracketParticipant, GameId, Match, MatchParticipant, MatchStatus } from '@/types'

export interface GenerateMatchupInput {
  tournamentId: string
  tournamentTitle: string
  gameId: GameId
  participants: MatchParticipant[]
  scheduledAt: string
  matchType: 'solo' | 'team'
}

/** Blank score fields must stay invalid instead of becoming a 0–0 result. */
export const parseScoreInput = (value: string): number => value.trim() === '' ? Number.NaN : Number(value)

export type MatchAction =
  | { type: 'check-in'; participantId: string }
  | { type: 'start' }
  | { type: 'submit-result' }
  | { type: 'review' }
  | { type: 'dispute' }
  | { type: 'forfeit'; participantId: string }
  | { type: 'cancel' }

const nextPowerOfTwo = (count: number): number => {
  let size = 2
  while (size < count) size *= 2
  return size
}

const roundDate = (base: string, round: number): string => {
  const date = new Date(base)
  if (Number.isNaN(date.getTime())) return base
  date.setUTCHours(date.getUTCHours() + (round - 1) * 2)
  return date.toISOString()
}

/** Build every round up front; unknown winners are left as `null` slots. */
export function generateSingleElimination(input: GenerateMatchupInput): Match[] {
  const participants = [...input.participants].sort((a, b) => a.seed - b.seed)
  if (participants.length < 2) return []

  const size = nextPowerOfTwo(participants.length)
  const byes = size - participants.length
  const realMatches = (participants.length - byes) / 2
  const rounds = Math.log2(size)
  const matches: Match[] = []

  for (let round = 1; round <= rounds; round += 1) {
    const matchCount = size / 2 ** round
    for (let position = 0; position < matchCount; position += 1) {
      let a: MatchParticipant | null = null
      let b: MatchParticipant | null = null
      let status: MatchStatus = 'scheduled'
      let winnerId: string | undefined
      let scoreA: number | undefined
      let scoreB: number | undefined

      if (round === 1 && position < realMatches) {
        a = participants[byes + position * 2]
        b = participants[byes + position * 2 + 1]
      } else if (round === 1) {
        a = participants[position - realMatches]
        status = 'completed'
        winnerId = a.id
        scoreA = 1
        scoreB = 0
      }

      matches.push({
        id: `${input.tournamentId}_m${round}_${position}`,
        tournamentId: input.tournamentId,
        tournamentTitle: input.tournamentTitle,
        gameId: input.gameId,
        round,
        position,
        a,
        b,
        matchType: input.matchType,
        scheduledAt: roundDate(input.scheduledAt, round),
        status,
        ...(scoreA !== undefined ? { scoreA, scoreB } : {}),
        ...(winnerId ? { winnerId } : {}),
      })
    }
  }

  return matches
}

/** Copy completed winners into the next round, including byes. */
export function advanceWinners(matches: Match[]): Match[] {
  const result = matches.map((match) => ({ ...match }))
  const bySlot = new Map(result.map((match) => [`${match.round}:${match.position}`, match]))

  for (const match of result) {
    if (match.status !== 'completed' || !match.winnerId) continue
    const next = bySlot.get(`${match.round + 1}:${Math.floor(match.position / 2)}`)
    if (!next) continue
    const winner = [match.a, match.b].find((participant) => participant?.id === match.winnerId)
    if (!winner) continue
    if (match.position % 2 === 0) next.a = winner
    else next.b = winner
  }

  return result
}

const tbd = (): BracketParticipant => ({ id: 'tbd', label: 'TBD', seed: 0 })

const toBracketParticipant = (participant: MatchParticipant | null, score?: number): BracketParticipant => {
  if (!participant) return tbd()
  return {
    id: participant.id,
    label: participant.label,
    seed: participant.seed,
    ...(score !== undefined ? { score } : {}),
  }
}

/** Adapt the full match model to the read-only bracket shape used by the UI. */
export function toBracketMatch(match: Match): BracketMatch {
  const status = match.status === 'in-progress'
    ? 'live'
    : match.status === 'completed'
      ? 'completed'
      : 'scheduled'
  // Submitted evidence and scores are not published until a referee verifies them.
  const scoreA = match.status === 'completed' ? match.scoreA : undefined
  const scoreB = match.status === 'completed' ? match.scoreB : undefined
  return {
    id: match.id,
    round: match.round,
    position: match.position,
    a: toBracketParticipant(match.a, scoreA),
    b: toBracketParticipant(match.b, scoreB),
    status,
    scheduledAt: match.scheduledAt,
  }
}

/** Lifecycle guard shared by the UI and both repositories. */
export function canTransition(match: Match, action: MatchAction): boolean {
  switch (action.type) {
    case 'check-in': {
      const a = match.a?.id === action.participantId && !match.checkedInA
      const b = match.b?.id === action.participantId && !match.checkedInB
      return ['scheduled', 'check-in'].includes(match.status) && (a || b)
    }
    case 'start':
      return (
        match.status === 'check-in' &&
        Boolean(match.a && match.b) &&
        Boolean(match.checkedInA && match.checkedInB)
      )
    case 'submit-result':
      return match.status === 'in-progress' && Boolean(match.a && match.b)
    case 'review':
      return ['result-submitted', 'under-review', 'disputed'].includes(match.status)
    case 'dispute':
      return ['result-submitted', 'under-review', 'completed'].includes(match.status)
    case 'forfeit':
      return (
        ['scheduled', 'check-in', 'in-progress', 'result-submitted', 'under-review'].includes(match.status) &&
        (match.a?.id === action.participantId || match.b?.id === action.participantId)
      )
    case 'cancel':
      return ['scheduled', 'check-in'].includes(match.status)
  }
}
