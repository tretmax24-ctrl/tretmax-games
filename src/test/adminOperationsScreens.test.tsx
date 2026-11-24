import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminPage } from '@/pages/admin/AdminPage'
import { getDemoWallet, resetDemoWallet, simulateTransaction } from '@/lib/demoPayments'
import { useAuth } from '@/store/useAuth'

// Recharts' ResponsiveContainer needs this browser API, which jsdom lacks.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.defineProperty(globalThis, 'ResizeObserver', { value: ResizeObserverStub, writable: true })

function renderAdmin(initialPath: string) {
  useAuth.setState({ playerId: 'p_you', role: 'admin' })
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

const demoFraming = /\b(demo|sample|preview|mock)\b|read-only demo/i

beforeEach(() => {
  localStorage.clear()
  resetDemoWallet()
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
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  resetDemoWallet()
})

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
    await screen.findByRole('option', { name: 'Operations Admin' })
    fireEvent.change(filter, { target: { value: 'Operations Admin' } })
    await waitFor(() => expect(document.querySelectorAll('[data-admin-audit-entry]')).toHaveLength(2))
  })

  it('keeps finance read-only copy explicit', async () => {
    renderAdmin('/admin/finance')
    expect(await screen.findByText('Read-only in this release')).toBeInTheDocument()
  })

  it('shows the current demo wallet and recent transactions without implying live money', async () => {
    await simulateTransaction({ type: 'deposit', amount: 1000, label: 'Demo deposit' })
    await simulateTransaction({ type: 'prize', amount: 250, label: 'Demo prize' })
    expect(getDemoWallet().balance).toBe(1250)

    renderAdmin('/admin/finance')

    expect(await screen.findByRole('heading', { name: 'Demo ledger' })).toBeInTheDocument()
    const screenRoot = document.querySelector('[data-admin-screen="finance"]')!
    expect(screenRoot).toHaveTextContent('Demo — no money moves')
    expect(screenRoot).toHaveTextContent('UGX 1,250')
    expect(screenRoot).toHaveTextContent('Demo deposit')
    expect(screenRoot).toHaveTextContent('Demo prize')
    expect(screen.queryByText('There are no wallets, transactions or payouts in this release.')).not.toBeInTheDocument()
  })

  it('keeps content read-only copy explicit', async () => {
    renderAdmin('/admin/content')
    expect(await screen.findByText('Read-only in this release')).toBeInTheDocument()
  })

  const settledScreens = [
    { path: '/admin/overview', ready: () => screen.findAllByRole('img', { name: /^Chart:/ }) },
    { path: '/admin/tournaments', ready: () => screen.findByLabelText('Change status for Volt Kraken Clash') },
    { path: '/admin/players', ready: () => screen.findByText('@KampalaKid') },
    { path: '/admin/matches', ready: () => screen.findByText('Match operations') },
    { path: '/admin/content', ready: () => screen.findByText('Announcements') },
    { path: '/admin/staff', ready: () => screen.findByText('Current access') },
    { path: '/admin/settings', ready: () => screen.findByText('Data source') },
    { path: '/admin/registrations', ready: () => screen.findByLabelText('Selected event') },
    { path: '/admin/results', ready: () => screen.findByText('Volt Kraken Clash') },
    { path: '/admin/disputes', ready: () => screen.findByText('Score mismatch') },
    { path: '/admin/audit', ready: () => screen.findAllByText('Dispute opened') },
  ]

  for (const screenCase of settledScreens) {
    it(`${screenCase.path} has no demo framing or sample claims`, async () => {
      renderAdmin(screenCase.path)
      await screenCase.ready()
      await waitFor(() => expect(document.body.textContent).not.toMatch(demoFraming))
    })
  }
})
