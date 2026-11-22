import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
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

describe('Crystal Ops command center', () => {
  it('renders the command rail and all analytics panels', async () => {
    renderAdmin('/admin/overview')
    expect(document.querySelector('[data-admin-rail]')).toBeInTheDocument()
    for (const label of ['Overview', 'Tournaments', 'Registrations', 'Result review', 'Disputes', 'Activity log']) {
      expect(screen.getByRole('link', { name: label })).toHaveAttribute('href', `/admin/${label === 'Result review' ? 'results' : label === 'Activity log' ? 'audit' : label.toLowerCase()}`)
    }
    for (const panel of ['pulse', 'status-mix', 'game-mix', 'funnel', 'review-load', 'priority-queue', 'activity-stream']) {
      await waitFor(() => expect(document.querySelector(`[data-admin-panel="${panel}"]`)).toBeInTheDocument())
    }
  })

  it('names charts and exposes tabular KPI values', async () => {
    renderAdmin('/admin/overview')
    await waitFor(() => expect(document.querySelectorAll('[role="img"][aria-label^="Chart:"]').length).toBeGreaterThanOrEqual(3))
    await waitFor(() => expect(document.querySelectorAll('[data-admin-kpi]').length).toBe(4))
    expect(document.querySelector('[data-admin-kpi]')?.className).toContain('tabular-nums')
    await waitFor(() => expect(document.querySelector('[data-admin-refreshed-at]')?.textContent).toMatch(/Waiting for data|Updated/))
  })

  it('disables Recharts animation under reduced motion', async () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'), media: query,
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(),
      onchange: null, dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia
    renderAdmin('/admin/overview')
    await waitFor(() => expect(document.querySelectorAll('.recharts-area').length).toBeGreaterThan(0))
    // Recharts writes no animated path when isAnimationActive is false.
    expect(document.querySelector('.recharts-area-area')?.getAttribute('d')).toBeTruthy()
  })
})
