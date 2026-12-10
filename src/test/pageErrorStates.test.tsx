import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repository } from '@/data'
import { getDemoWallet } from '@/lib/demoPayments'
import { DashboardPage } from '@/pages/DashboardPage'
import { GamesPage } from '@/pages/GamesPage'
import { LeaderboardsPage } from '@/pages/LeaderboardsPage'
import { WalletPage } from '@/pages/WalletPage'
import { useAuth } from '@/store/useAuth'

vi.mock('@/lib/demoPayments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/demoPayments')>()
  return { ...actual, getDemoWallet: vi.fn(actual.getDemoWallet) }
})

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

async function expectRetryableError(message: string, primaryCallCount: () => number) {
  expect(await screen.findByText(message)).toBeInTheDocument()
  expect(screen.getByText('Something went wrong')).toBeInTheDocument()
  const callsBeforeRetry = primaryCallCount()
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(primaryCallCount()).toBeGreaterThan(callsBeforeRetry))
}

beforeEach(() => {
  localStorage.clear()
  useAuth.setState({ playerId: 'p_you', email: 'player@tretmax.local', role: 'player', handle: 'You' })
  vi.mocked(getDemoWallet).mockImplementation((playerId) => ({
    playerId: playerId ?? 'p_you',
    balance: 0,
    transactions: [],
  }))
})

afterEach(() => {
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })
  localStorage.clear()
})

describe('retryable error states on data pages', () => {
  it('shows a retryable error state when games cannot be loaded', async () => {
    const getGames = vi.spyOn(repository, 'getGames').mockRejectedValue(new Error('network down'))
    vi.spyOn(repository, 'getTournaments').mockResolvedValue([])

    renderPage(<GamesPage />)

    await expectRetryableError('Games could not be loaded.', () => getGames.mock.calls.length)
  })

  it('does not show an error state for an empty but successful games result', async () => {
    vi.spyOn(repository, 'getGames').mockResolvedValue([])
    vi.spyOn(repository, 'getTournaments').mockResolvedValue([])

    renderPage(<GamesPage />)

    expect(await screen.findByText('No games match this filter')).toBeInTheDocument()
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument()
  })

  it('shows a retryable error state when leaderboards cannot be loaded', async () => {
    const getLeaderboards = vi.spyOn(repository, 'getLeaderboards').mockRejectedValue(new Error('network down'))
    vi.spyOn(repository, 'getPlayers').mockResolvedValue([])
    vi.spyOn(repository, 'getTeams').mockResolvedValue([])
    vi.spyOn(repository, 'getGames').mockResolvedValue([])

    renderPage(<LeaderboardsPage />)

    await expectRetryableError('Leaderboards could not be loaded.', () => getLeaderboards.mock.calls.length)
  })

  it('shows a retryable error state when dashboard data cannot be loaded', async () => {
    const getPlayer = vi.spyOn(repository, 'getPlayer').mockRejectedValue(new Error('network down'))
    vi.spyOn(repository, 'getTournaments').mockResolvedValue([])
    vi.spyOn(repository, 'getTeams').mockResolvedValue([])
    vi.spyOn(repository, 'getActivity').mockResolvedValue([])
    vi.spyOn(repository, 'getResultSubmissions').mockResolvedValue([])
    vi.spyOn(repository, 'getNotifications').mockResolvedValue([])
    vi.spyOn(repository, 'getStaffAssignments').mockResolvedValue([])
    vi.spyOn(repository, 'getTeamMemberships').mockResolvedValue([])

    renderPage(<DashboardPage />)

    await expectRetryableError('Dashboard data could not be loaded.', () => getPlayer.mock.calls.length)
  })

  it('shows a retryable error state when the demo wallet cannot be loaded', async () => {
    vi.mocked(getDemoWallet).mockImplementation(() => {
      throw new Error('storage unavailable')
    })

    renderPage(<WalletPage />)

    await expectRetryableError('Demo wallet could not be loaded.', () => vi.mocked(getDemoWallet).mock.calls.length)
  })
})
