import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminRail } from '@/components/admin/AdminRail'
import { HelpPage } from '@/pages/HelpPage'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const readSource = (relative: string) => readFileSync(path.join(repoRoot, relative), 'utf8')

// Mode is controlled per test so the same rendered HelpPage can be checked in
// both local-workspace and Supabase modes without reloading the React graph.
const { mode } = vi.hoisted(() => ({ mode: { isSupabaseMode: false } }))
vi.mock('@/data', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/data')>()
  return {
    ...actual,
    get isSupabaseMode() {
      return mode.isSupabaseMode
    },
  }
})

describe('completed-event copy', () => {
  it('uses Event completed in the filter, detail sidebar and registration-closed copy', () => {
    const source = readSource('src/pages/TournamentsPage.tsx')

    expect(source).toContain("{ value: 'completed', label: 'Event completed' }")
    expect(source).toContain("tournament.status === 'completed' ? 'Event completed' : 'Entry'")
    expect(source).toContain("tournament.status === 'completed' ? 'Event completed' : 'Registration closed'")
    expect(source).not.toContain("label: 'Archived'")
    expect(source).not.toContain("'Event archived'")
  })
})

describe('shared empty states and tokens', () => {
  it('uses EmptyState instead of plain paragraphs for dashboard empty states', () => {
    const dashboard = readSource('src/pages/DashboardPage.tsx')

    for (const title of ['Queue clear', 'No live events', 'No teams yet', 'No recent activity']) {
      expect(dashboard, `dashboard should use an EmptyState titled ${title}`).toContain(`title="${title}"`)
    }
    expect(dashboard).not.toMatch(/<p[^>]*>No (check-ins|events are live|team memberships|activity has been)/)
  })

  it('keeps the matches empty state on the shared primitive', () => {
    expect(readSource('src/pages/admin/MatchesScreen.tsx')).toContain('<EmptyState')
  })

  it('replaces ad-hoc white opacity label tokens with text-muted', () => {
    for (const file of ['src/pages/SettingsPage.tsx', 'src/pages/ProfilePage.tsx']) {
      expect(readSource(file), `${file} should not use text-white/55`).not.toContain('text-white/55')
    }
  })

  it('keeps achievement colour classes within the defined theme palette', () => {
    const profile = readSource('src/pages/ProfilePage.tsx')
    const tailwindConfig = readSource('tailwind.config.js')
    const classes = Array.from(profile.matchAll(/text-(?:volt|aqua|violet|magenta)\b/g), (match) => match[0])

    expect(classes.length).toBeGreaterThan(0)
    for (const className of classes) {
      expect(tailwindConfig, `${className} should map to a theme colour`).toContain(`${className.slice(5)}:`)
    }
  })
})

describe('workspace chrome copy', () => {
  afterEach(() => {
    mode.isSupabaseMode = false
  })

  it('labels the admin rail with the data source actually in use', () => {
    mode.isSupabaseMode = true
    const supabaseView = render(
      <MemoryRouter><AdminRail visibleModules={['overview']} /></MemoryRouter>,
    )
    expect(screen.getByText('Operations console · Supabase')).toBeInTheDocument()
    expect(screen.queryByText('Operations console · local data')).not.toBeInTheDocument()
    supabaseView.unmount()

    mode.isSupabaseMode = false
    render(<MemoryRouter><AdminRail visibleModules={['overview']} /></MemoryRouter>)
    expect(screen.getByText('Operations console · local data')).toBeInTheDocument()
  })
})

describe('help guidance', () => {
  beforeEach(() => {
    mode.isSupabaseMode = false
  })

  afterEach(() => {
    mode.isSupabaseMode = false
  })

  it('keeps the local owner-recovery snippet unchanged and links to relevant pages', () => {
    render(<MemoryRouter><HelpPage /></MemoryRouter>)

    const entry = screen.getByText('How do I get access to the Admin dashboard?').closest('details')
    expect(entry).toHaveTextContent("localStorage['tretmax:auth:v1']")
    expect(entry).toHaveTextContent('{"playerId":"p_you","email":"you@example.com","role":"owner","handle":"Operator"}')
    for (const name of ['Tournament check-in help', 'Wallet', 'Admin dashboard']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument()
    }
    expect(screen.getByText(/Last updated/i)).toBeInTheDocument()
  })

  it('hides local owner-recovery instructions in Supabase mode', () => {
    mode.isSupabaseMode = true

    render(<MemoryRouter><HelpPage /></MemoryRouter>)

    const entry = screen.getByText('How do I get access to the Admin dashboard?').closest('details')
    expect(entry).not.toHaveTextContent("localStorage['tretmax:auth:v1']")
    expect(entry).not.toHaveTextContent('owner session for local testing')
    expect(entry).toHaveTextContent('Supabase roles are server-assigned')
  })
})
