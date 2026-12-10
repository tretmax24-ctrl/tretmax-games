import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repository } from '@/data'
import { resultSubmissions } from '@/data/fixtures/admin'
import { players } from '@/data/fixtures/players'
import { tournaments } from '@/data/fixtures/tournaments'
import { MatchesScreen } from '@/pages/admin/MatchesScreen'
import { RegistrationsScreen } from '@/pages/admin/RegistrationsScreen'
import { ResultsScreen } from '@/pages/admin/ResultsScreen'
import { useAuth } from '@/store/useAuth'
import type { AdminMetrics, Match, RegistrationRecord, ResultSubmission, RoomAssignment } from '@/types'

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.defineProperty(globalThis, 'ResizeObserver', { value: ResizeObserverStub, writable: true })

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

const metrics: AdminMetrics = {
  totalPlayers: 64,
  activeTournaments: 4,
  pendingResults: 1,
  openDisputes: 0,
  registrationsToday: 12,
  checkedInToday: 8,
  resolutionRate: 100,
  avgReviewMinutes: 7,
}

const submission: ResultSubmission = resultSubmissions.find((item) => item.id === 'rs_1')!
const tournament = tournaments.find((item) => item.id === 't_kraken') ?? tournaments[0]
const player = players.find((item) => item.id === 'p_6')!
const roomAssignment: RoomAssignment = {
  id: 'room_1',
  scope: 'tournament',
  tournamentId: tournament.id,
  roomId: 'arena-7',
  opensAt: '2026-11-20T18:00:00.000Z',
  closesAt: '2026-11-20T20:00:00.000Z',
  createdAt: '2026-11-20T17:00:00.000Z',
}
const match: Match = {
  id: 'm_validation',
  tournamentId: tournament.id,
  tournamentTitle: tournament.title,
  gameId: 'codm',
  round: 1,
  position: 1,
  a: { id: 'p_6', label: 'KampalaKid', seed: 1, isTeam: false },
  b: { id: 'p_10', label: 'SniperGirlUG', seed: 2, isTeam: false },
  matchType: 'solo',
  scheduledAt: '2026-11-23T10:00:00.000Z',
  status: 'scheduled',
}
const registration: RegistrationRecord = {
  id: 'rr_validation',
  tournamentId: tournament.id,
  playerId: player.id,
  status: 'registered',
  createdAt: '2026-11-20T10:00:00.000Z',
  updatedAt: '2026-11-20T10:00:00.000Z',
}

async function renderResults() {
  vi.spyOn(repository, 'getResultSubmissions').mockResolvedValue([submission])
  vi.spyOn(repository, 'getAdminMetrics').mockResolvedValue(metrics)
  wrap(<ResultsScreen />)
  const heading = await screen.findByRole('heading', { name: submission.tournamentTitle })
  const card = heading.closest('[data-admin-result-card]') as HTMLElement
  return within(card)
}

async function renderMatches(matches: Match[] = []) {
  vi.spyOn(repository, 'getTournaments').mockResolvedValue([tournament])
  vi.spyOn(repository, 'getMatches').mockResolvedValue(matches)
  vi.spyOn(repository, 'getPlayers').mockResolvedValue([])
  vi.spyOn(repository, 'getRoomAssignments').mockResolvedValue([])
  wrap(<MatchesScreen />)
  await screen.findByRole('heading', { name: 'Room assignments' })
}

async function renderRegistrations() {
  vi.spyOn(repository, 'getTournaments').mockResolvedValue([tournament])
  vi.spyOn(repository, 'getPlayers').mockResolvedValue([player])
  vi.spyOn(repository, 'getRegistrations').mockResolvedValue([registration])
  wrap(<RegistrationsScreen />)
  await screen.findByRole('checkbox', { name: `Select ${player.id} for check-in` })
}

beforeEach(() => {
  localStorage.clear()
  useAuth.setState({ playerId: 'p_admin', email: 'ops@tretmax.local', role: 'admin', handle: 'Ops' })
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })
})

describe('admin validation: result review notes', () => {
  it('blocks Approve and Reject and shows an inline requirement until a note is entered', async () => {
    const review = vi.spyOn(repository, 'reviewResultSubmission').mockResolvedValue({
      ...submission,
      status: 'approved',
    })

    const card = await renderResults()
    const approve = card.getByRole('button', { name: /Approve/ })
    const reject = card.getByRole('button', { name: /Reject/ })

    expect(approve).toBeDisabled()
    expect(reject).toBeDisabled()
    expect(card.getByText('A review note is required.')).toBeInTheDocument()

    fireEvent.click(approve)
    fireEvent.click(reject)
    expect(review).not.toHaveBeenCalled()
  })

  it('keeps decisions blocked when the review note is only whitespace', async () => {
    const review = vi.spyOn(repository, 'reviewResultSubmission').mockResolvedValue({
      ...submission,
      status: 'approved',
    })

    const card = await renderResults()
    fireEvent.change(card.getByPlaceholderText(/Review note \(required\)/), {
      target: { value: '   \n  ' },
    })

    expect(card.getByRole('button', { name: /Approve/ })).toBeDisabled()
    expect(card.getByRole('button', { name: /Reject/ })).toBeDisabled()
    expect(card.getByText('A review note is required.')).toBeInTheDocument()

    fireEvent.click(card.getByRole('button', { name: /Reject/ }))
    expect(review).not.toHaveBeenCalled()
  })

  it('allows approval once a non-empty review note is entered', async () => {
    const review = vi.spyOn(repository, 'reviewResultSubmission').mockResolvedValue({
      ...submission,
      status: 'approved',
    })

    const card = await renderResults()
    fireEvent.change(card.getByPlaceholderText(/Review note \(required\)/), {
      target: { value: '  Checked scoreboard  ' },
    })

    const approve = card.getByRole('button', { name: /Approve/ })
    expect(approve).toBeEnabled()
    fireEvent.click(approve)

    await waitFor(() => expect(review).toHaveBeenCalledWith(submission.id, 'approved', '  Checked scoreboard  '))
    expect(await screen.findByText(`Result approved for ${submission.tournamentTitle}.`)).toBeInTheDocument()
  })
})

describe('admin validation: room open/close window', () => {
  it('blocks a single room assignment when closes is earlier than opens', async () => {
    const assign = vi.spyOn(repository, 'setRoomAssignment').mockResolvedValue(roomAssignment)

    await renderMatches()
    fireEvent.change(screen.getByLabelText('Room ID'), { target: { value: 'arena-7' } })
    fireEvent.change(screen.getByLabelText('Opens at'), { target: { value: '2026-11-20T20:00' } })
    fireEvent.change(screen.getByLabelText('Closes at'), { target: { value: '2026-11-20T18:00' } })

    expect(screen.getByRole('button', { name: 'Assign room' })).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent('Room closes must be after it opens.')

    fireEvent.click(screen.getByRole('button', { name: 'Assign room' }))
    expect(assign).not.toHaveBeenCalled()
  })

  it('blocks bulk room assignment when closes is not after opens', async () => {
    const bulk = vi.spyOn(repository, 'bulkAssignRooms').mockResolvedValue([roomAssignment])

    await renderMatches([match])
    const matchesSelect = screen.getByLabelText('Matches')
    const option = (await within(matchesSelect).findByRole('option', {
      name: `${match.a!.label} vs ${match.b!.label}`,
    })) as HTMLOptionElement
    option.selected = true
    fireEvent.change(matchesSelect)
    fireEvent.change(screen.getByLabelText('Opens at'), { target: { value: '2026-11-20T18:00' } })
    fireEvent.change(screen.getByLabelText('Closes at'), { target: { value: '2026-11-20T18:00' } })

    const bulkButton = screen.getByRole('button', { name: 'Assign rooms to selected matches' })
    expect(bulkButton).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent('Room closes must be after it opens.')

    fireEvent.click(bulkButton)
    expect(bulk).not.toHaveBeenCalled()
  })

  it('still assigns a room when the window is valid', async () => {
    const assign = vi.spyOn(repository, 'setRoomAssignment').mockResolvedValue(roomAssignment)

    await renderMatches()
    fireEvent.change(screen.getByLabelText('Room ID'), { target: { value: 'arena-7' } })
    fireEvent.change(screen.getByLabelText('Opens at'), { target: { value: '2026-11-20T18:00' } })
    fireEvent.change(screen.getByLabelText('Closes at'), { target: { value: '2026-11-20T20:00' } })

    const button = screen.getByRole('button', { name: 'Assign room' })
    expect(button).toBeEnabled()
    expect(screen.getByRole('alert')).toHaveTextContent('')
    fireEvent.click(button)

    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
    expect(await screen.findByText('Room assigned')).toBeInTheDocument()
  })
})

describe('admin validation: registration removals and bulk check-in', () => {
  it('does not remove a registration without a non-empty reason', async () => {
    const remove = vi.spyOn(repository, 'adminRemoveRegistration').mockResolvedValue(tournament)

    await renderRegistrations()
    fireEvent.change(screen.getByPlaceholderText('Removal reason'), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: `Remove ${player.id}` }))

    expect(remove).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.getAllByText('A removal reason is required.').length).toBeGreaterThan(0))
  })

  it('still removes a registration when a reason is supplied', async () => {
    const remove = vi.spyOn(repository, 'adminRemoveRegistration').mockResolvedValue(tournament)

    await renderRegistrations()
    fireEvent.change(screen.getByPlaceholderText('Removal reason'), { target: { value: 'No-show' } })
    fireEvent.click(screen.getByRole('button', { name: `Remove ${player.id}` }))

    await waitFor(() => expect(remove).toHaveBeenCalledWith(tournament.id, player.id, 'No-show'))
    await waitFor(() => expect(screen.getAllByText('Registration removed and waitlist updated.').length).toBeGreaterThan(0))
  })

  it('requires confirmation before checking in selected players', async () => {
    const bulk = vi.spyOn(repository, 'bulkCheckIn').mockResolvedValue(tournament)

    await renderRegistrations()
    fireEvent.click(screen.getByRole('checkbox', { name: `Select ${player.id} for check-in` }))
    fireEvent.click(screen.getByRole('button', { name: 'Check in selected' }))

    expect(bulk).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Confirm check-in for selected players' })).toBeInTheDocument()
    expect(screen.getByText(new RegExp(`Check in 1 selected player`))).toBeInTheDocument()
  })

  it('does not check in players when the confirmation is cancelled', async () => {
    const bulk = vi.spyOn(repository, 'bulkCheckIn').mockResolvedValue(tournament)

    await renderRegistrations()
    fireEvent.click(screen.getByRole('checkbox', { name: `Select ${player.id} for check-in` }))
    fireEvent.click(screen.getByRole('button', { name: 'Check in selected' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel check-in confirmation' }))

    expect(bulk).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Check in selected' })).toBeInTheDocument()
  })

  it('disables confirmation and does not check in anyone when all players are deselected', async () => {
    const bulk = vi.spyOn(repository, 'bulkCheckIn').mockResolvedValue(tournament)

    await renderRegistrations()
    const checkbox = screen.getByRole('checkbox', { name: `Select ${player.id} for check-in` })
    fireEvent.click(checkbox)
    fireEvent.click(screen.getByRole('button', { name: 'Check in selected' }))

    const confirm = screen.getByRole('button', { name: 'Confirm check-in for selected players' })
    expect(confirm).toBeEnabled()

    fireEvent.click(checkbox)
    expect(confirm).toBeDisabled()

    fireEvent.click(confirm)
    expect(bulk).not.toHaveBeenCalled()
  })

  it('checks in the selected players after confirmation', async () => {
    const bulk = vi.spyOn(repository, 'bulkCheckIn').mockResolvedValue(tournament)

    await renderRegistrations()
    fireEvent.click(screen.getByRole('checkbox', { name: `Select ${player.id} for check-in` }))
    fireEvent.click(screen.getByRole('button', { name: 'Check in selected' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm check-in for selected players' }))

    await waitFor(() => expect(bulk).toHaveBeenCalledWith(tournament.id, [player.id]))
    await waitFor(() => expect(screen.getAllByText('Selected players checked in.').length).toBeGreaterThan(0))
  })
})
