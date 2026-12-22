import type { Match, SchedulingConflict, Tournament } from '@/types'

/** A scheduled match occupies one broadcast slot; no separate end column exists yet. */
const MATCH_SLOT_MS = 90 * 60 * 1000

export const REGISTRATION_CSV_HEADERS = [
  'playerId', 'handle', 'status', 'registeredAt', 'checkedIn', 'reason',
]

export const STANDINGS_CSV_HEADERS = [
  'rank', 'participantId', 'label', 'points', 'wins', 'losses', 'prize',
]

/** Half-open [start, end) comparison on UTC instants: touching slots do not collide. */
export function intervalsOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  const aFrom = Date.parse(aStart)
  const aTo = Date.parse(aEnd)
  const bFrom = Date.parse(bStart)
  const bTo = Date.parse(bEnd)
  if (![aFrom, aTo, bFrom, bTo].every(Number.isFinite)) return false
  return aFrom < bTo && bFrom < aTo
}

/**
 * Registration is offered only while the event is in the registering stage and
 * its deadline has not passed. The database enforces the same rule on insert, so
 * the UI must not advertise a Register button the server will refuse.
 */
export function isRegistrationOpen(
  tournament: Pick<Tournament, 'status' | 'registrationDeadline'>,
  now: number = Date.now(),
): boolean {
  if (tournament.status !== 'registering') return false
  const deadline = Date.parse(tournament.registrationDeadline)
  return Number.isFinite(deadline) && now <= deadline
}

export function findTournamentConflicts(
  tournaments: Tournament[],
  input: {
    gameId?: string
    region?: string
    startsAt: string
    endsAt: string
    excludeTournamentId?: string
  },
): SchedulingConflict[] {
  return tournaments
    .filter((item) => item.id !== input.excludeTournamentId)
    .filter((item) => !input.gameId || item.gameId === input.gameId)
    .filter((item) => !input.region || item.region === input.region)
    .filter((item) => intervalsOverlap(input.startsAt, input.endsAt, item.startDate, item.endDate))
    .map((item) => ({
      id: item.id,
      kind: 'tournament' as const,
      aRef: input.excludeTournamentId ?? 'draft',
      bRef: item.id,
      label: item.title,
      startsAt: item.startDate,
      endsAt: item.endDate,
    }))
}

const matchParticipantIds = (match: Match): string[] =>
  [match.a?.id, match.b?.id].filter((id): id is string => Boolean(id))

export function findParticipantConflicts(
  matches: Match[],
  input: {
    participantIds: string[]
    startsAt: string
    endsAt: string
    excludeMatchId?: string
  },
): SchedulingConflict[] {
  const wanted = new Set(input.participantIds.filter(Boolean))
  return matches
    .filter((item) => item.id !== input.excludeMatchId)
    .filter((item) => !['completed', 'cancelled', 'forfeited'].includes(item.status))
    .filter((item) => matchParticipantIds(item).some((id) => wanted.has(id)))
    .filter((item) => {
      const start = Date.parse(item.scheduledAt)
      if (!Number.isFinite(start)) return false
      return intervalsOverlap(input.startsAt, input.endsAt, item.scheduledAt, new Date(start + MATCH_SLOT_MS).toISOString())
    })
    .map((item) => ({
      id: item.id,
      kind: 'match' as const,
      aRef: input.excludeMatchId ?? 'draft',
      bRef: item.id,
      label: `${item.a?.label ?? item.id} vs ${item.b?.label ?? 'TBD'}`,
      startsAt: item.scheduledAt,
      endsAt: new Date(Date.parse(item.scheduledAt) + MATCH_SLOT_MS).toISOString(),
    }))
}

const csvField = (value: string | number): string => {
  let text = String(value)
  // Spreadsheet apps execute leading formulas; defuse them before RFC-4180 quoting.
  if (/^[=+\-@]/.test(text.trim())) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** RFC-4180 style: quoted escaping, CRLF rows and stable headers, even with no rows. */
export function toCsv(
  rows: Array<Record<string, string | number>>,
  headers: string[] = [...new Set(rows.flatMap((row) => Object.keys(row)))],
): string {
  const lines = [headers.map(csvField).join(',')]
  for (const row of rows) lines.push(headers.map((header) => csvField(row[header] ?? '')).join(','))
  return `${lines.join('\r\n')}\r\n`
}
