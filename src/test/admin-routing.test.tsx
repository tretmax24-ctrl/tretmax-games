import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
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

describe('admin navigation', () => {
  // The break: relative tab links append a segment to the current URL. The
  // wildcard redirect then keeps appending "overview", remounting the screen.
  it('points tab links at /admin/<tab> instead of appending to the current path', () => {
    renderAdmin('/admin/overview')

    expect(screen.getByRole('link', { name: 'Registrations' })).toHaveAttribute('href', '/admin/registrations')
  })
})
