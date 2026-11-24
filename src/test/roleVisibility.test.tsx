import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repository } from '@/data'
import { resultSubmissions } from '@/data/fixtures/admin'
import { notifications as notificationFixtures } from '@/data/fixtures/notifications'
import { players as playerFixtures } from '@/data/fixtures/players'
import { tournaments as tournamentFixtures } from '@/data/fixtures/tournaments'
import { AppShell } from '@/components/layout/AppShell'
import { DashboardPage } from '@/pages/DashboardPage'
import { ProfilePage } from '@/pages/ProfilePage'
import { useAuth } from '@/store/useAuth'

function wrap(children: React.ReactNode) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  )
}

beforeEach(() => {
  localStorage.clear()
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
  useAuth.setState({ playerId: 'p_you', email: 'you@tretmax.local', role: 'admin', handle: 'you' })
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('role visibility', () => {
  it('shows the account role without a role-preview or bypass control', () => {
    render(wrap(<AppShell><div /></AppShell>))

    fireEvent.click(screen.getByRole('button', { name: 'Open account menu' }))
    const menu = within(screen.getByRole('menu'))
    expect(menu.getByText('Owner / Super Admin', { selector: '[data-role-label] *' })).toBeInTheDocument()
    expect(menu.queryByLabelText('Preview role')).toBeNull()
    expect(menu.getByRole('menuitem', { name: 'Operations console' })).toHaveAttribute('href', '/admin/overview')
    expect(menu.getByRole('menuitem', { name: 'Account settings' })).toHaveAttribute('href', '/settings')
    expect(within(screen.getByRole('navigation', { name: 'Primary navigation' }))
      .queryByRole('link', { name: 'Account settings' })).toBeNull()
  })

  it('shows role, access level and permissions derived from repository memberships', async () => {
    useAuth.setState({ playerId: 'p_you', role: 'player' })
    render(wrap(<ProfilePage />))

    await waitFor(() => expect(screen.getByText('Access & permissions')).toBeInTheDocument())
    await waitFor(() => expect(screen.getByText('Team Captain')).toBeInTheDocument())
    expect(screen.getByText('Access level')).toBeInTheDocument()
    expect(screen.getByText('Team')).toBeInTheDocument()
    expect(screen.getByText(/team\.manage/)).toBeInTheDocument()
  })

  it('shows verification status from the player record', async () => {
    useAuth.setState({ playerId: 'p_you', role: 'player' })
    vi.spyOn(repository, 'getPlayer').mockResolvedValue({ ...playerFixtures[0], verified: true })

    render(wrap(<ProfilePage />))

    expect(await screen.findByText('Verified')).toBeInTheDocument()
  })

  it('offers only repository-backed identity fields in the editor', async () => {
    render(wrap(<ProfilePage />))

    fireEvent.click(await screen.findByRole('button', { name: /Edit profile/i }))
    expect(screen.getByLabelText('Handle')).toBeInTheDocument()
    expect(screen.getByLabelText('Display name')).toBeInTheDocument()
    expect(screen.getByLabelText('City')).toBeInTheDocument()
    expect(screen.getByLabelText('Bio')).toBeInTheDocument()
    expect(screen.getByLabelText('Profile picture')).toBeInTheDocument()
    expect(screen.queryByText('Profile visibility')).toBeNull()
  })
})

describe('dashboard operations queue', () => {
  it('derives KPI values from query data and animates each number once', async () => {
    vi.spyOn(repository, 'getPlayer').mockResolvedValue(playerFixtures[0])
    vi.spyOn(repository, 'getTournaments').mockResolvedValue([
      {
        ...tournamentFixtures[0],
        id: 't_ops',
        status: 'live',
        registeredPlayerIds: ['p_you', 'p_2'],
        checkedInPlayerIds: ['p_you'],
      },
    ])
    vi.spyOn(repository, 'getTeams').mockResolvedValue([])
    vi.spyOn(repository, 'getActivity').mockResolvedValue([])
    vi.spyOn(repository, 'getMatches').mockResolvedValue([])
    vi.spyOn(repository, 'getResultSubmissions').mockResolvedValue(resultSubmissions.slice(0, 2))
    vi.spyOn(repository, 'getNotifications').mockResolvedValue(notificationFixtures.slice(0, 3))
    useAuth.setState({ playerId: 'p_you', email: 'operator@tretmax.local', role: 'player', handle: 'KampalaKid' })

    render(wrap(<DashboardPage />))

    await waitFor(() => {
      const cards = Array.from(document.querySelectorAll('[data-dashboard-kpi]'))
      expect(cards).toHaveLength(4)
      const values = Object.fromEntries(
        cards.map((card) => [
          card.getAttribute('data-dashboard-kpi'),
          card.querySelector('[data-animated-number]')?.textContent,
        ]),
      )
      expect(values).toEqual({
        'check-ins-due': '1',
        'live-events': '1',
        'pending-review': '2',
        'unread-alerts': '3',
      })
    })
  })
})
