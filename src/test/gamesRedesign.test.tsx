import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GameArtBackdrop, GameArtStrip } from '@/components/art/GameArt'
import { GameCard } from '@/components/cards/GameCard'
import { TournamentCard } from '@/components/cards/TournamentCard'
import { repository } from '@/data'
import { games as gameFixtures } from '@/data/fixtures/games'
import { players as playerFixtures } from '@/data/fixtures/players'
import { teams as teamFixtures } from '@/data/fixtures/teams'
import { tournaments as tournamentFixtures } from '@/data/fixtures/tournaments'
import { GameDetailPage, GamesPage } from '@/pages/GamesPage'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (relative: string) => readFileSync(path.join(repoRoot, relative), 'utf8')
const sources = {
  gamesPage: read('src/pages/GamesPage.tsx'),
  gameCard: read('src/components/cards/GameCard.tsx'),
  tournamentCard: read('src/components/cards/TournamentCard.tsx'),
  gameArt: read('src/components/art/GameArt.tsx'),
}

const codm = gameFixtures.find((game) => game.id === 'codm')!
const kraken = tournamentFixtures.find((event) => event.id === 't_kraken')!

const artPaths = [
  '/games/codm.jpg',
  '/games/pubgm.jpg',
  '/games/freefire.jpg',
  '/games/fc-mobile.jpg',
  '/games/efootball.jpg',
  '/games/8ball.jpg',
  '/games/chess.jpg',
]

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

function renderList() {
  return wrap(
    <MemoryRouter>
      <GamesPage />
    </MemoryRouter>,
  )
}

function renderDetail() {
  return wrap(
    <MemoryRouter initialEntries={[`/games/${codm.id}`]}>
      <Routes>
        <Route path="/games/:gameId" element={<GameDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  // Reduced motion keeps the one-shot reveal wrappers at their final frame.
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
  vi.spyOn(repository, 'getGame').mockResolvedValue(codm)
  vi.spyOn(repository, 'getLeaderboards').mockResolvedValue([])
  vi.spyOn(repository, 'getPlayers').mockResolvedValue(playerFixtures)
  vi.spyOn(repository, 'getTeams').mockResolvedValue(teamFixtures)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('games redesign source guards', () => {
  it('uses canonical token surfaces, lines, radii and muted text in every owned file', () => {
    for (const [name, source] of Object.entries(sources)) {
      expect(source, `${name} needs border-line`).toContain('border-line')
      expect(source, `${name} needs text-muted`).toContain('text-muted')
      expect(source, `${name} needs a token radius`).toMatch(/rounded-r[456]/)
    }

    expect(sources.gamesPage).toContain('bg-canvas')
    expect(sources.gamesPage).toContain('bg-panel')
    expect(sources.gamesPage).toContain('bg-surface')
    expect(sources.gamesPage).toContain('bg-elevated')
    for (const name of ['gameCard', 'tournamentCard'] as const) {
      expect(sources[name], `${name} needs a panel surface`).toContain('bg-panel')
      expect(sources[name], `${name} needs panel depth`).toContain('shadow-panel')
      expect(sources[name], `${name} needs a panel radius`).toContain('rounded-r5')
    }
  })

  it('has no legacy washes, white/black literals, alias colours or all-caps labels', () => {
    const legacy =
      /text-white(?:\/\d+)?\b|bg-black|bg-gradient|divider-gradient|backdrop-blur|blur-|glass|obsidian|\b(?:volt|aqua|ember|champagne|ice)\b|bg-raised|rounded-(?:lg|xl|2xl|3xl)\b/i

    for (const [name, source] of Object.entries(sources)) {
      expect(source, `${name} has a legacy literal`).not.toMatch(legacy)
      expect(source, `${name} has an all-caps eyebrow`).not.toMatch(/uppercase|tracking-widest/i)
      expect(source, `${name} has a joined label`).not.toMatch(/[—–]/)
      expect(source, `${name} uses accent outside actions`).not.toMatch(
        /tone="accent"|'accent'|text-accent|border-accent|bg-accent/,
      )
      expect(source, `${name} uses an inline game accent`).not.toContain('game.accent')
    }
  })

  it('preserves the game data hooks, routes, filters and every protected copy string', () => {
    for (const hook of [
      'queryKeys.games',
      'repository.getGames',
      'queryKeys.tournaments',
      'parseGamesScope',
      'gamesScopeToParam',
      'setSearchParams',
      'aria-pressed',
      'GameArtBackdrop',
      'GameArtStrip',
      'to="/games"',
      'to={`/tournaments?game=${game.id}`}',
      'to={`/leaderboards?game=${game.id}`}',
      'to="/teams"',
    ]) {
      expect(sources.gamesPage, `missing games hook ${hook}`).toContain(hook)
    }
    for (const copy of [
      'Competition titles',
      'Game index',
      'All games',
      '`${option} play`',
      'Any format',
      'Available games',
      'No games match this filter',
      'Games could not be loaded.',
      'Game brief',
      'Recorded stat',
      'Published events',
      'Competition rules',
      'Game snapshot',
      'Top ranked',
      'Top teams',
      'Find tournaments',
      'No events published',
      'Game not found',
      'View all',
      'Browse teams',
    ]) {
      expect(sources.gamesPage, `missing games copy ${copy}`).toContain(copy)
    }

    expect(sources.gameCard).toContain('to={`/games/${game.id}`}')
    expect(sources.gameCard).toContain('game.shortName')
    expect(sources.gameCard).toContain('game.tagline')
    expect(sources.gameCard).toContain('formatNumber(participants)')
    expect(sources.tournamentCard).toContain('to={`/tournaments/${tournament.id}`}')
    expect(sources.tournamentCard).toContain('Bracket full')
    expect(sources.tournamentCard).toContain('View event')

    for (const hook of ['data-game-art', 'data-art-fallback', 'getGameArt(gameId)', 'art.src']) {
      expect(sources.gameArt, `missing art hook ${hook}`).toContain(hook)
    }
    expect(sources.gameArt).toContain("loading={eager ? 'eager' : 'lazy'}")
  })
})

describe('games list redesign', () => {
  it('restyles the filters with token surfaces, sentence-case labels and visible focus', async () => {
    renderList()

    expect(screen.getByRole('heading', { level: 1, name: 'Competition titles' })).toHaveClass(
      'font-display',
      'text-text',
    )
    expect(screen.getByText('Game index')).toBeInTheDocument()
    expect(screen.getByText(/titles with their own formats/)).toHaveClass('text-muted')

    const all = screen.getByRole('button', { name: 'All games' })
    expect(all).toHaveAttribute('aria-pressed', 'true')
    expect(all).toHaveClass('rounded-r4', 'border-line', 'bg-surface', 'text-text')
    expect(all).toHaveClass('focus-visible:ring-2', 'focus-visible:ring-accent')
    expect(all.className).not.toMatch(/text-accent|bg-accent/)

    const solo = screen.getByRole('button', { name: 'solo play' })
    expect(solo).toHaveAttribute('aria-pressed', 'false')
    expect(solo).toHaveClass('rounded-r4', 'border-line', 'text-muted', 'focus-visible:ring-accent')
    fireEvent.click(solo)
    await waitFor(() => expect(solo).toHaveAttribute('aria-pressed', 'true'))
  })

  it('keeps the card links, copy and official art on token panels', async () => {
    renderList()

    await waitFor(() => expect(screen.getByText(/titles shown/)).toBeInTheDocument())
    expect(document.querySelectorAll('[data-game-art]').length).toBeGreaterThan(0)

    const link = document.querySelector('a[href="/games/codm"]') as HTMLElement
    expect(link).not.toBeNull()
    expect(link.tabIndex).toBeGreaterThanOrEqual(0)
    expect(link).toHaveClass('rounded-r5', 'focus-visible:ring-2', 'focus-visible:ring-accent')
    const card = link.closest('.panel') as HTMLElement
    expect(card).toHaveClass('rounded-r5', 'border-line', 'bg-panel', 'shadow-panel')
    expect(link.querySelector('img[src="/games/codm.jpg"]')).not.toBeNull()
    expect(within(link).getByText('CODM')).toBeInTheDocument()
    expect(within(link).getByText(codm.tagline)).toBeInTheDocument()
  })
})

describe('game detail redesign', () => {
  it('restyles the hero, brief and links without losing their copy or routes', async () => {
    renderDetail()

    await screen.findByRole('heading', { name: codm.name })
    const hero = document.querySelector('section') as HTMLElement
    expect(hero).toHaveClass('bg-panel', 'border-line')
    expect(hero.querySelector('img[src="/games/codm.jpg"]')).toHaveAttribute('loading', 'eager')

    const back = screen.getByRole('link', { name: 'All games' })
    expect(back).toHaveAttribute('href', '/games')
    expect(back).toHaveClass('rounded-r4', 'text-muted', 'focus-visible:ring-2', 'focus-visible:ring-accent')

    const find = screen.getByRole('link', { name: /Find tournaments/ })
    expect(find).toHaveAttribute('href', `/tournaments?game=${codm.id}`)
    expect(within(find).getByRole('button')).toHaveClass('focus-visible:ring-2', 'focus-visible:ring-accent')

    const brief = screen.getByRole('heading', { name: 'Game brief' }).closest('.panel') as HTMLElement
    expect(brief).toHaveClass('rounded-r5', 'border-line', 'bg-panel', 'shadow-panel')

    const recorded = screen.getAllByText('Recorded stat')[0]
    expect(recorded).toHaveClass('text-muted')
    expect(recorded.className).not.toMatch(/uppercase/)
    expect(screen.getByText(codm.tagline)).toHaveClass('text-muted')

    for (const heading of ['Published events', 'Competition rules', 'Game snapshot', 'Top ranked']) {
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
    }

    const viewAll = screen.getByRole('link', { name: 'View all' })
    expect(viewAll).toHaveAttribute('href', `/leaderboards?game=${codm.id}`)
    expect(viewAll).toHaveClass('text-muted')
    expect(viewAll.className).not.toMatch(/text-accent/)

    const browse = screen.getByRole('link', { name: 'Browse teams' })
    expect(browse).toHaveAttribute('href', '/teams')
    expect(browse.className).not.toMatch(/text-accent/)
  })
})

describe('shared cards and art redesign', () => {
  it('keeps GameCard content, link, focus and art on a token panel', () => {
    const { container } = render(
      <MemoryRouter>
        <GameCard game={codm} liveEvents={2} participants={1234} />
      </MemoryRouter>,
    )

    const link = screen.getByRole('link')
    expect(link).toHaveAttribute('href', `/games/${codm.id}`)
    expect(link.tabIndex).toBeGreaterThanOrEqual(0)
    expect(link).toHaveClass('rounded-r5', 'focus-visible:ring-2', 'focus-visible:ring-accent')
    expect(link.closest('.panel')).toHaveClass('rounded-r5', 'border-line', 'bg-panel', 'shadow-panel')
    expect(container.querySelector('img[src="/games/codm.jpg"]')).not.toBeNull()
    expect(within(link).getByText('CODM')).toBeInTheDocument()
    expect(within(link).getByText(codm.genre)).toBeInTheDocument()
    expect(within(link).getByText(codm.tagline)).toBeInTheDocument()
    expect(within(link).getByText('Solo and team')).toBeInTheDocument()
    expect(within(link).getByText('2 live events')).toBeInTheDocument()
    expect(within(link).getByText('1,234')).toBeInTheDocument()
    for (const chip of Array.from(container.querySelectorAll('.status-chip'))) {
      expect(chip).toHaveAttribute('data-tone', 'neutral')
    }
  })

  it('keeps TournamentCard copy, link and art on a token panel', () => {
    const { container } = render(
      <MemoryRouter>
        <TournamentCard tournament={kraken} />
      </MemoryRouter>,
    )

    const link = screen.getByRole('link')
    expect(link).toHaveAttribute('href', `/tournaments/${kraken.id}`)
    expect(link.tabIndex).toBeGreaterThanOrEqual(0)
    expect(link).toHaveClass('rounded-r5', 'focus-visible:ring-2', 'focus-visible:ring-accent')
    expect(link.closest('.panel')).toHaveClass('rounded-r5', 'border-line', 'bg-panel', 'shadow-panel')
    expect(container.querySelector(`img[src="/games/${kraken.gameId}.jpg"]`)).not.toBeNull()
    expect(within(link).getByRole('heading', { name: kraken.title })).toHaveClass('line-clamp-2')
    expect(within(link).getByText(kraken.description)).toHaveClass('line-clamp-2')
    expect(within(link).getByText('Featured')).toHaveAttribute('data-tone', 'neutral')
    expect(container.querySelectorAll('.text-accent')).toHaveLength(0)
  })

  it('keeps the official image source and data hooks without gradient or scanline washes', () => {
    const { container } = render(<GameArtBackdrop gameId="codm" />)
    const wrapper = container.firstElementChild as HTMLElement

    expect(wrapper).toHaveAttribute('data-game-art', 'codm')
    expect(wrapper).toHaveAttribute('aria-hidden', 'true')
    expect(wrapper).toHaveClass('rounded-r4')

    const fallback = wrapper.querySelector<HTMLElement>('[data-art-fallback]')
    expect(fallback).not.toBeNull()
    expect(fallback!.style.background).toContain('gradient')

    const image = wrapper.querySelector('img')
    expect(image).toHaveAttribute('src', '/games/codm.jpg')
    expect(image).toHaveAttribute('alt', '')
    expect(image).toHaveAttribute('aria-hidden', 'true')
    expect(wrapper.querySelector('.scanlines')).toBeNull()
    expect(Array.from(wrapper.children).some((child) => /bg-gradient|blur|glass/i.test(child.className))).toBe(false)
  })

  it('renders all seven strip images with sentence-case short-name labels', () => {
    const { container } = render(<GameArtStrip />)

    const sources = Array.from(container.querySelectorAll('img')).map((image) => image.getAttribute('src'))
    expect(sources.sort()).toEqual([...artPaths].sort())
    for (const image of Array.from(container.querySelectorAll('img'))) {
      expect(image).toHaveAttribute('alt', '')
      expect(image).toHaveAttribute('aria-hidden', 'true')
    }
    for (const game of gameFixtures) {
      const label = screen.getByText(game.shortName)
      expect(label.className).not.toMatch(/uppercase|text-white/i)
    }
  })
})
