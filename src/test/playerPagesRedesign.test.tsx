import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repository } from '@/data'
import { games as gameFixtures } from '@/data/fixtures/games'
import { players as playerFixtures } from '@/data/fixtures/players'
import { teams as teamFixtures } from '@/data/fixtures/teams'
import { tournaments as tournamentFixtures } from '@/data/fixtures/tournaments'
import { demoPlayerId } from '@/data/mockRepository'
import { DashboardPage } from '@/pages/DashboardPage'
import { LeaderboardsPage } from '@/pages/LeaderboardsPage'
import { TeamsPage } from '@/pages/TeamsPage'
import { useAuth } from '@/store/useAuth'
import type { LeaderboardEntry } from '@/types'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const readSource = (relative: string) => readFileSync(path.join(repoRoot, relative), 'utf8')

const sources = {
  dashboard: readSource('src/pages/DashboardPage.tsx'),
  leaderboards: readSource('src/pages/LeaderboardsPage.tsx'),
  teams: readSource('src/pages/TeamsPage.tsx'),
}

const leaderboardRows: LeaderboardEntry[] = playerFixtures.slice(0, 4).map((player, index) => ({
  rank: index + 1,
  playerId: player.id,
  gameId: 'codm',
  rankPoints: player.stats.rankPoints,
  wins: player.stats.wins,
  losses: player.stats.losses,
  winRate: player.stats.winRate,
  trend: 0,
}))

function wrap(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  localStorage.clear()
  useAuth.setState({
    playerId: demoPlayerId,
    email: 'player@tretmax.local',
    role: 'player',
    handle: 'KampalaKid',
  })
  vi.spyOn(repository, 'getPlayer').mockResolvedValue(
    playerFixtures.find((player) => player.id === demoPlayerId) ?? playerFixtures[0],
  )
  vi.spyOn(repository, 'getPlayers').mockResolvedValue(playerFixtures)
  vi.spyOn(repository, 'getTournaments').mockResolvedValue(tournamentFixtures)
  vi.spyOn(repository, 'getTeams').mockResolvedValue(teamFixtures)
  vi.spyOn(repository, 'getGames').mockResolvedValue(gameFixtures)
  vi.spyOn(repository, 'getActivity').mockResolvedValue([])
  vi.spyOn(repository, 'getResultSubmissions').mockResolvedValue([])
  vi.spyOn(repository, 'getNotifications').mockResolvedValue([])
  vi.spyOn(repository, 'getStaffAssignments').mockResolvedValue([])
  vi.spyOn(repository, 'getTeamMemberships').mockResolvedValue([])
  vi.spyOn(repository, 'getTeamInvitations').mockResolvedValue([])
  vi.spyOn(repository, 'getLeaderboards').mockResolvedValue(leaderboardRows)
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })
})

describe('player pages redesign source guards', () => {
  it('uses canonical token surfaces, lines, radii and muted text in every owned file', () => {
    for (const [name, source] of Object.entries(sources)) {
      expect(source, `${name} needs border-line`).toContain('border-line')
      expect(source, `${name} needs text-muted`).toContain('text-muted')
      expect(source, `${name} needs a token radius`).toMatch(/rounded-r[45]/)
    }
    expect(sources.dashboard).toContain('bg-canvas')
    expect(sources.dashboard).toContain('bg-surface')
    expect(sources.dashboard).toContain('bg-elevated')
    expect(sources.leaderboards).toContain('bg-panel')
    expect(sources.leaderboards).toContain('bg-surface')
    expect(sources.leaderboards).toContain('bg-elevated')
    expect(sources.teams).toContain('bg-canvas')
    expect(sources.teams).toContain('bg-elevated')
    expect(sources.teams).toContain('shadow-dialog')
  })

  it('has no legacy washes, white/black literals, aliases or arbitrary radii', () => {
    const legacy =
      /text-white(?:\/\d+)?\b|border-white(?:\/\d+)?\b|bg-black|bg-gradient|divider-gradient|backdrop-blur|blur-|glass|obsidian|bg-raised|bg-surface-raised|rounded-(?:lg|xl|2xl|3xl)\b/i

    for (const [name, source] of Object.entries(sources)) {
      expect(source, `${name} has a legacy literal`).not.toMatch(legacy)
      expect(source, `${name} uses an alias colour`).not.toMatch(/\b(?:volt|aqua|champagne|ice)\b/i)
      expect(source, `${name} has a joined label`).not.toMatch(/[—–]/)
      expect(source, `${name} uses accent outside primary actions`).not.toMatch(
        /tone="accent"|'accent'|text-accent|border-accent|bg-accent/,
      )
    }

    expect(sources.dashboard).not.toMatch(/\bember\b/i)
    expect(sources.leaderboards).not.toMatch(/\bember\b/i)
    // The two error-status paragraphs keep the token-backed `text-ember` class
    // asserted by src/test/teamInvitationsUi.test.tsx; no other ember use remains.
    expect(sources.teams.match(/\btext-ember\b/g) ?? []).toHaveLength(2)
    expect(sources.teams.replace(/\btext-ember\b/g, '')).not.toMatch(/\bember\b/i)
  })

  it('removes all-caps eyebrows while keeping the team tag formatting class', () => {
    for (const [name, source] of Object.entries(sources)) {
      expect(source, `${name} has an eyebrow label`).not.toMatch(/className="eyebrow|tracking-wider/i)
    }
    expect(sources.dashboard).not.toMatch(/uppercase/i)
    expect(sources.leaderboards).not.toMatch(/uppercase/i)
    expect(sources.teams).toMatch(/className="field uppercase\b/)
    expect(sources.teams.replace(/className="field uppercase\b/, '')).not.toMatch(/uppercase/i)
  })

  it('preserves every dashboard hook, route and protected copy string', () => {
    for (const hook of [
      'queryKeys.player(playerId!)',
      'repository.getPlayer',
      'queryKeys.tournaments({})',
      'queryKeys.teams',
      'queryKeys.activity',
      'queryKeys.submissions',
      'queryKeys.notifications',
      'data-dashboard-kpi',
      'canViewAdmin',
      'hasPermission(access, \'admin.view\')',
      'to="/tournaments"',
      'to="/profile"',
      'to="/teams"',
      'to="/leaderboards"',
      'to="/admin/overview"',
      'onRetry={() => void refetch()}',
    ]) {
      expect(sources.dashboard, `missing dashboard hook ${hook}`).toContain(hook)
    }
    for (const copy of [
      'Player operations',
      'Welcome back,',
      'Rank progression',
      'Check-ins due',
      'Live events',
      'Pending review',
      'Unread alerts',
      'My tournaments',
      'All events',
      'No events entered',
      'Register for an event to see it here.',
      'Operations queue',
      'Queue clear',
      'Live right now',
      'My teams',
      'No teams yet',
      'Recent activity',
      'Prize earnings',
      'Open admin dashboard',
      'Dashboard data could not be loaded.',
    ]) {
      expect(sources.dashboard, `missing dashboard copy ${copy}`).toContain(copy)
    }
  })

  it('preserves leaderboard filter, view, ranking and copy hooks', () => {
    for (const hook of [
      'queryKeys.leaderboards(gameId || undefined)',
      'repository.getLeaderboards(gameId || undefined)',
      'buildTeamLeaderboard',
      'rankTier',
      'aria-pressed',
      'setGameId',
      'setView',
      'to="/profile"',
      'to="/tournaments"',
      'onRetry={() => void refetch()}',
    ]) {
      expect(sources.leaderboards, `missing leaderboards hook ${hook}`).toContain(hook)
    }
    for (const copy of [
      'Verified results',
      'Competition standings',
      'Platform standings',
      'Scope',
      'All games',
      'players',
      'teams',
      'Standings',
      'rank points',
      'Full rankings',
      'No ranked players',
      'No ranked teams',
      'Only confirmed results affect these points.',
      'Compete to climb',
      'Leaderboards could not be loaded.',
    ]) {
      expect(sources.leaderboards, `missing leaderboards copy ${copy}`).toContain(copy)
    }
  })

  it('preserves the teams modal, invitation, roster and mutation hooks', () => {
    for (const hook of [
      'repository.createTeam',
      'repository.respondToInvitation',
      'repository.revokeInvitation',
      'repository.createTeamInvitation',
      'repository.removeTeamMember',
      'repository.transferCaptaincy',
      'data-invitation-id',
      'data-team-id',
      'aria-expanded',
      'aria-controls',
      'aria-live="polite"',
      'type="submit"',
      'setCreating(false)',
      'onClick={() => setCreating(false)}',
      'onRetry={() => void refetch()}',
    ]) {
      expect(sources.teams, `missing teams hook ${hook}`).toContain(hook)
    }
    expect(sources.teams).toMatch(/className="field uppercase\b/)
    for (const copy of [
      'Team roster',
      'Create team',
      'Invitations',
      'No team invitations',
      'Your teams',
      'No teams yet',
      'All teams',
      'Create a team',
      'Team name',
      'Tag',
      'Region',
      'Main game',
      'Cancel',
      'Team name must be at least 3 characters.',
      'Team tag must be at least 2 characters.',
      'Manage roster',
      'Invite player',
      'Transfer captaincy to',
      'Team statistics',
      'Teams could not be loaded.',
    ]) {
      expect(sources.teams, `missing teams copy ${copy}`).toContain(copy)
    }
  })
})

describe('dashboard redesign', () => {
  it('restyles KPI panels and links with tokens while keeping the data hooks', async () => {
    wrap(<DashboardPage />)

    await waitFor(() => expect(document.querySelectorAll('[data-dashboard-kpi]')).toHaveLength(4))
    for (const card of Array.from(document.querySelectorAll('[data-dashboard-kpi]'))) {
      expect(card).toHaveClass('rounded-r5', 'border-line', 'bg-panel', 'shadow-panel')
    }
    for (const label of ['Check-ins due', 'Live events', 'Pending review', 'Unread alerts']) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0)
    }

    const eyebrow = screen.getByText('Player operations')
    expect(eyebrow).toHaveClass('text-muted')
    expect(eyebrow.className).not.toMatch(/eyebrow|uppercase/)

    const allEvents = screen.getByRole('link', { name: 'All events' })
    expect(allEvents).toHaveAttribute('href', '/tournaments')
    expect(allEvents).toHaveClass('rounded-r4', 'text-muted', 'focus-visible:ring-2', 'focus-visible:ring-accent')
    expect(allEvents.className).not.toMatch(/text-accent/)
    expect(allEvents.tabIndex).toBeGreaterThanOrEqual(0)

    expect(screen.getByRole('link', { name: 'Find matches' })).toHaveAttribute('href', '/tournaments')
    expect(screen.getByRole('link', { name: 'View profile' })).toHaveAttribute('href', '/profile')
    expect(screen.getByRole('link', { name: 'Manage teams' })).toHaveAttribute('href', '/teams')
    expect(screen.getByRole('link', { name: 'Open leaderboards' })).toHaveAttribute('href', '/leaderboards')
    expect(screen.getByText('Rank progression')).toBeInTheDocument()
  })
})

describe('leaderboards redesign', () => {
  it('restyles filters and the view toggle with tokens and keeps their behavior', async () => {
    wrap(<LeaderboardsPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Competition standings' })).toHaveClass('text-text')
    expect(screen.getByText('Verified results')).toHaveAttribute('data-tone', 'neutral')
    expect(screen.getByText('Scope')).toHaveClass('text-muted')

    const all = screen.getByRole('button', { name: 'All games' })
    expect(all).toHaveAttribute('aria-pressed', 'true')
    expect(all).toHaveClass(
      'rounded-r4',
      'border-line',
      'bg-surface',
      'text-text',
      'focus-visible:ring-2',
      'focus-visible:ring-accent',
    )
    expect(all.className).not.toMatch(/text-accent|bg-accent/)

    const codm = await screen.findByRole('button', { name: 'CODM' })
    fireEvent.click(codm)
    await waitFor(() => expect(codm).toHaveAttribute('aria-pressed', 'true'))
    expect(all).toHaveAttribute('aria-pressed', 'false')

    const players = screen.getByRole('button', { name: 'players' })
    const teams = screen.getByRole('button', { name: 'teams' })
    expect(players).toHaveAttribute('aria-pressed', 'true')
    expect(players).toHaveClass('rounded-r4', 'bg-surface', 'text-text', 'focus-visible:ring-accent')
    expect(teams).toHaveClass('rounded-r4', 'bg-panel', 'text-muted', 'focus-visible:ring-accent')

    fireEvent.click(teams)
    await waitFor(() => expect(teams).toHaveAttribute('aria-pressed', 'true'))
    expect(await screen.findByText('Phantom Squad')).toBeInTheDocument()
  })

  it('keeps ranking links, table copy and footer on token surfaces', async () => {
    wrap(<LeaderboardsPage />)

    await screen.findByRole('heading', { name: 'Full rankings' })
    const profileLinks = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href') === '/profile')
    expect(profileLinks.length).toBeGreaterThan(0)
    for (const link of profileLinks) {
      expect(link).toHaveClass('rounded-r4', 'focus-visible:ring-2', 'focus-visible:ring-accent')
      expect(link.tabIndex).toBeGreaterThanOrEqual(0)
    }

    const rankPointsLabels = screen.getAllByText('rank points')
    expect(rankPointsLabels.length).toBeGreaterThan(0)
    for (const label of rankPointsLabels) {
      expect(label).toHaveClass('text-muted')
      expect(label.className).not.toMatch(/uppercase/)
    }

    expect(screen.getByText(/Only confirmed results affect these points/)).toHaveClass('text-muted')
    const compete = screen.getByRole('link', { name: /Compete to climb/ })
    expect(compete).toHaveAttribute('href', '/tournaments')
  })
})

describe('teams redesign', () => {
  it('restyles team cards and keeps roster controls focusable', async () => {
    wrap(<TeamsPage />)

    const allTeams = await screen.findByRole('heading', { name: 'All teams' })
    expect(allTeams).toHaveClass('text-text')
    const heading = (await screen.findAllByRole('heading', { name: 'Phantom Squad' }))[0]
    const card = heading.closest('.panel') as HTMLElement
    expect(card).toHaveClass('rounded-r5', 'border-line', 'bg-panel', 'shadow-panel')

    const manage = within(card).getByRole('button', { name: 'Manage roster' })
    expect(manage).toHaveClass('rounded-r4', 'focus-visible:ring-2', 'focus-visible:ring-accent')
    await fireEvent.click(manage)

    expect(within(card).getByLabelText('Invite player')).toHaveClass(
      'field',
      'rounded-r4',
      'focus-visible:ring-2',
      'focus-visible:ring-accent',
    )
    expect(within(card).getByLabelText('Transfer captaincy to')).toHaveClass('focus-visible:ring-accent')
    expect(within(card).getByRole('button', { name: 'Remove KampalaKid' })).toBeDisabled()
  })

  it('uses a token dialog with labelled, focusable inputs and unchanged close behavior', async () => {
    wrap(<TeamsPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Create team' }))
    const dialog = screen.getByRole('heading', { name: 'Create a team' }).closest('.panel') as HTMLElement
    expect(dialog).toHaveClass('rounded-r5', 'border-line', 'bg-elevated', 'shadow-dialog')

    for (const label of ['Team name', 'Tag', 'Region', 'Main game']) {
      const field = screen.getByLabelText(label)
      expect(field).toBeInTheDocument()
      expect(field).toHaveClass('rounded-r4', 'focus-visible:ring-2', 'focus-visible:ring-accent')
    }
    const tag = screen.getByLabelText('Tag')
    expect(tag).toHaveClass('uppercase')

    const close = dialog.querySelector('button[aria-label="Close"]') as HTMLElement
    expect(close).toHaveClass('rounded-r4', 'text-muted', 'focus-visible:ring-accent')
    const backdrop = dialog.previousElementSibling as HTMLElement
    expect(backdrop).toHaveClass('bg-canvas/80')
    expect(backdrop.className).not.toMatch(/bg-black/)

    fireEvent.click(within(dialog).getByRole('button', { name: 'Create team' }))
    expect(await screen.findByText('Team name must be at least 3 characters.')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('heading', { name: 'Create a team' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Create team' }))
    const reopened = screen.getByRole('heading', { name: 'Create a team' }).closest('.panel') as HTMLElement
    expect(reopened.previousElementSibling).toHaveClass('bg-canvas/80')
    fireEvent.click(reopened.previousElementSibling as HTMLElement)
    expect(screen.queryByRole('heading', { name: 'Create a team' })).toBeNull()
  })
})
