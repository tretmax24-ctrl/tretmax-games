import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Panel,
  StatTile,
} from '@/components/ui/primitives'
import { HelpPage } from '@/pages/HelpPage'
import { AdminPage } from '@/pages/admin/AdminPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { useAuth } from '@/store/useAuth'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const readSource = (relative: string) => readFileSync(path.join(repoRoot, relative), 'utf8')

const sources = {
  help: readSource('src/pages/HelpPage.tsx'),
  admin: readSource('src/pages/admin/AdminPage.tsx'),
  notFound: readSource('src/pages/NotFoundPage.tsx'),
  primitives: readSource('src/components/ui/primitives.tsx'),
}

// Recharts' ResponsiveContainer needs this browser API, which jsdom lacks.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.defineProperty(globalThis, 'ResizeObserver', {
  value: ResizeObserverStub,
  writable: true,
})

describe('help, admin, 404 and primitive redesign source guards', () => {
  it('uses canonical token surfaces, lines, radii and muted text in every owned file', () => {
    for (const [name, source] of Object.entries(sources)) {
      expect(source, `${name} needs a token surface`).toMatch(/bg-(?:panel|surface|elevated)\b/)
      expect(source, `${name} needs border-line`).toContain('border-line')
      expect(source, `${name} needs text-muted`).toContain('text-muted')
      expect(source, `${name} needs a token radius`).toMatch(/rounded-r[456]/)
    }
    expect(sources.help).toContain('shadow-panel')
    expect(sources.admin).toContain('bg-surface')
    expect(sources.admin).toContain('shadow-panel')
    expect(sources.primitives).toMatch(/shadow-(?:panel|dialog)/)
    expect(sources.primitives).toContain('ring-offset-canvas')
  })

  it('has no glass, blur, gradient, obsidian, white or arbitrary-radius classes in the owned files', () => {
    for (const [name, source] of Object.entries(sources)) {
      expect(source, name).not.toMatch(/glass|blur-|backdrop-blur|bg-gradient|gradient-|obsidian/i)
      expect(source, name).not.toMatch(/rounded-(?:lg|xl|2xl|3xl)\b/)
      expect(source, name).not.toContain('bg-black')
      expect(source, name).not.toMatch(/text-white(?:\/\d+)?\b/)
    }
    // Shared primitives keep the token-backed `bg-surface-raised` alias that
    // existing call sites and tests rely on; the pages use canonical surfaces.
    for (const name of ['help', 'admin', 'notFound']) {
      expect(sources[name as keyof typeof sources], name).not.toMatch(/\bbg-surface-raised\b/)
    }
  })

  it('preserves the help hooks, answers, links and search wiring', () => {
    for (const hook of [
      'data-help-centre',
      'data-help-quick-links',
      'data-help-topic',
      'data-help-last-updated',
      'data-support-panel',
      'data-faq-entry',
      'id="help-search"',
    ]) {
      expect(sources.help, `missing help hook ${hook}`).toContain(hook)
    }
    for (const copy of [
      'To restore an owner session for local testing',
      'Supabase roles are server-assigned; there is no in-app promotion.',
      'Last updated November 2026',
      'mailto:support@tretmax.games',
      'to="/wallet"',
      'to="/admin/overview"',
      'isSupabaseMode',
      'setQuery',
    ]) {
      expect(sources.help, `missing help copy ${copy}`).toContain(copy)
    }
  })

  it('preserves the admin data hooks, rail, permission gates and copy', () => {
    for (const hook of [
      'queryKeys.adminMetrics',
      'repository.getAdminMetrics',
      'useAccess()',
      'access.loading',
      'isError',
      'adminModulesFor(access)',
      'primaryRole(access)',
      'roleMeta[primaryRole(access)]',
      '<AdminRail',
      '<ModuleRoute',
      '<OwnerRoute',
      'data-admin-refreshed-at',
    ]) {
      expect(sources.admin, `missing admin hook ${hook}`).toContain(hook)
    }
    for (const route of [
      'overview', 'tournaments', 'players', 'matches', 'finance', 'content',
      'staff', 'settings', 'registrations', 'results', 'disputes', 'audit',
      'approvals',
    ]) {
      expect(sources.admin, `missing admin route ${route}`).toContain(`"${route}"`)
    }
    for (const copy of [
      'Operations overview',
      'Command center',
      'Supabase workspace',
      'Local workspace',
      'Back to player view',
      'Waiting for data',
      'Checking your access…',
      'Admin metrics could not be loaded.',
      'to="/dashboard"',
    ]) {
      expect(sources.admin, `missing admin copy ${copy}`).toContain(copy)
    }
  })

  it('preserves the 404 copy and its home route', () => {
    for (const copy of [
      '404',
      'Off the map',
      "The page you're looking for doesn't exist or has moved.",
      'to="/"',
      'Back to home',
    ]) {
      expect(sources.notFound, `missing 404 copy ${copy}`).toContain(copy)
    }
  })
})

describe('HelpPage restyle', () => {
  it('keeps search, FAQ disclosure and links usable on token surfaces', () => {
    render(<MemoryRouter><HelpPage /></MemoryRouter>)

    const search = screen.getByRole('searchbox', { name: 'Search help answers' })
    expect(search).toHaveClass('rounded-r4', 'border-line', 'bg-elevated')
    expect(search).toHaveClass('focus-visible:ring-2', 'focus-visible:ring-accent')
    expect((search as HTMLElement).tabIndex).toBeGreaterThanOrEqual(0)

    const quickLinks = document.querySelector('[data-help-quick-links]') as HTMLElement
    expect(quickLinks).toHaveClass('rounded-r5', 'border-line', 'bg-panel')
    for (const link of within(quickLinks).getAllByRole('link')) {
      expect(link).toHaveClass('rounded-r4', 'border-line')
      expect(link).toHaveClass('focus-visible:ring-2', 'focus-visible:ring-accent')
      expect((link as HTMLElement).tabIndex).toBeGreaterThanOrEqual(0)
    }

    const support = screen.getByRole('link', { name: 'Email support' })
    expect(support).toHaveAttribute('href', 'mailto:support@tretmax.games')
    expect(support).toHaveClass('rounded-r4', 'focus-visible:ring-2')
    expect(screen.getByText('Contact support')).toBeInTheDocument()

    const summary = screen.getByText('What can a captain manage?').closest('summary') as HTMLElement
    expect(summary).toHaveClass('rounded-r4', 'focus-visible:ring-2')
    expect(summary.tabIndex).toBeGreaterThanOrEqual(0)

    fireEvent.change(search, { target: { value: 'captaincy' } })
    expect(document.querySelectorAll('[data-faq-entry]')).toHaveLength(1)
    fireEvent.click(summary)
    expect(summary.closest('details')).toHaveAttribute('open')
  })
})

describe('AdminPage restyle', () => {
  it('restyles the command centre without losing the rail, gates, hooks or link', async () => {
    useAuth.setState({ playerId: 'p_you', role: 'admin' })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/admin/overview']}>
          <Routes>
            <Route path="/admin/*" element={<AdminPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const heading = screen.getByRole('heading', { name: 'Operations overview' })
    expect(heading).toHaveClass('text-text')
    expect(document.querySelector('[data-admin-rail]')).toBeInTheDocument()
    expect(screen.getByText('Command center')).toBeInTheDocument()
    expect(screen.getByText('Local workspace')).toBeInTheDocument()
    expect(document.querySelector('[data-admin-refreshed-at]')).toHaveTextContent(
      /Waiting for data|Updated/,
    )

    const backLink = screen.getByRole('link', { name: /Back to player view/ })
    expect(backLink).toHaveAttribute('href', '/dashboard')
    const backButton = within(backLink).getByRole('button')
    expect(backButton).toHaveClass('rounded-r4', 'focus-visible:ring-2', 'focus-visible:ring-accent')
    expect((backButton as HTMLElement).tabIndex).toBeGreaterThanOrEqual(0)
  })
})

describe('NotFoundPage restyle', () => {
  it('uses token surfaces and keeps the native home link focusable', () => {
    render(<MemoryRouter><NotFoundPage /></MemoryRouter>)

    expect(screen.getByText('404')).toHaveClass('text-text')
    expect(screen.getByRole('heading', { name: 'Off the map' })).toBeInTheDocument()
    expect(screen.getByText(
      "The page you're looking for doesn't exist or has moved.",
    )).toBeInTheDocument()
    const panel = document.querySelector('.panel') as HTMLElement
    expect(panel).toHaveClass('rounded-r6', 'border-line', 'bg-panel', 'shadow-panel')

    const home = screen.getByRole('link', { name: 'Back to home' })
    expect(home).toHaveAttribute('href', '/')
    const button = within(home).getByRole('button')
    expect(button).toHaveClass('rounded-r4', 'focus-visible:ring-2', 'ring-offset-canvas')
    expect((button as HTMLElement).tabIndex).toBeGreaterThanOrEqual(0)
  })
})

describe('shared primitive restyle', () => {
  it('adds a default token focus ring that custom classes can override', () => {
    render(
      <>
        <Button>Default action</Button>
        <Button variant="secondary">Secondary action</Button>
        <Button className="focus-visible:ring-danger focus-visible:ring-offset-4">
          Custom focus
        </Button>
      </>,
    )

    const primary = screen.getByRole('button', { name: 'Default action' })
    expect(primary).toHaveClass(
      'rounded-r4',
      'focus-visible:outline-none',
      'focus-visible:ring-2',
      'focus-visible:ring-accent',
      'focus-visible:ring-offset-2',
      'ring-offset-canvas',
    )
    expect((primary as HTMLElement).tabIndex).toBeGreaterThanOrEqual(0)

    const secondary = screen.getByRole('button', { name: 'Secondary action' })
    expect(secondary).toHaveClass('border-line', 'bg-surface-raised', 'text-text')

    const custom = screen.getByRole('button', { name: 'Custom focus' })
    expect(custom).toHaveClass('focus-visible:ring-danger', 'focus-visible:ring-offset-4')
    expect(custom).not.toHaveClass('focus-visible:ring-accent')
    expect(custom).not.toHaveClass('focus-visible:ring-offset-2')
  })

  it('keeps container props, roles and actions while using token surfaces', () => {
    const onRetry = vi.fn()
    render(
      <>
        <Panel data-testid="token-panel" className="rounded-r6 bg-elevated">Panel body</Panel>
        <Badge tone="neutral" dot>Neutral</Badge>
        <Avatar name="Ada Lovelace" ring />
        <StatTile label="Wins" value="4" />
        <EmptyState title="No teams" description="Create one." />
        <ErrorState message="Could not load." onRetry={onRetry} />
      </>,
    )

    const panel = screen.getByTestId('token-panel')
    expect(panel).toHaveClass('panel', 'border-line', 'shadow-panel')
    expect(panel).toHaveClass('rounded-r6', 'bg-elevated')
    expect(panel).not.toHaveClass('bg-panel')

    const badge = screen.getByText('Neutral') as HTMLElement
    expect(badge).toHaveClass('rounded-r4', 'border-line', 'bg-elevated')
    expect(screen.getByLabelText('Ada Lovelace')).toHaveClass('bg-elevated', 'ring-offset-canvas')
    expect(screen.getByText('Wins').closest('.panel')).toHaveClass(
      'rounded-r5', 'border-line', 'bg-panel', 'shadow-panel',
    )
    expect(screen.getByText('No teams').parentElement).toHaveClass(
      'rounded-r6', 'border-line', 'bg-panel', 'shadow-panel',
    )

    const retry = screen.getByRole('button', { name: 'Try again' })
    expect(retry).toHaveClass('rounded-r4', 'focus-visible:ring-2')
    retry.click()
    expect(onRetry).toHaveBeenCalledOnce()
  })
})
