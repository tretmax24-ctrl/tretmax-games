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
  useAuth.setState({ playerId: 'p_you', email: 'you@tretmax.local', role: 'admin', handle: 'you', demoRole: 'owner' })
})

describe('role visibility', () => {
  it('shows the role category and an owner-only role preview in the account menu', async () => {
    render(wrap(<AppShell><div /></AppShell>))

    fireEvent.click(screen.getByRole('button', { name: 'Open account menu' }))
    expect(within(screen.getByRole('menu')).getByText('Owner / Super Admin', { selector: '[data-role-label] *' })).toBeInTheDocument()

    const preview = within(screen.getByRole('menu')).getByLabelText('Preview role')
    expect(preview).toHaveValue('owner')
    fireEvent.change(preview, { target: { value: 'match_referee' } })

    await waitFor(() => expect(within(screen.getByRole('menu')).getByText('Match Referee', { selector: '[data-role-label] *' })).toBeInTheDocument())
    expect(within(screen.getByRole('menu')).getByLabelText('Preview role')).toHaveValue('match_referee')
  })

  it('shows role, access level and permissions on the profile', async () => {
    useAuth.setState({ playerId: 'p_you', role: 'player', demoRole: 'team_captain' })
    render(wrap(<ProfilePage />))

    await waitFor(() => expect(screen.getByText('Access & permissions')).toBeInTheDocument())
    expect(screen.getByText('Team Captain')).toBeInTheDocument()
    expect(screen.getByText('Access level')).toBeInTheDocument()
    expect(screen.getByText('Team')).toBeInTheDocument()
    expect(screen.getByText(/team\.manage/)).toBeInTheDocument()
  })
})
