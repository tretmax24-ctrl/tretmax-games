import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppShell } from '@/components/layout/AppShell'
import { useAuth } from '@/store/useAuth'

function newClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } })
}

function renderShell(path = '/') {
  return render(
    <QueryClientProvider client={newClient()}>
      <MemoryRouter initialEntries={[path]}>
        <AppShell>
          <h1>Test page</h1>
        </AppShell>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })
})

describe('shell redesign', () => {
  it('exposes stable data hooks on the header, desktop nav and mobile nav', () => {
    renderShell()

    expect(document.querySelector('[data-shell-header]')).not.toBeNull()
    expect(document.querySelector('[data-shell-nav]')).not.toBeNull()
    expect(document.querySelector('[data-mobile-nav]')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Toggle navigation' }))
    expect(document.querySelector('[data-mobile-nav]')).not.toBeNull()
  })

  it('restyles the header with panel tokens, a 64px bar and no glass or blur', () => {
    renderShell()

    const header = document.querySelector('[data-shell-header]') as HTMLElement
    expect(header).toHaveClass('bg-panel', 'border-line')
    expect(header.querySelector('.h-16')).not.toBeNull()
    expect(header.className).not.toMatch(/blur|glass|bg-canvas/)

    const logo = within(header).getByRole('link', { name: 'TRETMAX Games home' })
    const mark = logo.querySelector('span') as HTMLElement
    expect(mark).toHaveClass('rounded-r4')
    expect(mark.className).not.toMatch(/rounded-(?!r4)/)
  })

  it('gives the active desktop nav item an accent-dim tint at normal weight and leaves inactive items muted', () => {
    renderShell('/games')

    const nav = screen.getByRole('navigation', { name: 'Primary navigation' }) as HTMLElement
    expect(nav).toHaveAttribute('data-shell-nav')

    const active = within(nav).getByRole('link', { name: 'Games' })
    expect(active).toHaveAttribute('aria-current', 'page')
    expect(active).toHaveClass('bg-accent-dim', 'font-normal')

    const inactive = within(nav).getByRole('link', { name: 'Home' })
    expect(inactive).toHaveClass('text-muted')
  })

  it('keeps every desktop nav label and the shell controls with their accessible names', () => {
    renderShell()

    const nav = screen.getByRole('navigation', { name: 'Primary navigation' })
    for (const label of ['Home', 'Games', 'Tournaments', 'Leaderboards', 'Help']) {
      expect(within(nav).getByRole('link', { name: label })).toBeInTheDocument()
    }

    expect(screen.getByRole('button', { name: 'Toggle navigation' })).toHaveAttribute('aria-label', 'Toggle navigation')
    expect(screen.getByRole('button', { name: /Notifications/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse tournaments' })).toBeInTheDocument()
  })

  it('opens and closes the mobile menu, preserves its items and uses comfortable touch targets', () => {
    renderShell()

    const toggle = screen.getByRole('button', { name: 'Toggle navigation' })
    expect(toggle).toHaveAttribute('aria-label', 'Toggle navigation')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const mobileNav = document.querySelector('[data-mobile-nav]') as HTMLElement
    expect(mobileNav).not.toBeNull()
    expect(mobileNav).toHaveAttribute('aria-label', 'Mobile navigation')

    for (const label of ['Home', 'Games', 'Tournaments', 'Leaderboards', 'Help', 'Dashboard']) {
      const link = within(mobileNav).getByRole('link', { name: label })
      expect(link).toBeInTheDocument()
      expect(link).toHaveClass('min-h-11')
    }

    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(document.querySelector('[data-mobile-nav]')).toBeNull()
  })

  it('renders the notification popover with dialog tokens', () => {
    renderShell()

    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }))
    const dialog = screen.getByRole('dialog', { name: 'Notifications' })
    expect(dialog).toHaveClass('bg-elevated', 'border-line', 'shadow-dialog')
  })

  it('renders the account popover with dialog tokens', () => {
    useAuth.setState({ playerId: 'p_you', email: 'you@tretmax.local', role: 'player', handle: 'you' })
    renderShell()

    fireEvent.click(screen.getByRole('button', { name: 'Open account menu' }))
    const menu = screen.getByRole('menu')
    expect(menu).toHaveClass('bg-elevated', 'border-line', 'shadow-dialog')
  })

  it('shows Sign in in the footer only while signed out, and Account settings once signed in', () => {
    const signedOut = renderShell()
    const signedOutFooter = document.querySelector('footer') as HTMLElement
    expect(within(signedOutFooter).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/auth')
    signedOut.unmount()

    useAuth.setState({ playerId: 'p_you', email: 'you@tretmax.local', role: 'player', handle: 'you' })
    renderShell()

    const signedInFooter = document.querySelector('footer') as HTMLElement
    expect(within(signedInFooter).queryByRole('link', { name: 'Sign in' })).toBeNull()
    expect(within(signedInFooter).getByRole('link', { name: 'Account settings' })).toHaveAttribute('href', '/settings')
  })
})
