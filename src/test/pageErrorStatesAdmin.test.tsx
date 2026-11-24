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

describe('retryable error states on remaining admin screens', () => {
  it('shows a retryable error state when overview analytics cannot be loaded', async () => {
    vi.spyOn(repository, 'getAdminAudit').mockResolvedValue([])
    vi.spyOn(repository, 'getResultSubmissions').mockResolvedValue([])
    vi.spyOn(repository, 'getDisputes').mockResolvedValue([])
    const getAdminTrend = vi.spyOn(repository, 'getAdminTrend').mockRejectedValue(new Error('network down'))
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/overview')

    await expectRetryableError('Overview analytics could not be loaded.', () => getAdminTrend.mock.calls.length)
  })

  it('shows a retryable error state when the tournament catalogue cannot be loaded', async () => {
    const getTournaments = vi.spyOn(repository, 'getTournaments').mockRejectedValue(new Error('network down'))
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/tournaments')

    await expectRetryableError('Tournaments could not be loaded.', () => getTournaments.mock.calls.length)
  })

  it('shows a retryable error state when the match tournament list cannot be loaded', async () => {
    const getTournaments = vi.spyOn(repository, 'getTournaments').mockRejectedValue(new Error('network down'))
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/matches')

    await expectRetryableError('Matches could not be loaded.', () => getTournaments.mock.calls.length)
  })

  it('shows a retryable error state when the matches for a tournament cannot be loaded', async () => {
    vi.spyOn(repository, 'getTournaments').mockResolvedValue([tournamentFixtures[0]])
    const getMatches = vi.spyOn(repository, 'getMatches').mockRejectedValue(new Error('network down'))
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/matches')

    await expectRetryableError('Matches could not be loaded.', () => getMatches.mock.calls.length)
  })

  it('shows a retryable error state when result submissions cannot be loaded', async () => {
    const getResultSubmissions = vi.spyOn(repository, 'getResultSubmissions').mockRejectedValue(new Error('network down'))
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/results')

    await expectRetryableError('Result submissions could not be loaded.', () => getResultSubmissions.mock.calls.length)
  })

  it('shows a retryable error state when disputes cannot be loaded', async () => {
    const getDisputes = vi.spyOn(repository, 'getDisputes').mockRejectedValue(new Error('network down'))
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/disputes')

    await expectRetryableError('Disputes could not be loaded.', () => getDisputes.mock.calls.length)
  })

  it('shows a retryable error state when finance data cannot be loaded', async () => {
    const getTournaments = vi.spyOn(repository, 'getTournaments').mockRejectedValue(new Error('network down'))
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/finance')

    await expectRetryableError('Finance data could not be loaded.', () => getTournaments.mock.calls.length)
  })

  it('shows a retryable error state when announcements cannot be loaded', async () => {
    const getNotifications = vi.spyOn(repository, 'getNotifications').mockRejectedValue(new Error('network down'))
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/content')

    await expectRetryableError('Announcements could not be loaded.', () => getNotifications.mock.calls.length)
  })

  it('does not show an error state for an empty but successful announcements result', async () => {
    vi.spyOn(repository, 'getNotifications').mockResolvedValue([])
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/content')

    expect(await screen.findByText('No announcements yet')).toBeInTheDocument()
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument()
  })

  it('shows a retryable error state when staff assignments cannot be loaded', async () => {
    const getStaffAssignments = vi.spyOn(repository, 'getStaffAssignments').mockRejectedValue(new Error('network down'))
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/staff')

    await expectRetryableError('Staff assignments could not be loaded.', () => getStaffAssignments.mock.calls.length)
  })

  it('shows a retryable error state when the activity log cannot be loaded', async () => {
    const getAdminAudit = vi.spyOn(repository, 'getAdminAudit').mockRejectedValue(new Error('network down'))
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/audit')

    await expectRetryableError('Activity log could not be loaded.', () => getAdminAudit.mock.calls.length)
  })

  it('does not show an error state for an empty but successful activity log', async () => {
    vi.spyOn(repository, 'getAdminAudit').mockResolvedValue([])
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/audit')

    expect((await screen.findAllByText('No activity yet')).length).toBeGreaterThan(0)
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument()
  })

  it('shows a retryable error state when approval requests cannot be loaded', async () => {
    const getApprovalRequests = vi.spyOn(repository, 'getApprovalRequests').mockRejectedValue(new Error('network down'))
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/approvals')

    await expectRetryableError('Approval requests could not be loaded.', () => getApprovalRequests.mock.calls.length)
  })

  it('does not show an error state for an empty but successful approval queue', async () => {
    vi.spyOn(repository, 'getApprovalRequests').mockResolvedValue([])
    useAuth.setState({ role: 'admin' })

    renderAdmin('/admin/approvals')

    expect(await screen.findByText('No approval requests')).toBeInTheDocument()
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument()
  })
})
