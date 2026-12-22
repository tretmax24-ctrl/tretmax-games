import { describe, expect, it } from 'vitest'
import { isRegistrationOpen } from '@/lib/scheduling'
import { tournamentStatusDisplay } from '@/lib/statusCopy'

const NOW = Date.parse('2026-12-22T12:00:00Z')
const base = { status: 'registering' as const, registrationDeadline: '2026-12-26T18:00:00Z' }

describe('isRegistrationOpen', () => {
  it('is open while the event is registering and the deadline is ahead', () => {
    expect(isRegistrationOpen(base, NOW)).toBe(true)
  })

  it('closes once the deadline has passed even if the status still says registering', () => {
    expect(isRegistrationOpen({ ...base, registrationDeadline: '2026-12-21T18:00:00Z' }, NOW)).toBe(false)
  })

  it('stays open through the exact deadline instant', () => {
    expect(isRegistrationOpen({ ...base, registrationDeadline: '2026-12-22T12:00:00Z' }, NOW)).toBe(true)
  })

  it.each(['live', 'check-in', 'upcoming', 'completed'] as const)(
    'is closed for %s events even with a future deadline',
    (status) => {
      expect(isRegistrationOpen({ ...base, status }, NOW)).toBe(false)
    },
  )

  it('treats an unreadable deadline as closed', () => {
    expect(isRegistrationOpen({ ...base, registrationDeadline: 'not-a-date' }, NOW)).toBe(false)
  })
})

describe('tournamentStatusDisplay', () => {
  it('labels a registering event past its deadline as Registration closed', () => {
    expect(
      tournamentStatusDisplay({ ...base, registrationDeadline: '2026-12-21T18:00:00Z' }, NOW),
    ).toEqual({
      status: 'registering',
      label: 'Registration closed',
      tone: 'neutral',
      registrationClosed: true,
    })
  })

  it('keeps the open label and tone while registration is open', () => {
    expect(tournamentStatusDisplay(base, NOW)).toEqual({
      status: 'registering',
      label: 'Registration open',
      tone: 'success',
      registrationClosed: false,
    })
  })

  it('leaves other statuses unchanged even with a past deadline', () => {
    expect(
      tournamentStatusDisplay({ status: 'live', registrationDeadline: '2026-12-01T18:00:00Z' }, NOW),
    ).toEqual({
      status: 'live',
      label: 'Live',
      tone: 'danger',
      registrationClosed: false,
    })
  })
})
