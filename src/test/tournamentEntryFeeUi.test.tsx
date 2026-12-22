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

// Keep the open-registration cases ahead of the real clock so the suite does not
// start failing once the seed fixture dates pass.
const openForRegistration = (tournament: Tournament): Tournament => ({
  ...tournament,
  registrationDeadline: '2035-01-01T18:00:00Z',
  startDate: '2035-01-02T10:00:00Z',
  endDate: '2035-01-03T20:00:00Z',
})
const paid = openForRegistration(tournamentFixtures.find((item) => item.id === 't_inferno')!)
const free = openForRegistration(tournamentFixtures.find((item) => item.id === 't_kampala')!)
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
  resetDemoWallet(PLAYER)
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
  resetDemoWallet(PLAYER)
  resetDemoWallet()
  localStorage.clear()
})

describe('tournament demo entry fee', () => {
  it('records a demo entry fee before registering an eligible paid entrant', async () => {
    signIn(PLAYER)
    await simulateTransaction({ type: 'deposit', amount: 8000, label: 'Demo deposit' }, PLAYER)

    renderDetail()

    const pay = await screen.findByRole('button', { name: 'Pay entry fee (demo)' })
    expect(pay).toBeEnabled()
    fireEvent.click(pay)

    expect(await screen.findByText('Entry fee recorded (demo). Registration confirmed.')).toBeInTheDocument()
    expect(repository.registerForTournament).toHaveBeenCalledWith(paid.id, PLAYER)
    const wallet = getDemoWallet(PLAYER)
    expect(wallet.balance).toBe(0)
    expect(wallet.transactions.map((transaction) => transaction.type)).toEqual(['deposit', 'entry_fee'])
    expect(wallet.transactions[1]).toMatchObject({
      type: 'entry_fee',
      amount: 8000,
      settlement: 'prepaid',
      label: expect.stringContaining('Inferno Solo Series'),
    })
    expect(await screen.findByText('You are registered')).toBeInTheDocument()
  })

  it('exposes a polite live status for the entry-fee result', async () => {
    signIn(PLAYER)
    await simulateTransaction({ type: 'deposit', amount: 8000, label: 'Demo deposit' }, PLAYER)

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
    expect(getDemoWallet(PLAYER).transactions).toHaveLength(0)
    expect(screen.queryByText('You are registered')).not.toBeInTheDocument()
  })

  it('shows both demo deposit providers and no venue control when the wallet is short', async () => {
    signIn(PLAYER)
    await simulateTransaction({ type: 'deposit', amount: 3000, label: 'Demo deposit' }, PLAYER)

    renderDetail()

    expect(await screen.findByRole('button', { name: 'Deposit UGX 5,000 with MTN (demo)' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Deposit UGX 5,000 with Airtel (demo)' })).toBeEnabled()
    expect(screen.getByText(/MTN Mobile Money/)).toBeInTheDocument()
    expect(screen.getByText(/Airtel Money/)).toBeInTheDocument()
    expect(screen.getByText(/short by UGX 5,000/)).toBeInTheDocument()
    expect(screen.getByText(/short by UGX 5,000/).closest('[aria-live="polite"]')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /venue/i })).not.toBeInTheDocument()
    expect(repository.registerForTournament).not.toHaveBeenCalled()
  })

  it('credits only the MTN shortfall without registering the player', async () => {
    signIn(PLAYER)
    await simulateTransaction({ type: 'deposit', amount: 3000, label: 'Demo deposit' }, PLAYER)

    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: 'Deposit UGX 5,000 with MTN (demo)' }))

    expect(await screen.findByText(/Demo deposit via MTN Mobile Money recorded \(demo\)/)).toBeInTheDocument()
    expect(screen.getByText(/Demo balance: UGX 8,000/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Deposit UGX .* with (MTN|Airtel) \(demo\)/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pay entry fee (demo)' })).toBeEnabled()
    expect(repository.registerForTournament).not.toHaveBeenCalled()
    const wallet = getDemoWallet(PLAYER)
    expect(wallet.balance).toBe(8000)
    expect(wallet.transactions.map((transaction) => transaction.type)).toEqual(['deposit', 'deposit'])
    expect(wallet.transactions[1]).toMatchObject({
      type: 'deposit',
      amount: 5000,
      label: 'Demo deposit via MTN Mobile Money',
      playerId: PLAYER,
    })
    expect(screen.queryByText('You are registered')).not.toBeInTheDocument()
  })

  it('credits only the Airtel shortfall and leaves registration pending', async () => {
    signIn(PLAYER)

    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: 'Deposit UGX 8,000 with Airtel (demo)' }))

    expect(await screen.findByText(/Demo deposit via Airtel Money recorded \(demo\)/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Deposit UGX .* with (MTN|Airtel) \(demo\)/ })).not.toBeInTheDocument()
    expect(repository.registerForTournament).not.toHaveBeenCalled()
    const wallet = getDemoWallet(PLAYER)
    expect(wallet.balance).toBe(8000)
    expect(wallet.transactions).toHaveLength(1)
    expect(wallet.transactions[0]).toMatchObject({
      type: 'deposit',
      amount: 8000,
      label: 'Demo deposit via Airtel Money',
      playerId: PLAYER,
    })
    expect(screen.queryByText('You are registered')).not.toBeInTheDocument()
  })

  it('registers with the pay control after a demo deposit', async () => {
    signIn(PLAYER)

    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: 'Deposit UGX 8,000 with Airtel (demo)' }))
    expect(await screen.findByText(/Demo deposit via Airtel Money recorded \(demo\)/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Pay entry fee (demo)' }))

    expect(await screen.findByText('Entry fee recorded (demo). Registration confirmed.')).toBeInTheDocument()
    expect(repository.registerForTournament).toHaveBeenCalledWith(paid.id, PLAYER)
    expect(getDemoWallet(PLAYER).balance).toBe(0)
    expect(await screen.findByText('You are registered')).toBeInTheDocument()
  })

  it('reports a registration failure after the demo entry fee has been debited', async () => {
    signIn(PLAYER)
    await simulateTransaction({ type: 'deposit', amount: 8000, label: 'Demo deposit' }, PLAYER)
    vi.spyOn(repository, 'registerForTournament').mockRejectedValue(new Error('Registration could not be completed.'))

    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: 'Pay entry fee (demo)' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Registration could not be completed.')
    expect(screen.queryByText('You are registered')).not.toBeInTheDocument()
    const wallet = getDemoWallet(PLAYER)
    expect(wallet.balance).toBe(0)
    expect(wallet.transactions.map((transaction) => transaction.type)).toEqual(['deposit', 'entry_fee'])
  })

  it('links the paid entry panel to the demo wallet and explains the demo-only flow', async () => {
    signIn(PLAYER)

    renderDetail()

    expect(await screen.findByRole('link', { name: 'View demo wallet' })).toHaveAttribute('href', '/wallet')
    expect(screen.getByText(/Pay entry fee \(demo\) uses your demo wallet/)).toBeInTheDocument()
    expect(screen.getByText(/No real charge is made/)).toBeInTheDocument()
    expect(screen.getByText(/Pay entry fee \(demo\) uses your demo wallet.*no payment provider is connected/i)).toBeInTheDocument()
  })

  it('hides the pay and deposit controls for a player who is already registered', async () => {
    currentTournament = registered
    signIn('p_you')

    renderDetail()

    expect(await screen.findByText('You are registered')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pay entry fee (demo)' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Deposit UGX .* \(demo\)/ })).not.toBeInTheDocument()
  })

  it('keeps the free registration flow and hides the pay and deposit controls when there is no fee', async () => {
    currentTournament = free
    signIn(PLAYER)

    renderDetail()

    expect(await screen.findByRole('button', { name: 'Register now' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Pay entry fee (demo)' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Deposit UGX .* \(demo\)/ })).not.toBeInTheDocument()
  })

  it('shows registration closed up front when the deadline has passed, without offering register', async () => {
    currentTournament = { ...free, registrationDeadline: '2020-01-01T18:00:00Z' }
    signIn(PLAYER)

    renderDetail()

    expect(await screen.findByRole('button', { name: 'Registration closed' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Register now' })).not.toBeInTheDocument()
  })

  it('offers sign-in instead of pay or deposit controls to a visitor', async () => {
    useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })

    renderDetail()

    expect(await screen.findByRole('link', { name: 'Sign in to register' })).toHaveAttribute('href', '/auth')
    expect(screen.queryByRole('button', { name: 'Pay entry fee (demo)' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Deposit UGX .* \(demo\)/ })).not.toBeInTheDocument()
  })

  it('labels the detail header Registration closed once the deadline has passed', async () => {
    currentTournament = { ...free, registrationDeadline: '2020-01-01T18:00:00Z' }
    signIn(PLAYER)

    renderDetail()

    expect(await screen.findByRole('heading', { name: currentTournament.title })).toBeInTheDocument()
    expect(screen.queryByText('Registration open')).not.toBeInTheDocument()
    expect(screen.getAllByText('Registration closed').length).toBeGreaterThanOrEqual(2)
  })

  it('shows the closed state instead of sign-in to a visitor when registration has ended', async () => {
    currentTournament = { ...free, registrationDeadline: '2020-01-01T18:00:00Z' }
    useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })

    renderDetail()

    expect(await screen.findByRole('button', { name: 'Registration closed' })).toBeDisabled()
    expect(screen.queryByRole('link', { name: 'Sign in to register' })).not.toBeInTheDocument()
  })

  it('shows Event completed instead of sign-in to a visitor on a completed event', async () => {
    currentTournament = tournamentFixtures.find((item) => item.id === 't_legacy')!
    useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })

    renderDetail()

    expect(await screen.findByRole('button', { name: 'Event completed' })).toBeDisabled()
    expect(screen.queryByRole('link', { name: 'Sign in to register' })).not.toBeInTheDocument()
  })
})
