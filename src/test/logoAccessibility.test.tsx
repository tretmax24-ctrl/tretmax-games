import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, test } from 'vitest'
import { AppShell } from '@/components/layout/AppShell'
import { useAuth } from '@/store/useAuth'

beforeEach(() => {
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: null, demoRole: 'visitor' })
})

test('logo accessible name contains its visible text', () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AppShell>
          <h1>Test page</h1>
        </AppShell>
      </MemoryRouter>
    </QueryClientProvider>,
  )

  const logos = screen.getAllByRole('link', { name: 'TRETMAX Games home' })
  expect(logos).toHaveLength(2)
  for (const logo of logos) {
    expect(logo).toHaveTextContent('TRETMAX Games')
  }
})
