import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repository } from '@/data'
import { games as gameFixtures } from '@/data/fixtures/games'
import { players as playerFixtures } from '@/data/fixtures/players'
import { tournaments as tournamentFixtures } from '@/data/fixtures/tournaments'
import { resetDemoWallet } from '@/lib/demoPayments'
import { TournamentDetailPage, TournamentsPage } from '@/pages/TournamentsPage'
import { useAuth } from '@/store/useAuth'
import type { Tournament } from '@/types'

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.defineProperty(globalThis, 'ResizeObserver', { value: ResizeObserverStub, writable: true })

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const source = readFileSync(path.join(repoRoot, 'src/pages/TournamentsPage.tsx'), 'utf8')

// Registration must still be open when this suite runs against the real clock.
const paid = {
  ...tournamentFixtures.find((item) => item.id === 't_inferno')!,
  registrationDeadline: '2035-01-01T18:00:00Z',
}
const checkInTournament = tournamentFixtures.find((item) => item.id === 't_kraken')!
const PLAYER = 'p_redesign'

const room = {
  roomId: 'arena-7',
  joinLink: 'https://play.tretmax.local/join/arena-7',
  opensAt: checkInTournament.startDate,
  closesAt: checkInTournament.endDate,
  available: true,
}
const receipt = {
  id: 'rcpt_redesign',
  tournamentId: checkInTournament.id,
  playerId: 'p_you',
  code: 'TMX-redesign-CODE',
  issuedAt: checkInTournament.startDate,
}

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

function renderList() {
  return wrap(
    <MemoryRouter>
      <TournamentsPage />
    </MemoryRouter>,
  )
}

function renderDetail(tournament: Tournament, url = `/tournaments/${tournament.id}`) {
  vi.mocked(repository.getTournament).mockResolvedValue(tournament)
  return wrap(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/tournaments/:tournamentId" element={<TournamentDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

function signIn(playerId: string | null) {
  useAuth.setState({
    playerId,
    email: playerId ? `${playerId}@tretmax.local` : null,
    role: 'player',
    handle: playerId,
  })
}

beforeEach(() => {
  localStorage.clear()
  resetDemoWallet(PLAYER)
  resetDemoWallet()
  signIn(null)
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: query.includes('reduced-motion'),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  )
  vi.spyOn(repository, 'getGames').mockResolvedValue(gameFixtures)
  vi.spyOn(repository, 'getTournaments').mockResolvedValue(tournamentFixtures)
  vi.spyOn(repository, 'getPlayers').mockResolvedValue(playerFixtures)
  vi.spyOn(repository, 'getTournament').mockResolvedValue(paid)
  vi.spyOn(repository, 'getMatches').mockResolvedValue([])
  vi.spyOn(repository, 'getJoinDetails').mockResolvedValue(room)
  vi.spyOn(repository, 'getCheckInReceipt').mockResolvedValue(receipt)
  vi.spyOn(repository, 'getStandingSnapshots').mockResolvedValue([])
  vi.spyOn(repository, 'registerForTournament').mockRejectedValue(new Error('Insufficient demo balance.'))
})

afterEach(() => {
  vi.restoreAllMocks()
  signIn(null)
  resetDemoWallet(PLAYER)
  resetDemoWallet()
  localStorage.clear()
})

describe('tournaments redesign source guards', () => {
  it('uses token surfaces, radii and muted text without legacy washes', () => {
    expect(source).toContain('bg-panel')
    expect(source).toContain('bg-surface')
    expect(source).toContain('border-line')
    expect(source).toMatch(/rounded-r4/)
    expect(source).toMatch(/rounded-r5/)

    expect(source).not.toMatch(/glass|blur-|backdrop-blur|bg-gradient|gradient-|obsidian/i)
    expect(source).not.toContain('bg-canvas/85')
    expect(source).not.toContain('divider-gradient')
    expect(source).not.toContain('bg-raised')
    expect(source).not.toMatch(/rounded-(?:lg|xl|2xl|3xl)\b/)
  })

  it('reserves accent for primary actions', () => {
    expect(source).not.toContain('tone="accent"')
    expect(source).not.toMatch(/text-accent/)
    expect(source).not.toMatch(/border-accent/)
    expect(source).not.toMatch(/bg-accent\/10/)
    expect(source).not.toContain("'accent'")

    // Primary actions remain: they keep their labels and the design-system button.
    for (const label of ['Pay entry fee (demo)', 'Register now', 'Check in now', 'Sign in to register']) {
      expect(source).toContain(label)
    }
    expect(source).toContain('focus-visible:ring-accent')
  })

  it('preserves the required hooks and every protected copy string', () => {
    for (const hook of [
      'data-entry-fee-status',
      'data-deposit-prompt',
      'data-deposit-status',
      'data-room-details',
      'data-checkin-receipt',
      'data-checkin-summary',
    ]) {
      expect(source, `missing hook ${hook}`).toContain(hook)
    }

    for (const copy of [
      'Competition hub',
      'Find your next event',
      'Search tournaments...',
      'All games',
      'All formats',
      'Any entry',
      'All events',
      'Registering',
      'Check-in',
      'Live now',
      'Event completed',
      'No tournaments match those filters',
      'Try clearing a filter or exploring a different game.',
      'Clear filters',
      'All tournaments',
      'Room &amp; join details',
      'Room details not published yet',
      'Check-in receipt',
      'Your receipt will appear after check-in.',
      'Tournament rules',
      'Eligibility',
      'View demo wallet',
      'Check in now',
      'Register now',
      'Registration closed',
      'No real charge is made and no payment provider is connected.',
    ]) {
      expect(source, `missing copy ${copy}`).toContain(copy)
    }
  })
})

describe('tournaments list redesign', () => {
  it('restyles the filter controls with token surfaces, radii and visible focus', () => {
    renderList()

    const search = screen.getByLabelText('Search tournaments')
    expect(search).toHaveClass('rounded-r4', 'border-line')
    for (const label of ['Filter by game', 'Filter by format', 'Filter by entry type']) {
      expect(screen.getByLabelText(label)).toHaveClass('rounded-r4', 'border-line')
    }

    const filterPanel = search.closest('.panel') as HTMLElement
    expect(filterPanel).toHaveClass('rounded-r5', 'border-line', 'bg-panel')

    const active = screen.getByRole('button', { name: 'All events' })
    expect(active).toHaveAttribute('aria-pressed', 'true')
    expect(active).toHaveClass('rounded-r4', 'border-line', 'bg-surface', 'text-text')
    expect(active).toHaveClass('focus-visible:ring-2', 'focus-visible:ring-accent')
    expect(active.className).not.toMatch(/bg-accent|text-accent/)

    const inactive = screen.getByRole('button', { name: 'Registering' })
    expect(inactive).toHaveAttribute('aria-pressed', 'false')
    expect(inactive).toHaveClass('rounded-r4', 'border-line', 'bg-panel', 'text-muted')
    expect(inactive).toHaveClass('focus-visible:ring-2', 'focus-visible:ring-accent')
  })

  it('keeps the list copy, filters, game art and responsive grid', async () => {
    renderList()

    expect(screen.getByRole('heading', { level: 1, name: 'Find your next event' })).toHaveClass('font-display', 'text-text')
    expect(screen.getByText(/Compare entry costs, schedules and open slots/)).toHaveClass('text-muted')
    expect(screen.getByText('Competition hub')).toBeInTheDocument()

    await waitFor(() => expect(screen.getByText(/tournaments found/)).toBeInTheDocument())
    expect(document.querySelectorAll('[data-game-art]').length).toBeGreaterThan(0)

    const grid = document.querySelector('[class~="lg:grid-cols-3"]') as HTMLElement
    expect(grid).not.toBeNull()
    expect(grid).toHaveClass('grid', 'sm:grid-cols-2', 'lg:grid-cols-3')

    fireEvent.click(screen.getByRole('button', { name: 'Live now' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Live now' })).toHaveAttribute('aria-pressed', 'true'))
  })
})

describe('tournament detail redesign', () => {
  it('restyles panels, tabs and secondary links with tokens', async () => {
    signIn(PLAYER)
    renderDetail(paid)

    await screen.findByRole('heading', { name: paid.title })
    const about = screen.getByRole('heading', { name: 'About this event' }).closest('.panel') as HTMLElement
    expect(about).toHaveClass('rounded-r5', 'border-line', 'bg-panel')

    const tabs = screen.getByRole('tablist', { name: 'Tournament details' })
    for (const tab of within(tabs).getAllByRole('tab')) {
      expect(tab).toHaveClass('rounded-r4', 'focus-visible:ring-2', 'focus-visible:ring-accent')
      expect(tab.className).not.toMatch(/text-accent/)
    }

    for (const entryLabel of screen.getAllByText('Entry')) {
      expect(entryLabel).toHaveClass('text-muted')
    }

    const walletLink = await screen.findByRole('link', { name: 'View demo wallet' })
    expect(walletLink).toHaveClass('rounded-r4', 'text-muted')
    expect(walletLink.className).not.toMatch(/text-accent/)
    expect(walletLink).toHaveAttribute('href', '/wallet')
  })

  it('keeps the five tabs, demo deposit flow and all protected live hooks', async () => {
    signIn(PLAYER)
    renderDetail(paid)

    await screen.findByRole('heading', { name: paid.title })
    for (const name of ['Overview', 'Stages', 'Matches', 'Participants', 'Rules']) {
      expect(screen.getByRole('tab', { name })).toBeInTheDocument()
    }

    expect(document.querySelector('[data-deposit-prompt]')).toBeInTheDocument()
    expect(screen.getByText(/short by UGX 8,000/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deposit UGX 8,000 with MTN (demo)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deposit UGX 8,000 with Airtel (demo)' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Pay entry fee (demo)' }))
    expect(await screen.findByText('Insufficient demo balance.')).toBeInTheDocument()
    expect(document.querySelector('[data-entry-fee-status]')).toHaveTextContent('Insufficient demo balance.')

    fireEvent.click(screen.getByRole('button', { name: 'Deposit UGX 8,000 with MTN (demo)' }))
    expect(await screen.findByText(/Demo deposit via MTN Mobile Money recorded \(demo\)/)).toBeInTheDocument()
    expect(document.querySelector('[data-deposit-status]')).toHaveTextContent(/Demo balance/)

    const roomPanel = document.querySelector('[data-room-details]') as HTMLElement
    expect(roomPanel).not.toBeNull()
    expect(within(roomPanel).getByRole('heading', { name: 'Room & join details' })).toBeInTheDocument()
    expect(within(roomPanel).getByText('arena-7')).toBeInTheDocument()

    const receiptPanel = document.querySelector('[data-checkin-receipt]') as HTMLElement
    expect(receiptPanel).not.toBeNull()
    expect(within(receiptPanel).getByRole('heading', { name: 'Check-in receipt' })).toBeInTheDocument()
    expect(within(receiptPanel).getByText(receipt.code)).toBeInTheDocument()
  })

  it('keeps the checked-in summary and its copy on a token surface', async () => {
    signIn('p_you')
    renderDetail(checkInTournament)

    const summary = await waitFor(() => {
      const node = document.querySelector('[data-checkin-summary]')
      expect(node).toBeInTheDocument()
      return node as HTMLElement
    })
    expect(summary).toHaveClass('rounded-r4', 'border-info/40')
    expect(summary).toHaveTextContent('Checked in')
    expect(summary).toHaveTextContent('Room:')
    expect(summary).toHaveTextContent('Receipt code:')
    expect(summary).toHaveTextContent(receipt.code)
    expect(within(summary).getByRole('button', { name: 'Copy join link' })).toBeInTheDocument()
    expect(within(summary).getByRole('button', { name: 'Copy receipt code' })).toBeInTheDocument()
  })
})
