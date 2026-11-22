import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppShell } from '@/components/layout/AppShell'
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
  useAuth.setState({ playerId: 'p_you', email: 'you@tretmax.local', role: 'admin', handle: 'you' })
})

describe('role visibility', () => {
  it('shows the account role without a role-preview or bypass control', () => {
    render(wrap(<AppShell><div /></AppShell>))

    fireEvent.click(screen.getByRole('button', { name: 'Open account menu' }))
    const menu = within(screen.getByRole('menu'))
    expect(menu.getByText('Owner / Super Admin', { selector: '[data-role-label] *' })).toBeInTheDocument()
    expect(menu.queryByLabelText('Preview role')).toBeNull()
    expect(menu.getByRole('menuitem', { name: 'Operations console' })).toHaveAttribute('href', '/admin/overview')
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
})
