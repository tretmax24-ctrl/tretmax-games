import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repository } from '@/data'
import { players as playerFixtures } from '@/data/fixtures/players'
import { tournaments as tournamentFixtures } from '@/data/fixtures/tournaments'
import { AdminPage } from '@/pages/admin/AdminPage'
import { NotificationsPage } from '@/pages/NotificationsPage'
import { ProfilePage } from '@/pages/ProfilePage'
import { SettingsPage } from '@/pages/SettingsPage'
import { TeamsPage } from '@/pages/TeamsPage'
import { useAuth } from '@/store/useAuth'
import type { AdminMetrics } from '@/types'

const metrics: AdminMetrics = {
  totalPlayers: 0,
  activeTournaments: 0,
  pendingResults: 0,
  openDisputes: 0,
  registrationsToday: 0,
  checkedInToday: 0,
  resolutionRate: 0,
  avgReviewMinutes: 0,
}

function renderPage(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

function renderAdmin(initialPath: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/admin/*" element={<AdminPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function expectRetryableError(message: string, primaryCallCount: () => number) {
  expect(await screen.findByText(message)).toBeInTheDocument()
  expect(screen.getByText('Something went wrong')).toBeInTheDocument()
  const callsBeforeRetry = primaryCallCount()
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(primaryCallCount()).toBeGreaterThan(callsBeforeRetry))
}

beforeEach(() => {
  localStorage.clear()
  useAuth.setState({
    playerId: 'p_you',
    email: 'player@tretmax.local',
    role: 'player',
    handle: 'You',
    signOut: vi.fn(async () => {}),
  })
  vi.spyOn(repository, 'getPlayer').mockResolvedValue(playerFixtures[0])
  vi.spyOn(repository, 'getPlayers').mockResolvedValue([])
  vi.spyOn(repository, 'getTeams').mockResolvedValue([])
  vi.spyOn(repository, 'getTournaments').mockResolvedValue([])
  vi.spyOn(repository, 'getNotifications').mockResolvedValue([])
  vi.spyOn(repository, 'getTeamInvitations').mockResolvedValue([])
  vi.spyOn(repository, 'getReminderPreferences').mockResolvedValue([])
  vi.spyOn(repository, 'getVerificationRequests').mockResolvedValue([])
  vi.spyOn(repository, 'getStaffAssignments').mockResolvedValue([])
  vi.spyOn(repository, 'getTeamMemberships').mockResolvedValue([])
  vi.spyOn(repository, 'getAdminMetrics').mockResolvedValue(metrics)
  vi.spyOn(repository, 'getRegistrations').mockResolvedValue([])
})

afterEach(() => {
  vi.restoreAllMocks()
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })
  localStorage.clear()
})

describe('retryable error states on account and admin screens', () => {
  it('shows a retryable error state when teams cannot be loaded', async () => {
    const getTeams = vi.spyOn(repository, 'getTeams').mockRejectedValue(new Error('network down'))

    renderPage(<TeamsPage />)

    await expectRetryableError('Teams could not be loaded.', () => getTeams.mock.calls.length)
  })

  it('does not show an error state for an empty but successful teams result', async () => {
    vi.spyOn(repository, 'getTeams').mockResolvedValue([])

    renderPage(<TeamsPage />)

    expect(await screen.findByText('No teams yet')).toBeInTheDocument()
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument()
  })

  it('shows a retryable error state when notifications cannot be loaded', async () => {
    const getNotifications = vi.spyOn(repository, 'getNotifications').mockRejectedValue(new Error('network down'))

    renderPage(<NotificationsPage />)

    await expectRetryableError('Notifications could not be loaded.', () => getNotifications.mock.calls.length)
  })

  it('shows a retryable error state when account settings cannot be loaded', async () => {
    const getPlayer = vi.spyOn(repository, 'getPlayer').mockRejectedValue(new Error('network down'))

    renderPage(<SettingsPage />)

    await expectRetryableError('Account settings could not be loaded.', () => getPlayer.mock.calls.length)
  })

  it('shows a retryable error state when a profile cannot be loaded', async () => {
    const getPlayer = vi.spyOn(repository, 'getPlayer').mockRejectedValue(new Error('network down'))

    renderPage(<ProfilePage />)

    await expectRetryableError('Profile could not be loaded.', () => getPlayer.mock.calls.length)
  })

  it('shows a retryable error state when admin metrics cannot be loaded', async () => {
    const getAdminMetrics = vi.spyOn(repository, 'getAdminMetrics').mockRejectedValue(new Error('network down'))
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/overview')

    await expectRetryableError('Admin metrics could not be loaded.', () => getAdminMetrics.mock.calls.length)
  })

  it('shows a retryable error state when the admin player list cannot be loaded', async () => {
    const getPlayers = vi.spyOn(repository, 'getPlayers').mockRejectedValue(new Error('network down'))
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/players')

    await expectRetryableError('Players could not be loaded.', () => getPlayers.mock.calls.length)
  })

  it('does not show an error state for an empty but successful admin player result', async () => {
    vi.spyOn(repository, 'getPlayers').mockResolvedValue([])
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/players')

    expect(await screen.findByText('No players match')).toBeInTheDocument()
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument()
  })

  it('shows a retryable error state when admin registrations cannot be loaded', async () => {
    vi.spyOn(repository, 'getTournaments').mockResolvedValue([tournamentFixtures[0]])
    const getRegistrations = vi.spyOn(repository, 'getRegistrations').mockRejectedValue(new Error('network down'))
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/registrations')

    await expectRetryableError('Registrations could not be loaded.', () => getRegistrations.mock.calls.length)
  })
})
