import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repository } from '@/data'
import { resultSubmissions } from '@/data/fixtures/admin'
import { notifications as notificationFixtures } from '@/data/fixtures/notifications'
import { players as playerFixtures } from '@/data/fixtures/players'
import { tournaments as tournamentFixtures } from '@/data/fixtures/tournaments'
import { queryKeys } from '@/lib/query'
import type { StaffAssignment } from '@/lib/rbac'
import { AppShell } from '@/components/layout/AppShell'
import { DashboardPage } from '@/pages/DashboardPage'
import { ProfilePage } from '@/pages/ProfilePage'
import { useAuth } from '@/store/useAuth'

function newClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } })
}

function wrap(children: React.ReactNode, client = newClient()) {
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  )
}

const staffAssignment: StaffAssignment = {
  userId: 'p_you',
  role: 'match_referee',
  createdAt: new Date().toISOString(),
}

function stubStaffAccess(assignments: StaffAssignment[] = [staffAssignment]) {
  vi.spyOn(repository, 'getStaffAssignments').mockResolvedValue(assignments)
  vi.spyOn(repository, 'getTeamMemberships').mockResolvedValue([])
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
    expect(menu.getByRole('menuitem', { name: 'Admin dashboard' })).toHaveAttribute('href', '/admin/overview')
    expect(menu.getByRole('menuitem', { name: 'Account settings' })).toHaveAttribute('href', '/settings')
    expect(within(screen.getByRole('navigation', { name: 'Primary navigation' }))
      .queryByRole('link', { name: 'Account settings' })).toBeNull()
  })

  it('shows the same admin dashboard link in the header and account menu for a staff-assigned admin', async () => {
    stubStaffAccess()
    useAuth.setState({ playerId: 'p_you', email: 'staff@tretmax.local', role: 'player', handle: 'Staff' })

    render(wrap(<AppShell><div /></AppShell>))

    const primary = screen.getByRole('navigation', { name: 'Primary navigation' })
    const headerLink = await within(primary).findByRole('link', { name: 'Admin dashboard' })
    expect(headerLink).toHaveAttribute('href', '/admin/overview')

    fireEvent.click(screen.getByRole('button', { name: 'Open account menu' }))
    const menuLink = within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Admin dashboard' })
    expect(menuLink).toHaveAttribute('href', '/admin/overview')
  })

  it('shows the same admin dashboard link in the header and account menu for an owner', () => {
    useAuth.setState({ playerId: 'p_you', email: 'operator@tretmax.local', role: 'owner', handle: 'Operator' })

    render(wrap(<AppShell><div /></AppShell>))

    const primary = screen.getByRole('navigation', { name: 'Primary navigation' })
    expect(within(primary).getByRole('link', { name: 'Admin dashboard' })).toHaveAttribute('href', '/admin/overview')

    fireEvent.click(screen.getByRole('button', { name: 'Open account menu' }))
    expect(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Admin dashboard' }))
      .toHaveAttribute('href', '/admin/overview')
  })

  it('hides the admin dashboard link from a plain player', async () => {
    stubStaffAccess([])
    useAuth.setState({ playerId: 'p_you', email: 'player@tretmax.local', role: 'player', handle: 'Player' })

    render(wrap(<AppShell><div /></AppShell>))

    const primary = screen.getByRole('navigation', { name: 'Primary navigation' })
    await waitFor(() => expect(within(primary).getByRole('link', { name: 'Help' })).toBeInTheDocument())
    expect(within(primary).queryByRole('link', { name: 'Admin dashboard' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Open account menu' }))
    expect(within(screen.getByRole('menu')).queryByRole('menuitem', { name: 'Admin dashboard' })).toBeNull()
  })

  it('hides the header admin link from a signed-out user with stale cached assignments', async () => {
    const client = newClient()
    client.setQueryData(queryKeys.staffAssignments, [staffAssignment])
    client.setQueryData(queryKeys.teamMemberships, [])
    useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })

    render(wrap(<AppShell><div /></AppShell>, client))

    const primary = screen.getByRole('navigation', { name: 'Primary navigation' })
    await waitFor(() => expect(within(primary).getByRole('link', { name: 'Help' })).toBeInTheDocument())
    expect(primary.querySelector('a[href="/admin/overview"]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Open account menu' })).toBeNull()
  })

  it('does not fetch notifications for a signed-out visitor', async () => {
    const getNotifications = vi.spyOn(repository, 'getNotifications').mockResolvedValue([])
    const client = newClient()
    useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })

    render(wrap(<AppShell><div /></AppShell>, client))

    await waitFor(() => expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeInTheDocument())
    expect(getNotifications).not.toHaveBeenCalled()
    const notificationsQuery = client.getQueryCache().find({ queryKey: queryKeys.notifications })
    expect(notificationsQuery?.state.fetchStatus).toBe('idle')
    expect(notificationsQuery?.state.data).toBeUndefined()
  })

  it('still fetches notifications for a signed-in player', async () => {
    const getNotifications = vi.spyOn(repository, 'getNotifications').mockResolvedValue([])

    render(wrap(<AppShell><div /></AppShell>))

    await waitFor(() => expect(getNotifications).toHaveBeenCalled())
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
  function stubDashboard(assignments: StaffAssignment[] = []) {
    vi.spyOn(repository, 'getPlayer').mockResolvedValue(playerFixtures[0])
    vi.spyOn(repository, 'getTournaments').mockResolvedValue([])
    vi.spyOn(repository, 'getTeams').mockResolvedValue([])
    vi.spyOn(repository, 'getActivity').mockResolvedValue([])
    vi.spyOn(repository, 'getMatches').mockResolvedValue([])
    vi.spyOn(repository, 'getResultSubmissions').mockResolvedValue([])
    vi.spyOn(repository, 'getNotifications').mockResolvedValue([])
    stubStaffAccess(assignments)
  }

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

  it('offers an admin dashboard link in the operations queue when admin.view is granted', async () => {
    stubDashboard([staffAssignment])
    useAuth.setState({ playerId: 'p_you', email: 'staff@tretmax.local', role: 'player', handle: 'Staff' })

    render(wrap(<DashboardPage />))

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Operations queue' })).toBeInTheDocument())
    expect(await screen.findByRole('link', { name: 'Open admin dashboard' })).toHaveAttribute('href', '/admin/overview')
  })

  it('hides the admin dashboard link in the operations queue without admin.view', async () => {
    stubDashboard([])
    useAuth.setState({ playerId: 'p_you', email: 'player@tretmax.local', role: 'player', handle: 'Player' })

    render(wrap(<DashboardPage />))

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Operations queue' })).toBeInTheDocument())
    expect(screen.queryByRole('link', { name: 'Open admin dashboard' })).toBeNull()
  })
})
