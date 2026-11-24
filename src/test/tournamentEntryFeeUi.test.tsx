import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repository } from '@/data'
import { tournaments as tournamentFixtures } from '@/data/fixtures/tournaments'
import { getDemoWallet, resetDemoWallet, simulateTransaction } from '@/lib/demoPayments'
import { TournamentDetailPage } from '@/pages/TournamentsPage'
import { useAuth } from '@/store/useAuth'
import type { Tournament } from '@/types'

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.defineProperty(globalThis, 'ResizeObserver', { value: ResizeObserverStub, writable: true })

const paid = tournamentFixtures.find((item) => item.id === 't_inferno')!
const free = tournamentFixtures.find((item) => item.id === 't_kampala')!
const registered = tournamentFixtures.find((item) => item.id === 't_kraken')!
const PLAYER = 'p_9'

let currentTournament: Tournament

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

function renderDetail() {
  return wrap(
    <MemoryRouter initialEntries={[`/tournaments/${currentTournament.id}`]}>
      <Routes>
        <Route path="/tournaments/:tournamentId" element={<TournamentDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

function signIn(playerId: string) {
  useAuth.setState({ playerId, email: `${playerId}@tretmax.local`, role: 'player', handle: playerId })
}

beforeEach(() => {
  resetDemoWallet()
  localStorage.clear()
  currentTournament = paid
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
  vi.spyOn(repository, 'getTournament').mockImplementation(async () => ({ ...currentTournament }))
  vi.spyOn(repository, 'getMatches').mockResolvedValue([])
  vi.spyOn(repository, 'getPlayers').mockResolvedValue([])
  vi.spyOn(repository, 'getJoinDetails').mockResolvedValue({
    roomId: '',
    joinLink: '',
    opensAt: currentTournament.startDate,
    closesAt: currentTournament.endDate,
    available: false,
  })
  vi.spyOn(repository, 'getCheckInReceipt').mockResolvedValue(undefined)
  vi.spyOn(repository, 'getStandingSnapshots').mockResolvedValue([])
  vi.spyOn(repository, 'getNotifications').mockResolvedValue([])
  vi.spyOn(repository, 'getStaffAssignments').mockResolvedValue([])
  vi.spyOn(repository, 'getTeamMemberships').mockResolvedValue([])
  vi.spyOn(repository, 'registerForTournament').mockImplementation(async (_id, playerId) => {
    currentTournament = {
      ...currentTournament,
      registeredPlayerIds: [...currentTournament.registeredPlayerIds, playerId],
      currentParticipants: currentTournament.currentParticipants + 1,
    }
    return { ...currentTournament }
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })
  resetDemoWallet()
  localStorage.clear()
})

describe('tournament demo entry fee', () => {
  it('records a demo entry fee before registering an eligible paid entrant', async () => {
    signIn(PLAYER)
    await simulateTransaction({ type: 'deposit', amount: 8000, label: 'Demo deposit' })

    renderDetail()

    const pay = await screen.findByRole('button', { name: 'Pay entry fee (demo)' })
    expect(pay).toBeEnabled()
    fireEvent.click(pay)

    expect(await screen.findByText('Entry fee recorded (demo). Registration confirmed.')).toBeInTheDocument()
    expect(repository.registerForTournament).toHaveBeenCalledWith(paid.id, PLAYER)
    const wallet = getDemoWallet()
    expect(wallet.balance).toBe(0)
    expect(wallet.transactions.map((transaction) => transaction.type)).toEqual(['deposit', 'entry_fee'])
    expect(wallet.transactions[1]).toMatchObject({
      type: 'entry_fee',
      amount: 8000,
      label: expect.stringContaining('Inferno Solo Series'),
    })
    expect(await screen.findByText('You are registered')).toBeInTheDocument()
  })

  it('exposes a polite live status for the entry-fee result', async () => {
    signIn(PLAYER)
    await simulateTransaction({ type: 'deposit', amount: 8000, label: 'Demo deposit' })

    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: 'Pay entry fee (demo)' }))
    const status = await screen.findByText(/Entry fee recorded \(demo\)/)
    expect(status.closest('[role="status"]')).toHaveAttribute('aria-live', 'polite')
  })

  it('blocks registration with an inline error when the demo balance cannot cover the fee', async () => {
    signIn(PLAYER)

    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: 'Pay entry fee (demo)' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Insufficient demo balance.')
    expect(document.querySelector('[data-entry-fee-status]')).toHaveTextContent('Insufficient demo balance.')
    expect(repository.registerForTournament).not.toHaveBeenCalled()
    expect(getDemoWallet().transactions).toHaveLength(0)
    expect(screen.queryByText('You are registered')).not.toBeInTheDocument()
  })

  it('hides the pay control for a player who is already registered', async () => {
    currentTournament = registered
    signIn('p_you')

    renderDetail()

    expect(await screen.findByText('You are registered')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pay entry fee (demo)' })).not.toBeInTheDocument()
  })

  it('keeps the free registration flow and hides the pay control when there is no fee', async () => {
    currentTournament = free
    signIn(PLAYER)

    renderDetail()

    expect(await screen.findByRole('button', { name: 'Register now' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Pay entry fee (demo)' })).not.toBeInTheDocument()
  })

  it('offers sign-in instead of a pay control to a visitor', async () => {
    useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })

    renderDetail()

    expect(await screen.findByRole('link', { name: 'Sign in to register' })).toHaveAttribute('href', '/auth')
    expect(screen.queryByRole('button', { name: 'Pay entry fee (demo)' })).not.toBeInTheDocument()
  })
})
