import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repository } from '@/data'
import { games as gameFixtures } from '@/data/fixtures/games'
import { players as playerFixtures } from '@/data/fixtures/players'
import { tournaments as tournamentFixtures } from '@/data/fixtures/tournaments'
import { LandingPage } from '@/pages/LandingPage'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const landingSource = readFileSync(path.join(repoRoot, 'src/pages/LandingPage.tsx'), 'utf8')

function renderLanding() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function hero() {
  return document.querySelector('[data-landing-hero]') as HTMLElement
}

beforeEach(() => {
  localStorage.clear()
  // Reduced motion keeps the entrance wrappers at their final frame so DOM
  // assertions do not race the one-shot reveal.
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: query.includes('reduced-motion'),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  )
  vi.spyOn(repository, 'getGames').mockResolvedValue(gameFixtures)
  vi.spyOn(repository, 'getTournaments').mockResolvedValue(tournamentFixtures)
  vi.spyOn(repository, 'getPlayers').mockResolvedValue(playerFixtures)
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('landing page redesign', () => {
  it('gives the hero one dominant headline on the canvas, with a single panel fixture', () => {
    renderLanding()

    const section = hero()
    expect(section).not.toBeNull()
    expect(section).toHaveClass('bg-canvas', 'border-b', 'border-line')

    const headings = section.querySelectorAll('h1')
    expect(headings).toHaveLength(1)
    const headline = headings[0] as HTMLElement
    expect(headline).toHaveClass('font-display', 'text-3xl', 'sm:text-4xl', 'text-text')
    expect(headline).toHaveTextContent('Find a tournament. Climb the board.')

    // The headline lives in plain text, not inside an all-over glass card.
    const intro = section.querySelector('[data-landing-intro]') as HTMLElement
    expect(intro).not.toBeNull()
    expect(intro.closest('.panel')).toBeNull()
    expect(intro.className).not.toMatch(/glass|blur|gradient/i)

    const fixture = section.querySelector('[data-landing-featured]') as HTMLElement
    expect(fixture).not.toBeNull()
    expect(fixture).toHaveClass('bg-panel', 'rounded-r6', 'border-line')
    expect(fixture.className).not.toMatch(/glass|blur|gradient/i)

    // Supporting section headings stay smaller than the hero headline.
    expect(screen.getByRole('heading', { name: 'Featured competitions' })).toHaveClass('text-2xl')
  })

  it('constrains supporting copy to a readable measure with muted text and no all-caps eyebrow', () => {
    renderLanding()

    const supporting = screen.getByText(/Register for published events/)
    expect(supporting).toHaveClass('text-muted', 'max-w-prose')
    expect(screen.getByText(/Event status, entry and capacity come from/)).toHaveClass('text-muted', 'max-w-2xl')

    expect(landingSource).not.toMatch(/uppercase|text-5xl|text-6xl/i)
    expect(landingSource).not.toMatch(/—|--/)
  })

  it('keeps the data hooks, game art, tournament cards and every route intact', async () => {
    renderLanding()

    await waitFor(() => expect(screen.getAllByText('Live now').length).toBeGreaterThan(0))
    for (const label of ['Live now', 'Registration open', 'Events listed', 'Players ranked']) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0)
    }

    await waitFor(() =>
      expect(document.querySelectorAll('[data-game-art]').length).toBeGreaterThan(0),
    )

    for (const title of ['Volt Kraken Clash', 'Dust Storm Invitational', 'Blitz Masters Cup']) {
      // The first title also appears in the hero fixture, so allow both.
      expect((await screen.findAllByRole('heading', { name: title })).length).toBeGreaterThan(0)
    }

    const routes: Array<[string, string]> = [
      ['Browse events', '/tournaments'],
      ['View standings', '/leaderboards'],
      ['All events', '/tournaments'],
      ['All games', '/games'],
      ['Review open events', '/tournaments?status=registering'],
      ['Open standings', '/leaderboards'],
      ['Track competitions', '/tournaments'],
    ]
    for (const [name, href] of routes) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href)
    }
    expect(screen.getByRole('link', { name: 'Open event brief' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/tournaments\/t_/),
    )
  })

  it('keeps the primary CTA focusable with a visible focus ring and restrained accent', () => {
    renderLanding()

    const ctaLink = screen.getByRole('link', { name: 'Browse events' })
    expect(ctaLink.tabIndex).toBeGreaterThanOrEqual(0)
    const cta = within(ctaLink).getByRole('button')
    expect(cta).toHaveClass('bg-accent', 'rounded-r5', 'focus-visible:ring-2', 'focus-visible:ring-accent')

    const secondary = within(screen.getByRole('link', { name: 'View standings' })).getByRole('button')
    expect(secondary.className).not.toMatch(/bg-accent/)
    expect(secondary).toHaveClass('focus-visible:ring-2', 'focus-visible:ring-accent')

    // Accent colour is reserved for the CTA, not scattered across section links.
    expect(landingSource).not.toMatch(/text-accent/)
    expect(landingSource).toContain('focus-visible:ring-2')
  })

  it('uses token surfaces and radii on the top-level panels', () => {
    renderLanding()

    const fixture = hero().querySelector('[data-landing-featured]') as HTMLElement
    expect(fixture).toHaveClass('bg-panel', 'rounded-r6')

    for (const heading of ['Board at a glance', 'Up next on the calendar']) {
      const panel = screen.getByRole('heading', { name: heading }).closest('.panel') as HTMLElement
      expect(panel).toHaveClass('rounded-r5', 'bg-panel')
    }

    const info = screen.getByRole('heading', { name: 'Entry rules' }).closest('.panel') as HTMLElement
    expect(info).toHaveClass('rounded-r5', 'bg-panel')

    expect(landingSource).toContain('bg-canvas')
    expect(landingSource).toContain('bg-panel')
    expect(landingSource).toMatch(/rounded-r5/)
    expect(landingSource).toMatch(/rounded-r6/)
  })

  it('keeps entrance-only motion and the reduced-motion hook', () => {
    renderLanding()

    expect(document.querySelector('[data-motion]')).not.toBeNull()
    expect(landingSource).toContain('PageTransition')
    expect(landingSource).toContain('Reveal')
    expect(landingSource).toContain('AnimatedNumber')
    expect(landingSource).not.toMatch(/whileHover|onMouseMove|animate-spin|infinite/i)
  })

  it('contains no legacy glass, blur or gradient literals', () => {
    expect(landingSource).not.toMatch(/obsidian|glass|backdrop-blur|blur-|bg-gradient|gradient-/i)
  })
})
