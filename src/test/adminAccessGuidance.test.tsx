import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { RequireAdmin } from '@/app/RequireAdmin'
import { AuthPage } from '@/pages/AuthPage'
import { HelpPage } from '@/pages/HelpPage'
import { useAuth } from '@/store/useAuth'

const ownerStorage = '{"playerId":"p_you","email":"you@example.com","role":"owner","handle":"Operator"}'

function renderHelp() {
  return render(<MemoryRouter><HelpPage /></MemoryRouter>)
}

function renderAuth() {
  return render(<MemoryRouter><AuthPage /></MemoryRouter>)
}

function renderDenied() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/admin/overview']}>
        <RequireAdmin><div>Private operations</div></RequireAdmin>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  localStorage.clear()
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })
})

afterEach(() => {
  localStorage.clear()
})

describe('admin access guidance', () => {
  it('explains local role reset and owner recovery in help without an escalation control', () => {
    renderHelp()

    const entry = screen.getByText('How do I get access to the Admin dashboard?').closest('details')
    expect(entry).not.toBeNull()
    expect(entry).toHaveTextContent('The Admin dashboard is at /admin/overview.')
    expect(entry).toHaveTextContent('admin/owner session role or a staff assignment')
    expect(entry).toHaveTextContent('signing out resets the session role to player')
    expect(entry).toHaveTextContent("localStorage['tretmax:auth:v1']")
    expect(entry).toHaveTextContent(ownerStorage)
    expect(entry).toHaveTextContent('Supabase roles are server-assigned')
    expect(entry).toHaveTextContent('no in-app promotion')
    expect(entry?.querySelector('button')).toBeNull()
  })

  it('explains denied operations access without offering an escalation path', async () => {
    useAuth.setState({ playerId: 'p_you', email: 'player@tretmax.local', role: 'player', handle: 'Player' })

    renderDenied()

    expect(await screen.findByText('Operations access required')).toBeInTheDocument()
    expect(screen.getByText(/local sessions reset to player after sign-out/i)).toBeInTheDocument()
    expect(screen.getByText(/Supabase roles are server-assigned/i)).toBeInTheDocument()
    expect(screen.getByText(/no escalation path in the app/i)).toBeInTheDocument()
    expect(screen.queryByText('Private operations')).toBeNull()
  })

  it('names the Admin dashboard for a signed-out visitor', async () => {
    renderDenied()

    expect(await screen.findByText('Sign in to continue')).toBeInTheDocument()
    expect(screen.getByText(/open the Admin dashboard/i)).toBeInTheDocument()
  })

  it('notes the local sign-out role reset on the sign-in form', () => {
    renderAuth()

    expect(screen.getByRole('heading', { name: 'Sign in to your workspace' })).toBeInTheDocument()
    expect(screen.getByText(/Signing out resets operations access to player access/i)).toBeInTheDocument()
  })
})
