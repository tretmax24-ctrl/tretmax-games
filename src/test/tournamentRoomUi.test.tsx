import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repository } from '@/data'
import { tournaments as tournamentFixtures } from '@/data/fixtures/tournaments'
import { MatchesScreen } from '@/pages/admin/MatchesScreen'
import { NotificationsPage } from '@/pages/NotificationsPage'
import { TournamentDetailPage } from '@/pages/TournamentsPage'
import { useAuth } from '@/store/useAuth'
import type { CheckInReceipt, JoinDetails, ReminderType, Tournament } from '@/types'

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.defineProperty(globalThis, 'ResizeObserver', { value: ResizeObserverStub, writable: true })

const tournament: Tournament = tournamentFixtures.find((item) => item.id === 't_kraken') ?? tournamentFixtures[0]
const PLAYER = 'p_3'

const available: JoinDetails = {
  roomId: 'arena-7',
  joinLink: 'https://play.tretmax.local/join/arena-7',
  opensAt: '2026-11-20T18:00:00.000Z',
  closesAt: '2026-11-20T20:00:00.000Z',
  available: true,
}
const hidden: JoinDetails = {
  roomId: '',
  joinLink: '',
  opensAt: available.opensAt,
  closesAt: available.closesAt,
  available: false,
  unavailableReason: 'not-eligible',
}
const roomIdMissing: JoinDetails = {
  ...available,
  roomId: '',
}
const receipt: CheckInReceipt = {
  id: 'rcpt_1',
  tournamentId: tournament.id,
  playerId: PLAYER,
  code: 'TMX-kraken-3-ABC123',
  issuedAt: '2026-11-20T18:05:00.000Z',
}

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

function renderDetail() {
  return wrap(
    <MemoryRouter initialEntries={[`/tournaments/${tournament.id}`]}>
      <Routes>
        <Route path="/tournaments/:tournamentId" element={<TournamentDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

const setClipboard = (writeText: (value: string) => Promise<void>) => {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  })
}

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: query.includes('reduced-motion'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }))
  vi.spyOn(repository, 'getTournament').mockResolvedValue({ ...tournament, status: 'check-in' })
  vi.spyOn(repository, 'getTournaments')
  vi.spyOn(repository, 'getMatches').mockResolvedValue([])
  vi.spyOn(repository, 'getPlayers').mockResolvedValue([])
  vi.spyOn(repository, 'getCheckInReceipt').mockResolvedValue(receipt)
  vi.spyOn(repository, 'checkIn').mockResolvedValue(tournament)
  vi.spyOn(repository, 'getNotifications').mockResolvedValue([])
  vi.spyOn(repository, 'getTeamInvitations').mockResolvedValue([])
  vi.spyOn(repository, 'getStaffAssignments').mockResolvedValue([])
  vi.spyOn(repository, 'getTeamMemberships').mockResolvedValue([])
  vi.spyOn(repository, 'getJoinDetails')
  vi.spyOn(repository, 'getRoomAssignments').mockResolvedValue([])
  vi.spyOn(repository, 'setRoomAssignment')
  vi.spyOn(repository, 'bulkAssignRooms')
  vi.spyOn(repository, 'getReminderPreferences')
  vi.spyOn(repository, 'setReminderPreference')
  setClipboard(vi.fn().mockResolvedValue(undefined))
})

afterEach(() => {
  vi.restoreAllMocks()
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })
})

describe('tournament room and receipt UI', () => {
  it('shows join details and a copy status for an eligible viewer', async () => {
    useAuth.setState({ playerId: PLAYER, email: 'player@tretmax.local', role: 'player', handle: 'Player' })
    vi.mocked(repository.getJoinDetails).mockResolvedValue(available)

    renderDetail()

    expect(await screen.findByRole('heading', { name: 'Room & join details' })).toBeInTheDocument()
    expect(screen.getByText('arena-7')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Check-in receipt' })).toBeInTheDocument()
    expect(screen.getByText(receipt.code)).toBeInTheDocument()
    const copy = screen.getByRole('button', { name: 'Copy join link' })
    expect(copy).toBeEnabled()
    fireEvent.click(copy)
    expect(await screen.findByText('Link copied')).toBeInTheDocument()
  })

  it('disables copying and hides the room id for an ineligible viewer', async () => {
    useAuth.setState({ playerId: 'p_outside', email: 'outside@tretmax.local', role: 'player', handle: 'Outside' })
    vi.mocked(repository.getJoinDetails).mockResolvedValue(hidden)
    vi.mocked(repository.getCheckInReceipt).mockResolvedValue(null as any)

    renderDetail()

    expect(await screen.findByRole('heading', { name: 'Room & join details' })).toBeInTheDocument()
    expect(screen.queryByText('arena-7')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy join link' })).toBeDisabled()
    expect(screen.getByText('Your receipt will appear after check-in.')).toBeInTheDocument()
  })

  it('replaces empty room and window rows with a clear unpublished state', async () => {
    useAuth.setState({ playerId: 'p_outside', email: 'outside@tretmax.local', role: 'player', handle: 'Outside' })
    vi.mocked(repository.getJoinDetails).mockResolvedValue(hidden)
    vi.mocked(repository.getCheckInReceipt).mockResolvedValue(null as any)

    renderDetail()

    const roomPanel = await waitFor(() => {
      const node = document.querySelector('[data-room-details]')
      expect(node).toBeInTheDocument()
      return node as HTMLElement
    })
    expect(within(roomPanel).getByText('Room details not published yet')).toBeInTheDocument()
    expect(roomPanel.querySelectorAll('.data-row')).toHaveLength(0)
    expect(within(roomPanel).queryByText('Not available yet')).not.toBeInTheDocument()
  })

  it('treats an empty room id as unpublished even when details are marked available', async () => {
    useAuth.setState({ playerId: PLAYER, email: 'player@tretmax.local', role: 'player', handle: 'Player' })
    vi.mocked(repository.getJoinDetails).mockResolvedValue(roomIdMissing)
    vi.mocked(repository.getCheckInReceipt).mockResolvedValue(receipt)

    renderDetail()

    const roomPanel = await waitFor(() => {
      const node = document.querySelector('[data-room-details]')
      expect(node).toBeInTheDocument()
      return node as HTMLElement
    })
    expect(within(roomPanel).getByText('Room details not published yet')).toBeInTheDocument()
    expect(roomPanel.querySelectorAll('.data-row')).toHaveLength(0)
  })

  it('shows a failure status when clipboard access is unavailable', async () => {
    useAuth.setState({ playerId: PLAYER, email: 'player@tretmax.local', role: 'player', handle: 'Player' })
    vi.mocked(repository.getJoinDetails).mockResolvedValue(available)
    setClipboard(vi.fn().mockRejectedValue(new Error('denied')))

    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: 'Copy join link' }))
    expect(await screen.findByText('Could not copy link')).toBeInTheDocument()
  })

  it('shows the room, receipt and working copy buttons in the check-in summary', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    setClipboard(writeText)
    useAuth.setState({ playerId: 'p_you', email: 'player@tretmax.local', role: 'player', handle: 'Operator' })
    vi.mocked(repository.getJoinDetails).mockResolvedValue(available)

    renderDetail()

    const summary = await waitFor(() => {
      const node = document.querySelector('[data-checkin-summary]')
      expect(node).toBeInTheDocument()
      return node as HTMLElement
    })
    expect(summary).toHaveTextContent('Checked in')
    expect(summary).toHaveTextContent('arena-7')
    expect(summary).toHaveTextContent(receipt.code)
    expect(within(summary).getByRole('button', { name: 'Copy join link' })).toBeEnabled()
    expect(within(summary).getByRole('button', { name: 'Copy receipt code' })).toBeEnabled()

    fireEvent.click(within(summary).getByRole('button', { name: 'Copy join link' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(available.joinLink))
    expect(await within(summary).findByText('Link copied')).toBeInTheDocument()

    fireEvent.click(within(summary).getByRole('button', { name: 'Copy receipt code' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(receipt.code))
  })

  it('keeps check-in summary copy feedback visible without duplicate live regions', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    setClipboard(writeText)
    useAuth.setState({ playerId: 'p_you', email: 'player@tretmax.local', role: 'player', handle: 'Operator' })
    vi.mocked(repository.getJoinDetails).mockResolvedValue(available)

    renderDetail()

    const summary = await waitFor(() => {
      const node = document.querySelector('[data-checkin-summary]')
      expect(node).toBeInTheDocument()
      return node as HTMLElement
    })
    expect(summary.querySelector('[role="status"]')).toBeNull()
    expect(summary.querySelector('[aria-live]')).toBeNull()

    const roomPanel = document.querySelector('[data-room-details]') as HTMLElement
    expect(within(roomPanel).getByRole('status')).toBeInTheDocument()

    fireEvent.click(within(summary).getByRole('button', { name: 'Copy join link' }))
    expect(await within(summary).findByText('Link copied')).toBeInTheDocument()

    fireEvent.click(within(summary).getByRole('button', { name: 'Copy receipt code' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(receipt.code))
  })

  it('shows placeholders and disables copying in the check-in summary when no room is available', async () => {
    useAuth.setState({ playerId: 'p_you', email: 'player@tretmax.local', role: 'player', handle: 'Operator' })
    vi.mocked(repository.getJoinDetails).mockResolvedValue(hidden)
    vi.mocked(repository.getCheckInReceipt).mockResolvedValue(null as any)

    renderDetail()

    const summary = await waitFor(() => {
      const node = document.querySelector('[data-checkin-summary]')
      expect(node).toBeInTheDocument()
      return node as HTMLElement
    })
    expect(summary).toHaveTextContent('Checked in')
    expect(summary).toHaveTextContent('Not assigned yet')
    expect(summary).toHaveTextContent('Not available yet')
    expect(summary).not.toHaveTextContent('arena-7')
    expect(summary).not.toHaveTextContent(receipt.code)
    expect(within(summary).getByRole('button', { name: 'Copy join link' })).toBeDisabled()
    expect(within(summary).queryByRole('button', { name: 'Copy receipt code' })).not.toBeInTheDocument()
  })

  it('includes the room id in the check-in success message when it is already available', async () => {
    useAuth.setState({ playerId: 'p_6', email: 'player@tretmax.local', role: 'player', handle: 'Player' })
    vi.mocked(repository.getJoinDetails).mockResolvedValue(available)

    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: 'Check in now' }))
    expect(await screen.findByText('Checked in. Room: arena-7. Your receipt is ready.')).toBeInTheDocument()
  })
})

describe('admin room assignment UI', () => {
  it('exposes labelled room controls and a working assign action', async () => {
    useAuth.setState({ playerId: 'p_admin', email: 'ops@tretmax.local', role: 'admin', handle: 'Ops' })
    vi.mocked(repository.getTournaments).mockResolvedValue([tournament])
    vi.mocked(repository.getMatches).mockResolvedValue([])
    vi.mocked(repository.setRoomAssignment).mockResolvedValue({
      id: 'room_1',
      scope: 'tournament',
      tournamentId: tournament.id,
      roomId: 'arena-7',
      opensAt: available.opensAt,
      closesAt: available.closesAt,
      createdAt: available.opensAt,
    })

    wrap(<MatchesScreen />)

    expect(await screen.findByRole('heading', { name: 'Room assignments' })).toBeInTheDocument()
    expect(screen.getByLabelText('Room scope')).toBeInTheDocument()
    expect(screen.getByLabelText('Match')).toBeInTheDocument()
    expect(screen.getByLabelText('Room ID')).toBeInTheDocument()
    expect(screen.getByLabelText('Join link')).toBeInTheDocument()
    expect(screen.getByLabelText('Opens at')).toBeInTheDocument()
    expect(screen.getByLabelText('Closes at')).toBeInTheDocument()
    expect(screen.getByLabelText('Matches')).toBeInTheDocument()
    expect(screen.getByLabelText('Room prefix')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Room ID'), { target: { value: 'arena-7' } })
    fireEvent.change(screen.getByLabelText('Opens at'), { target: { value: '2026-11-20T18:00' } })
    fireEvent.change(screen.getByLabelText('Closes at'), { target: { value: '2026-11-20T20:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Assign room' }))

    await waitFor(() => expect(repository.setRoomAssignment).toHaveBeenCalled())
    expect(await screen.findByText(/Room assigned/i)).toBeInTheDocument()
  })
})

describe('reminder preferences UI', () => {
  it('renders four labelled checkboxes and saves preferences', async () => {
    useAuth.setState({ playerId: PLAYER, email: 'player@tretmax.local', role: 'player', handle: 'Player' })
    const defaults: Array<{ playerId: string; type: ReminderType; enabled: boolean }> = [
      { playerId: PLAYER, type: 'checkin-opens', enabled: true },
      { playerId: PLAYER, type: 'checkin-closes', enabled: true },
      { playerId: PLAYER, type: 'match-start', enabled: true },
      { playerId: PLAYER, type: 'registration-deadline', enabled: true },
    ]
    vi.mocked(repository.getReminderPreferences).mockResolvedValue(defaults)
    vi.mocked(repository.setReminderPreference).mockResolvedValue({ ...defaults[2], enabled: false })

    wrap(<NotificationsPage />)

    expect(await screen.findByRole('heading', { name: 'Reminder preferences' })).toBeInTheDocument()
    const labels = ['Check-in opens', 'Check-in closes', 'Match start', 'Registration deadline']
    for (const label of labels) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
    fireEvent.click(screen.getByLabelText('Match start'))
    fireEvent.click(screen.getByRole('button', { name: 'Save preferences' }))

    await waitFor(() => expect(repository.setReminderPreference).toHaveBeenCalled())
    expect(await screen.findByText('Preferences saved')).toBeInTheDocument()
  })
})
