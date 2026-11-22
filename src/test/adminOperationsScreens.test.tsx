import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AdminPage } from '@/pages/admin/AdminPage'
import { useAuth } from '@/store/useAuth'

// Recharts' ResponsiveContainer needs this browser API, which jsdom lacks.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.defineProperty(globalThis, 'ResizeObserver', { value: ResizeObserverStub, writable: true })

function renderAdmin(initialPath: string) {
  useAuth.setState({ playerId: 'p_you', role: 'admin', demoRole: 'owner' })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/admin/*" element={<AdminPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const visibleRowTitles = () =>
  Array.from(document.querySelectorAll('[data-admin-table] tbody tr')).map((row) => row.querySelector('p')?.textContent)

describe('admin operations screens', () => {
  it('shows tournament health counters and an accessible status control', async () => {
    renderAdmin('/admin/tournaments')
    expect(document.querySelector('[data-admin-screen="tournaments"]')).toBeInTheDocument()
    await waitFor(() => expect(document.querySelectorAll('[data-admin-stat]').length).toBeGreaterThanOrEqual(3))
    await waitFor(() => expect(document.querySelector('[data-admin-table]')).toBeInTheDocument())
    const status = await screen.findByLabelText('Change status for Volt Kraken Clash')
    expect(status).toBeInTheDocument()
  })

  it('exposes named tournament filters and filters rows by status and game', async () => {
    renderAdmin('/admin/tournaments')
    const statusFilter = await screen.findByLabelText('Filter by status')
    const gameFilter = await screen.findByLabelText('Filter by game')
    await waitFor(() => expect(visibleRowTitles().length).toBeGreaterThan(0))
    fireEvent.change(statusFilter, { target: { value: 'completed' } })
    await waitFor(() => expect(visibleRowTitles()).toEqual(['Season 2 Championship']))
    fireEvent.change(statusFilter, { target: { value: 'all' } })
    fireEvent.change(gameFilter, { target: { value: 'codm' } })
    await waitFor(() => expect(visibleRowTitles()).toContain('Volt Kraken Clash'))
    expect(visibleRowTitles()).toHaveLength(3)
  })

  it('shows registration progress and named check-in controls', async () => {
    renderAdmin('/admin/registrations')
    expect(document.querySelector('[data-admin-screen="registrations"]')).toBeInTheDocument()
    const select = await screen.findByLabelText('Selected event')
    expect(select).toBeInTheDocument()
    await waitFor(() => expect(document.querySelectorAll('[data-admin-stat]').length).toBeGreaterThanOrEqual(2))
  })

  it('filters the participant list with a labelled search field', async () => {
    renderAdmin('/admin/registrations')
    const search = await screen.findByLabelText('Search participants')
    await screen.findByText('@KampalaKid')
    fireEvent.change(search, { target: { value: 'sniper' } })
    await waitFor(() => expect(screen.queryByText('@KampalaKid')).not.toBeInTheDocument())
    expect(screen.getByText('@SniperGirlUG')).toBeInTheDocument()
  })

  it('shows review workload and status filters with pressed state', async () => {
    renderAdmin('/admin/results')
    expect(document.querySelector('[data-admin-screen="results"]')).toBeInTheDocument()
    await waitFor(() => expect(document.querySelectorAll('[data-admin-filter][aria-pressed="true"]').length).toBe(1))
    await waitFor(() => expect(document.querySelector('[data-admin-distribution]')).toBeInTheDocument())
  })

  it('shows dispute distribution and keeps resolution actions', async () => {
    renderAdmin('/admin/disputes')
    expect(document.querySelector('[data-admin-screen="disputes"]')).toBeInTheDocument()
    await waitFor(() => expect(document.querySelector('[data-admin-distribution]')).toBeInTheDocument())
    expect(await screen.findAllByRole('button', { name: /Resolve|Start review|Dismiss|Reopen case/ })).not.toHaveLength(0)
  })

  it('filters the activity log by action', async () => {
    renderAdmin('/admin/audit')
    expect(document.querySelector('[data-admin-screen="audit"]')).toBeInTheDocument()
    const filter = await screen.findByLabelText('Filter activity by action')
    await screen.findByRole('option', { name: 'Result submitted' })
    fireEvent.change(filter, { target: { value: 'Result submitted' } })
    expect(document.querySelectorAll('[data-admin-distribution]').length).toBeGreaterThan(0)
    await waitFor(() => expect(document.querySelectorAll('[data-admin-audit-entry]')).toHaveLength(2))
  })

  it('filters the activity log by actor', async () => {
    renderAdmin('/admin/audit')
    const filter = await screen.findByLabelText('Filter activity by actor')
    await screen.findByRole('option', { name: 'Demo Admin' })
    fireEvent.change(filter, { target: { value: 'Demo Admin' } })
    await waitFor(() => expect(document.querySelectorAll('[data-admin-audit-entry]')).toHaveLength(2))
  })
})
