import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { repository } from '@/data'
import { AdminPage } from '@/pages/admin/AdminPage'
import { useAuth } from '@/store/useAuth'
import type { RoleCategory } from '@/lib/rbac'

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

function renderAdmin(path: string, demoRole: RoleCategory = 'owner') {
  useAuth.setState({ playerId: 'p_you', role: demoRole === 'owner' ? 'admin' : 'player', demoRole })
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

beforeEach(() => localStorage.clear())

describe('role-aware admin modules', () => {
  it('shows all eight modules and the legacy tools to an owner', () => {
    renderAdmin('/admin/overview')

    for (const label of ['Overview', 'Tournaments', 'Players', 'Matches', 'Finance', 'Content', 'Staff', 'Settings']) {
      expect(screen.getByRole('link', { name: label })).toBeInTheDocument()
    }
    expect(document.querySelectorAll('[data-admin-rail] a')).toHaveLength(12)
    expect(screen.getByRole('link', { name: 'Activity log' })).toHaveAttribute('href', '/admin/audit')
  })

  it('limits a referee to overview and matches and blocks direct staff access', async () => {
    renderAdmin('/admin/staff', 'match_referee')

    await waitFor(() => expect(document.querySelector('[data-admin-screen="matches"]')).toBeNull())
    expect(screen.queryByRole('link', { name: 'Staff' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Activity log' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Matches' })).toBeInTheDocument()
  })

  it('blocks direct access to legacy owner tools for non-owners', async () => {
    renderAdmin('/admin/audit', 'match_referee')

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/admin/overview'))
    expect(document.querySelector('[data-admin-screen="audit"]')).toBeNull()
    expect(screen.queryByText('Activity log')).toBeNull()
  })

  it('gives finance officers a read-only money view', async () => {
    renderAdmin('/admin/finance', 'finance_officer')

    await waitFor(() => expect(document.querySelector('[data-admin-screen="finance"]')).toBeInTheDocument())
    expect(screen.getByText(/Money movement disabled/)).toBeInTheDocument()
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
  })
})
