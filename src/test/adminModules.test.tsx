import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AdminPage } from '@/pages/admin/AdminPage'
import { useAuth } from '@/store/useAuth'
import type { RoleCategory } from '@/lib/rbac'

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.defineProperty(globalThis, 'ResizeObserver', { value: ResizeObserverStub, writable: true })

function renderAdmin(path: string, demoRole: RoleCategory = 'owner') {
  useAuth.setState({ playerId: 'p_you', role: demoRole === 'owner' ? 'admin' : 'player', demoRole })
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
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

  it('gives finance officers a read-only money view', async () => {
    renderAdmin('/admin/finance', 'finance_officer')

    await waitFor(() => expect(document.querySelector('[data-admin-screen="finance"]')).toBeInTheDocument())
    expect(screen.getByText(/Money movement disabled/)).toBeInTheDocument()
    expect(screen.getByText('Paused')).toBeInTheDocument()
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
