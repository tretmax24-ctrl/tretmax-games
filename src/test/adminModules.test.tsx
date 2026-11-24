import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { repository } from '@/data'
import type { AuthRole } from '@/lib/authAdapter'
import type { StaffRole } from '@/lib/rbac'
import { AdminPage } from '@/pages/admin/AdminPage'
import { useAuth } from '@/store/useAuth'

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.defineProperty(globalThis, 'ResizeObserver', { value: ResizeObserverStub, writable: true })

function LocationProbe() {
  const location = useLocation()
  return <span data-testid="location">{location.pathname}</span>
}

function renderAdmin(path: string, role: AuthRole = 'admin') {
  useAuth.setState({ playerId: 'p_you', email: null, role, handle: 'Operator' })
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <LocationProbe />
        <Routes>
          <Route path="/admin/*" element={<AdminPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function assignStaffRole(role: StaffRole) {
  await repository.setStaffAssignment({ userId: 'p_you', role })
  useAuth.setState({ playerId: 'p_you', email: null, role: 'player', handle: 'Operator' })
}

beforeEach(() => localStorage.clear())

describe('role-aware admin modules', () => {
  it('shows all eight modules and the legacy tools to an owner', () => {
    renderAdmin('/admin/overview')

    for (const label of ['Overview', 'Tournaments', 'Players', 'Matches', 'Finance', 'Content', 'Staff', 'Settings']) {
      expect(screen.getByRole('link', { name: label })).toBeInTheDocument()
    }
    expect(document.querySelectorAll('[data-admin-rail] a')).toHaveLength(13)
    expect(screen.getByRole('link', { name: 'Activity log' })).toHaveAttribute('href', '/admin/audit')
    expect(screen.getByRole('link', { name: 'Owner approvals' })).toHaveAttribute('href', '/admin/approvals')
  })

  it('limits a referee to overview and matches and blocks direct staff access', async () => {
    await assignStaffRole('match_referee')
    renderAdmin('/admin/staff', 'player')

    await waitFor(() => expect(screen.getByRole('link', { name: 'Matches' })).toBeInTheDocument())
    expect(screen.queryByRole('link', { name: 'Staff' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Activity log' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Owner approvals' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Matches' })).toBeInTheDocument()
  })

  it('blocks direct access to legacy owner tools for non-owners', async () => {
    await assignStaffRole('match_referee')
    renderAdmin('/admin/audit', 'player')

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/admin/overview'))
    expect(document.querySelector('[data-admin-screen="audit"]')).toBeNull()
    expect(screen.queryByText('Activity log')).toBeNull()
  })

  it('gives finance officers a read-only money view', async () => {
    await assignStaffRole('finance_officer')
    renderAdmin('/admin/finance', 'player')

    await waitFor(() => expect(document.querySelector('[data-admin-screen="finance"]')).toBeInTheDocument())
    expect(screen.getByText(/Demo — no money moves/)).toBeInTheDocument()
    expect(screen.getByText('Paused')).toBeInTheDocument()
  })

  it('lets an owner revoke a staff role', async () => {
    await repository.setStaffAssignment({ userId: 'p_referee', role: 'match_referee' })
    renderAdmin('/admin/staff')

    await waitFor(() => expect(screen.getByText('p_referee')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Remove role for p_referee' }))

    await waitFor(() => expect(screen.queryByText('p_referee')).toBeNull())
    const audit = await repository.getAdminAudit()
    expect(audit.some((entry) => entry.action === 'Staff role removed')).toBe(true)
  })

  it('renders content and settings views for an owner', async () => {
    const content = renderAdmin('/admin/content')
    await waitFor(() => expect(document.querySelector('[data-admin-screen="content"]')).toBeInTheDocument())
    content.unmount()

    renderAdmin('/admin/settings')
    await waitFor(() => expect(document.querySelector('[data-admin-screen="settings"]')).toBeInTheDocument())
    expect(screen.getByText('Owner / Super Admin')).toBeInTheDocument()
    expect(screen.getByText(/Live money integration is paused/)).toBeInTheDocument()
    expect(screen.getByText(/browser-local demos only/)).toBeInTheDocument()
    expect(screen.queryByText(/No wallets, ledgers, transaction tables/)).toBeNull()
  })

  it('keeps every rail destination labelled and keyboard reachable', () => {
    renderAdmin('/admin/overview')
    const rail = document.querySelector('[data-admin-rail]')
    expect(rail).not.toBeNull()

    const links = within(rail as HTMLElement).getAllByRole('link')
    expect(links).toHaveLength(13)
    for (const link of links) {
      expect(link.getAttribute('href')).toMatch(/^\/admin\//)
      expect(link).not.toHaveAttribute('tabindex', '-1')
      expect(link.textContent?.trim()).toBeTruthy()
    }
  })

  it('lazily resolves a module and keeps navigation gating on the next visit', async () => {
    // A not-yet-resolved module suspends on first paint and shows the shared fallback.
    const first = renderAdmin('/admin/matches')
    expect(screen.getByText('Loading module')).toBeInTheDocument()
    await waitFor(() => expect(document.querySelector('[data-admin-screen="matches"]')).toBeInTheDocument())
    first.unmount()

    // A referee is gated out of staff; the direct URL falls back to the overview landing screen.
    await assignStaffRole('match_referee')
    renderAdmin('/admin/staff', 'player')
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/admin/overview'))
    await waitFor(() => expect(document.querySelector('[data-admin-panel="pulse"]')).toBeInTheDocument())
    expect(screen.queryByRole('link', { name: 'Staff' })).toBeNull()
  })
})
