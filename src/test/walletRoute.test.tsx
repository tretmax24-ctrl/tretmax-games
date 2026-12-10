import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '@/app/App'
import { AppShell } from '@/components/layout/AppShell'
import { useAuth } from '@/store/useAuth'

const BANNER = 'Demo only — no money moves. No payment provider is connected.'

function renderShell() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <AppShell><div /></AppShell>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })
  window.history.pushState({}, '', '/')
})

describe('wallet demo route and navigation', () => {
  it('serves the wallet page at /wallet for a signed-in player', async () => {
    useAuth.setState({ playerId: 'p_you', email: 'you@tretmax.local', role: 'player', handle: 'You' })
    window.history.pushState({}, '', '/wallet')

    render(<App />)

    expect(await screen.findByRole('heading', { name: 'Wallet (demo)' })).toBeInTheDocument()
    expect(screen.getByText(BANNER)).toBeInTheDocument()
  })

  it('keeps /wallet behind the same sign-in gate as other account surfaces', async () => {
    window.history.pushState({}, '', '/wallet')

    render(<App />)

    expect(await screen.findByText('Sign in to continue')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Wallet (demo)' })).not.toBeInTheDocument()
  })

  it('links Wallet (demo) from the account menu without changing primary or mobile nav order', () => {
    useAuth.setState({ playerId: 'p_you', email: 'you@tretmax.local', role: 'player', handle: 'You' })
    renderShell()

    fireEvent.click(screen.getByRole('button', { name: 'Open account menu' }))
    const menu = within(screen.getByRole('menu'))
    expect(menu.getByRole('menuitem', { name: 'Wallet (demo)' })).toHaveAttribute('href', '/wallet')

    const labels = (name: string) =>
      within(screen.getByRole('navigation', { name }))
        .getAllByRole('link')
        .map((link) => link.textContent)
    expect(labels('Primary navigation')).toEqual(['Home', 'Games', 'Tournaments', 'Leaderboards', 'Help'])

    fireEvent.click(screen.getByRole('button', { name: 'Toggle navigation' }))
    expect(labels('Mobile navigation')).toEqual(['Home', 'Games', 'Tournaments', 'Leaderboards', 'Help', 'Dashboard'])
  })
})
