import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppShell } from '@/components/layout/AppShell'
import { HelpPage } from '@/pages/HelpPage'

function renderHelp() {
  return render(
    <MemoryRouter>
      <HelpPage />
    </MemoryRouter>,
  )
}

describe('Help centre', () => {
  it('renders a single heading and all six topic groups', () => {
    renderHelp()

    expect(screen.getByRole('heading', { level: 1, name: 'Help centre' })).toBeInTheDocument()
    for (const topic of [
      'Getting started',
      'Teams',
      'Tournaments & check-in',
      'Results & disputes',
      'Account & profile',
      'Operations access',
    ]) {
      expect(screen.getByRole('heading', { level: 2, name: topic })).toBeInTheDocument()
    }
  })

  it('states the six key answers accurately', () => {
    renderHelp()

    for (const answer of [
      '/admin/overview',
      'admin/owner session role',
      'Supabase roles are server-assigned',
      'Create a team at /teams',
      'invite players by handle',
      'accepts the invitation',
      'remove members and transfer captaincy',
      'tournament detail page',
      'check-in confirmation',
      'admin override',
      'need referee approval',
      'resolution notes',
      'cropped locally',
      'stay on the device',
      'not available yet',
      'external channel',
      'watch the tournament brief',
    ]) {
      expect(screen.getByText(answer, { exact: false }), `missing answer text: ${answer}`).toBeInTheDocument()
    }
    expect(screen.getAllByText('Evidence is text-only in this release', { exact: false })).toHaveLength(2)
  })

  it('points account answers to settings and explains local vs Supabase credentials', () => {
    renderHelp()

    for (const text of [
      '/settings',
      'privacy',
      'verification',
      'export',
      'delete',
      'local workspace',
      'Supabase mode',
    ]) {
      expect(screen.getAllByText(text, { exact: false }).length, `missing account answer text: ${text}`)
        .toBeGreaterThan(0)
    }
  })

  it('filters FAQ entries by question or answer text', () => {
    renderHelp()
    const search = screen.getByRole('searchbox', { name: 'Search help answers' })

    fireEvent.change(search, { target: { value: 'captaincy' } })

    const entries = document.querySelectorAll('[data-faq-entry]')
    expect(entries).toHaveLength(1)
    expect(entries[0]).toHaveTextContent('What can a captain manage?')
    expect(screen.getByRole('heading', { level: 2, name: 'Teams' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 2, name: 'Operations access' })).not.toBeInTheDocument()
  })

  it('shows a no-match state instead of empty topic groups', () => {
    renderHelp()

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search help answers' }), {
      target: { value: 'zzz-no-such-answer' },
    })

    expect(screen.getByText('No matching answers')).toBeInTheDocument()
    expect(document.querySelectorAll('[data-faq-entry]')).toHaveLength(0)
    expect(screen.queryByRole('heading', { level: 2, name: 'Teams' })).not.toBeInTheDocument()
  })

  it('expands and collapses an answer with its native summary', () => {
    renderHelp()

    const summary = screen.getByText('How do I change my profile picture?')
    const details = summary.closest('details')
    expect(details).not.toBeNull()
    expect(details).not.toHaveAttribute('open')

    fireEvent.click(summary)
    expect(details).toHaveAttribute('open')

    fireEvent.click(summary)
    expect(details).not.toHaveAttribute('open')
  })

  it('offers a support email and sets response expectations', () => {
    renderHelp()

    expect(screen.getByRole('heading', { level: 2, name: 'Contact support' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Email support' })).toHaveAttribute('href', 'mailto:support@tretmax.games')
    expect(screen.getByText('no in-app ticket system', { exact: false })).toBeInTheDocument()
  })

  it('exposes Help in primary and mobile navigation without a sign-in', () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <AppShell><div /></AppShell>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const primary = screen.getByRole('navigation', { name: 'Primary navigation' })
    expect(within(primary).getByRole('link', { name: 'Help' })).toHaveAttribute('href', '/help')

    fireEvent.click(screen.getByRole('button', { name: 'Toggle navigation' }))
    const mobile = screen.getByRole('navigation', { name: 'Mobile navigation' })
    expect(within(mobile).getByRole('link', { name: 'Help' })).toHaveAttribute('href', '/help')
  })

  it('registers /help as a public lazy route', () => {
    const appSource = readFileSync(
      path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'app', 'App.tsx'),
      'utf8',
    )

    expect(appSource).toContain("const HelpPage = lazy(() => import('@/pages/HelpPage')")
    expect(appSource).toContain('<Route path="/help" element={<HelpPage />} />')
  })
})
