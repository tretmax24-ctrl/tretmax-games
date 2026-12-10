import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repository } from '@/data'
import { loadState, saveState, demoPlayerId } from '@/data/mockRepository'
import type { AppNotification, Match } from '@/types'
import { NotificationsPage } from '@/pages/NotificationsPage'
import { TeamsPage } from '@/pages/TeamsPage'
import { useAuth } from '@/store/useAuth'
import type { TeamInvitation } from '@/types'

function renderPage(element: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{element}</MemoryRouter>
    </QueryClientProvider>,
  )
}

function seedInvitations(invitations: TeamInvitation[]) {
  const state = loadState()
  state.teamInvitations = invitations
  saveState(state)
}

function seedNotifications(notifications: AppNotification[]) {
  const state = loadState()
  state.notifications = notifications
  saveState(state)
}

function invitationNotification(id: string, invitationId: string, title: string): AppNotification {
  return {
    id,
    type: 'invitation',
    title,
    body: 'A team needs your response.',
    invitationId,
    createdAt: '2026-11-21T09:00:00Z',
    read: false,
  }
}

function politeLiveStatus(container: ParentNode) {
  return container.querySelector('p[role="status"][aria-live="polite"]')
}

const incoming: TeamInvitation = {
  id: 'inv_in',
  teamId: 't_vortex',
  inviterId: 'p_10',
  inviteeId: demoPlayerId,
  status: 'pending',
  createdAt: '2026-11-01T00:00:00.000Z',
  expiresAt: '2099-01-01T00:00:00.000Z',
}

const outgoing: TeamInvitation = {
  id: 'inv_out',
  teamId: 't_phantom',
  inviterId: demoPlayerId,
  inviteeId: 'p_3',
  status: 'pending',
  createdAt: '2026-11-01T00:00:00.000Z',
  expiresAt: '2099-01-01T00:00:00.000Z',
}

beforeEach(() => {
  localStorage.clear()
  useAuth.setState({ playerId: demoPlayerId, email: 'captain@tretmax.local', role: 'player', handle: 'KampalaKid' })
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('TeamsPage invitations', () => {
  it('shows incoming invitations with team, inviter and expiry date', async () => {
    seedInvitations([incoming])

    renderPage(<TeamsPage />)

    const section = await screen.findByRole('region', { name: 'Invitations' })
    expect(await within(section).findByText('Vortex Gaming')).toBeInTheDocument()
    expect(within(section).getByText('GrandMasterX')).toBeInTheDocument()
    expect(within(section).getByText(/1 Jan 2099/)).toBeInTheDocument()
    expect(within(section).getByRole('button', { name: 'Accept' })).toBeEnabled()
    expect(within(section).getByRole('button', { name: 'Decline' })).toBeEnabled()
  })

  it('accepts an incoming invitation and adds the viewer to the team', async () => {
    seedInvitations([incoming])

    renderPage(<TeamsPage />)

    const section = await screen.findByRole('region', { name: 'Invitations' })
    await fireEvent.click(await within(section).findByRole('button', { name: 'Accept' }))

    expect(await screen.findByText('Invitation accepted.')).toBeInTheDocument()
    const yourTeams = screen.getByRole('region', { name: 'Your teams' })
    await waitFor(() => expect(within(yourTeams).getByText('Vortex Gaming')).toBeInTheDocument())
    await waitFor(() => expect(within(section).queryByText('Vortex Gaming')).toBeNull())
  })

  it('declines an incoming invitation without joining the team', async () => {
    seedInvitations([incoming])

    renderPage(<TeamsPage />)

    const section = await screen.findByRole('region', { name: 'Invitations' })
    await fireEvent.click(await within(section).findByRole('button', { name: 'Decline' }))

    expect(await screen.findByText('Invitation declined.')).toBeInTheDocument()
    await waitFor(() => expect(within(section).queryByText('Vortex Gaming')).toBeNull())
    const yourTeams = screen.getByRole('region', { name: 'Your teams' })
    expect(within(yourTeams).queryByText('Vortex Gaming')).toBeNull()
  })

  it('shows outgoing invitations for captained teams and revokes them', async () => {
    seedInvitations([outgoing])

    renderPage(<TeamsPage />)

    const section = await screen.findByRole('region', { name: 'Invitations' })
    expect(await within(section).findByText('VoidStriker')).toBeInTheDocument()
    await fireEvent.click(within(section).getByRole('button', { name: 'Revoke' }))

    expect(await screen.findByText('Invitation revoked.')).toBeInTheDocument()
    await waitFor(() => expect(within(section).queryByText('VoidStriker')).toBeNull())
  })

  it('shows an empty state when there are no invitations', async () => {
    seedInvitations([])

    renderPage(<TeamsPage />)

    expect(await screen.findByText('No team invitations')).toBeInTheDocument()
  })

  it('hides invitations from signed-out visitors', async () => {
    seedInvitations([incoming])
    renderPage(<TeamsPage />)
    expect(await screen.findByRole('region', { name: 'Invitations' })).toBeInTheDocument()

    useAuth.setState({ playerId: null, email: null, role: 'player', handle: null })

    await waitFor(() => expect(screen.queryByRole('region', { name: 'Invitations' })).toBeNull())
  })

  it('renders invitation errors with the danger token', async () => {
    seedInvitations([incoming])
    vi.spyOn(repository, 'respondToInvitation').mockRejectedValueOnce(new Error('network down'))

    renderPage(<TeamsPage />)
    const section = await screen.findByRole('region', { name: 'Invitations' })
    await fireEvent.click(await within(section).findByRole('button', { name: 'Accept' }))

    expect(await screen.findByText('Unable to respond: network down')).toHaveClass('text-ember')
  })

  it('keeps a polite live region mounted before any invitation status is set', async () => {
    seedInvitations([incoming])

    renderPage(<TeamsPage />)
    const section = await screen.findByRole('region', { name: 'Invitations' })

    expect(politeLiveStatus(section)).not.toBeNull()
    expect(politeLiveStatus(section)?.textContent).toBe('')
    expect(politeLiveStatus(section)).not.toHaveClass('data-row')
  })

  it('disables only the pending invitation response, not other invitations', async () => {
    seedInvitations([{ ...incoming, id: 'inv_slow' }, { ...incoming, id: 'inv_fast' }])
    const respond = repository.respondToInvitation.bind(repository)
    vi.spyOn(repository, 'respondToInvitation').mockImplementation((id, accept) =>
      id === 'inv_slow' ? new Promise<TeamInvitation>(() => {}) : respond(id, accept))

    renderPage(<TeamsPage />)
    const section = await screen.findByRole('region', { name: 'Invitations' })
    await within(section).findAllByText('Vortex Gaming')
    const slowRow = section.querySelector('[data-invitation-id="inv_slow"]') as HTMLElement
    const fastRow = section.querySelector('[data-invitation-id="inv_fast"]') as HTMLElement
    const slowAccept = await within(slowRow).findByRole('button', { name: 'Accept' })

    await fireEvent.click(slowAccept)

    await waitFor(() => expect(slowAccept).toBeDisabled())
    expect(within(fastRow).getByRole('button', { name: 'Accept' })).toBeEnabled()
  })

  it('disables only the pending revocation, not other outgoing invitations', async () => {
    seedInvitations([
      { ...outgoing, id: 'inv_out_slow' },
      { ...outgoing, id: 'inv_out_fast', inviteeId: 'p_8' },
    ])
    const revoke = repository.revokeInvitation.bind(repository)
    vi.spyOn(repository, 'revokeInvitation').mockImplementation((id) =>
      id === 'inv_out_slow' ? new Promise<TeamInvitation>(() => {}) : revoke(id))

    renderPage(<TeamsPage />)
    const section = await screen.findByRole('region', { name: 'Invitations' })
    await within(section).findByText('VoidStriker')
    const slowRow = section.querySelector('[data-invitation-id="inv_out_slow"]') as HTMLElement
    const fastRow = section.querySelector('[data-invitation-id="inv_out_fast"]') as HTMLElement
    const slowRevoke = await within(slowRow).findByRole('button', { name: 'Revoke' })

    await fireEvent.click(slowRevoke)

    await waitFor(() => expect(slowRevoke).toBeDisabled())
    expect(within(fastRow).getByRole('button', { name: 'Revoke' })).toBeEnabled()
  })
})

async function captainedCard(teamName: string) {
  const yourTeams = await screen.findByRole('region', { name: 'Your teams' })
  const heading = await within(yourTeams).findByRole('heading', { name: teamName })
  return heading.closest('.panel') as HTMLElement
}

describe('TeamsPage roster management', () => {
  it('offers a labelled invite select that excludes current members', async () => {
    seedInvitations([])
    renderPage(<TeamsPage />)

    const card = await captainedCard('Phantom Squad')
    const disclosure = within(card).getByRole('button', { name: 'Manage roster' })
    expect(disclosure).toHaveAttribute('aria-expanded', 'false')

    await fireEvent.click(disclosure)

    expect(disclosure).toHaveAttribute('aria-expanded', 'true')
    const select = within(card).getByLabelText('Invite player')
    expect(within(select).getByRole('option', { name: 'GoalMachine' })).toBeInTheDocument()
    expect(within(select).queryByRole('option', { name: 'VoidStriker' })).toBeNull()
    expect(within(select).queryByRole('option', { name: 'KampalaKid' })).toBeNull()
  })

  it('invites a selected player and shows a pending outgoing invitation', async () => {
    seedInvitations([])
    renderPage(<TeamsPage />)

    const card = await captainedCard('Phantom Squad')
    await fireEvent.click(within(card).getByRole('button', { name: 'Manage roster' }))
    await fireEvent.change(within(card).getByLabelText('Invite player'), { target: { value: 'p_8' } })
    await fireEvent.click(within(card).getByRole('button', { name: 'Invite' }))

    expect(await screen.findByText('GoalMachine invited to Phantom Squad.')).toBeInTheDocument()
    const section = screen.getByRole('region', { name: 'Invitations' })
    expect(await within(section).findByText('GoalMachine')).toBeInTheDocument()
    expect(within(section).getByRole('button', { name: 'Revoke' })).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: 'Remove GoalMachine' })).toBeNull()
  })

  it('renders roster invitation errors with the danger token', async () => {
    seedInvitations([])
    vi.spyOn(repository, 'createTeamInvitation').mockRejectedValueOnce(new Error('network down'))

    renderPage(<TeamsPage />)
    const card = await captainedCard('Phantom Squad')
    await fireEvent.click(within(card).getByRole('button', { name: 'Manage roster' }))
    await fireEvent.change(within(card).getByLabelText('Invite player'), { target: { value: 'p_8' } })
    await fireEvent.click(within(card).getByRole('button', { name: 'Invite' }))

    expect(await screen.findByText('Unable to invite: network down')).toHaveClass('text-ember')
  })

  it('keeps a polite live region mounted in the open roster before any status is set', async () => {
    seedInvitations([])

    renderPage(<TeamsPage />)
    const card = await captainedCard('Phantom Squad')
    await fireEvent.click(within(card).getByRole('button', { name: 'Manage roster' }))

    expect(politeLiveStatus(card)).not.toBeNull()
    expect(politeLiveStatus(card)?.textContent).toBe('')
    expect(politeLiveStatus(card)).not.toHaveClass('data-row')
  })

  it('lets a newly invited player accept from their own session and join the roster', async () => {
    seedInvitations([{
      id: 'inv_for_p8',
      teamId: 't_phantom',
      inviterId: demoPlayerId,
      inviteeId: 'p_8',
      status: 'pending',
      createdAt: '2026-11-01T00:00:00.000Z',
      expiresAt: '2099-01-01T00:00:00.000Z',
    }])
    localStorage.setItem('tretmax:auth:v1', JSON.stringify({
      playerId: 'p_8', email: 'p8@tretmax.local', role: 'player', handle: 'GoalMachine',
    }))
    useAuth.setState({ playerId: 'p_8', email: 'p8@tretmax.local', role: 'player', handle: 'GoalMachine' })

    renderPage(<TeamsPage />)

    const section = await screen.findByRole('region', { name: 'Invitations' })
    expect(await within(section).findByText('Phantom Squad')).toBeInTheDocument()
    await fireEvent.click(within(section).getByRole('button', { name: 'Accept' }))

    expect(await screen.findByText('Invitation accepted.')).toBeInTheDocument()
    const yourTeams = screen.getByRole('region', { name: 'Your teams' })
    expect(await within(yourTeams).findByRole('heading', { name: 'Phantom Squad' })).toBeInTheDocument()
  })

  it('disables removal of the captain and removes other members', async () => {
    seedInvitations([])
    renderPage(<TeamsPage />)

    const card = await captainedCard('Phantom Squad')
    await fireEvent.click(within(card).getByRole('button', { name: 'Manage roster' }))

    expect(within(card).getByRole('button', { name: 'Remove KampalaKid' })).toBeDisabled()
    await fireEvent.click(within(card).getByRole('button', { name: 'Remove VoidStriker' }))

    expect(await screen.findByText('VoidStriker removed from Phantom Squad.')).toBeInTheDocument()
    await waitFor(() => expect(within(card).queryByRole('button', { name: 'Remove VoidStriker' })).toBeNull())
  })

  it('transfers captaincy only after a native confirmation', async () => {
    seedInvitations([])
    renderPage(<TeamsPage />)

    const card = await captainedCard('Phantom Squad')
    await fireEvent.click(within(card).getByRole('button', { name: 'Manage roster' }))
    await fireEvent.change(within(card).getByLabelText('Transfer captaincy to'), { target: { value: 'p_3' } })

    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await fireEvent.click(within(card).getByRole('button', { name: 'Transfer captaincy' }))
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('VoidStriker'))
    expect(screen.queryByText(/is now captain of/)).toBeNull()

    confirm.mockReturnValue(true)
    await fireEvent.click(within(card).getByRole('button', { name: 'Transfer captaincy' }))

    expect(await screen.findByText('VoidStriker is now captain of Phantom Squad.')).toBeInTheDocument()
    await waitFor(() => expect(within(card).queryByRole('button', { name: 'Manage roster' })).toBeNull())
    expect(within(card).queryByText('Captain')).toBeNull()
  })

  it('does not offer roster management for a team the viewer does not captain', async () => {
    seedInvitations([])
    renderPage(<TeamsPage />)

    const yourTeams = await screen.findByRole('region', { name: 'Your teams' })
    expect(within(yourTeams).queryByRole('heading', { name: 'Vortex Gaming' })).toBeNull()
    const owned = await captainedCard('Phantom Squad')
    expect(within(owned).getByRole('button', { name: 'Manage roster' })).toBeInTheDocument()
    const heading = (await screen.findAllByRole('heading', { name: 'Vortex Gaming' }))[0]
    const card = heading.closest('.panel') as HTMLElement
    expect(within(card).queryByRole('button', { name: 'Manage roster' })).toBeNull()
  })
})

describe('NotificationsPage invitation actions', () => {
  const fixtureInvitation: TeamInvitation = {
    id: 'inv_fixture',
    teamId: 't_vortex',
    inviterId: 'p_10',
    inviteeId: demoPlayerId,
    status: 'pending',
    createdAt: '2026-11-20T00:00:00.000Z',
    expiresAt: '2099-01-01T00:00:00.000Z',
  }

  async function notificationFor(title: string) {
    const button = await screen.findByRole('button', { name: new RegExp(title) })
    return button.closest('[data-notification-id]') as HTMLElement
  }

  it('offers Accept and Decline only on invitation notifications', async () => {
    seedInvitations([fixtureInvitation])
    renderPage(<NotificationsPage />)

    const invitation = await notificationFor('Team invitation awaiting response')
    expect(await within(invitation).findByRole('button', { name: 'Accept' })).toBeEnabled()
    expect(within(invitation).getByRole('button', { name: 'Decline' })).toBeEnabled()
    const other = await notificationFor('Match starting soon')
    expect(within(other).queryByRole('button', { name: 'Accept' })).toBeNull()
  })

  it('does not offer actions for an invitation addressed to someone else', async () => {
    seedInvitations([{ ...fixtureInvitation, inviteeId: 'p_3' }])
    useAuth.setState({ playerId: 'p_6', email: 'p6@tretmax.local', role: 'player', handle: 'Spectator' })

    renderPage(<NotificationsPage />)

    const invitation = await notificationFor('Team invitation awaiting response')
    expect(within(invitation).queryByRole('button', { name: 'Accept' })).toBeNull()
    expect(within(invitation).queryByRole('button', { name: 'Decline' })).toBeNull()
  })

  it('accepts an invitation from a notification and disables its actions', async () => {
    seedInvitations([fixtureInvitation])
    renderPage(<NotificationsPage />)

    const invitation = await notificationFor('Team invitation awaiting response')
    await fireEvent.click(await within(invitation).findByRole('button', { name: 'Accept' }))

    expect(await screen.findByText('Invitation accepted.')).toBeInTheDocument()
    expect(within(invitation).getByRole('button', { name: 'Accept' })).toBeDisabled()
    expect(within(invitation).getByRole('button', { name: 'Decline' })).toBeDisabled()
  })

  it('declines an invitation from a notification and keeps the filters intact', async () => {
    seedInvitations([fixtureInvitation])
    renderPage(<NotificationsPage />)

    const invitation = await notificationFor('Team invitation awaiting response')
    await fireEvent.click(await within(invitation).findByRole('button', { name: 'Decline' }))

    expect(await screen.findByText('Invitation declined.')).toBeInTheDocument()
    expect(within(invitation).getByRole('button', { name: 'Decline' })).toBeDisabled()
    await fireEvent.click(screen.getByRole('button', { name: /unread/ }))
    expect(screen.getByRole('button', { name: 'all' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('marks a notification read when the Mark read hint is clicked', async () => {
    seedNotifications([{ ...invitationNotification('n_hint', 'inv_fixture', 'Hint target'), type: 'match' }])

    renderPage(<NotificationsPage />)
    await screen.findByText('Hint target')
    await fireEvent.click(screen.getByText('Mark read'))

    await waitFor(() => expect(loadState().notifications.find((item) => item.id === 'n_hint')?.read).toBe(true))
    await waitFor(() => expect(screen.queryByText('Mark read')).toBeNull())
  })

  it('renders invitation response errors with the danger token', async () => {
    seedInvitations([fixtureInvitation])
    vi.spyOn(repository, 'respondToInvitation').mockRejectedValueOnce(new Error('network down'))

    renderPage(<NotificationsPage />)
    const invitation = await notificationFor('Team invitation awaiting response')
    await fireEvent.click(await within(invitation).findByRole('button', { name: 'Accept' }))

    expect(await screen.findByText('Unable to respond: network down')).toHaveClass('text-ember')
  })

  it('allows a failed invitation response to be retried', async () => {
    seedInvitations([fixtureInvitation])
    vi.spyOn(repository, 'respondToInvitation').mockRejectedValueOnce(new Error('temporary failure'))

    renderPage(<NotificationsPage />)
    const invitation = await notificationFor('Team invitation awaiting response')
    const accept = await within(invitation).findByRole('button', { name: 'Accept' })
    await fireEvent.click(accept)
    expect(await screen.findByText('Unable to respond: temporary failure')).toBeInTheDocument()
    expect(accept).toBeEnabled()

    await fireEvent.click(accept)

    expect(await screen.findByText('Invitation accepted.')).toBeInTheDocument()
  })

  it('keeps a polite live region mounted before any invitation status is set', async () => {
    seedInvitations([fixtureInvitation])

    renderPage(<NotificationsPage />)
    await screen.findByText('Team invitation awaiting response')

    expect(politeLiveStatus(document.body)).not.toBeNull()
    expect(politeLiveStatus(document.body)?.textContent).toBe('')
    expect(politeLiveStatus(document.body)).not.toHaveClass('data-row')
  })

  it('disables only the pending invitation response, not other invitations', async () => {
    seedNotifications([
      invitationNotification('n_slow', 'inv_slow', 'Slow invitation'),
      invitationNotification('n_fast', 'inv_fast', 'Fast invitation'),
    ])
    seedInvitations([
      { ...fixtureInvitation, id: 'inv_slow' },
      { ...fixtureInvitation, id: 'inv_fast' },
    ])
    const respond = repository.respondToInvitation.bind(repository)
    vi.spyOn(repository, 'respondToInvitation').mockImplementation((id, accept) =>
      id === 'inv_slow' ? new Promise<TeamInvitation>(() => {}) : respond(id, accept))

    renderPage(<NotificationsPage />)
    const slow = await notificationFor('Slow invitation')
    const fast = await notificationFor('Fast invitation')
    const slowAccept = await within(slow).findByRole('button', { name: 'Accept' })

    await fireEvent.click(slowAccept)

    await waitFor(() => expect(slowAccept).toBeDisabled())
    expect(within(fast).getByRole('button', { name: 'Accept' })).toBeEnabled()
  })
})

describe('TeamsPage team statistics', () => {
  it('shows a loading state and then derived team statistics', async () => {
    const state = loadState()
    state.matches = [
      {
        id: 'm_win', tournamentId: 't_kampala', matchType: 'team', status: 'completed',
        a: { id: 't_phantom', label: 'Phantom Squad', seed: 1 },
        b: { id: 't_vortex', label: 'Vortex Gaming', seed: 2 },
        winnerId: 't_phantom', scheduledAt: '2026-11-01T10:00:00Z',
      },
      {
        id: 'm_loss', tournamentId: 't_kampala', matchType: 'team', status: 'completed',
        a: { id: 't_vortex', label: 'Vortex Gaming', seed: 2 },
        b: { id: 't_phantom', label: 'Phantom Squad', seed: 1 },
        winnerId: 't_vortex', scheduledAt: '2026-11-02T10:00:00Z',
      },
    ] as Match[]
    saveState(state)
    seedInvitations([])

    renderPage(<TeamsPage />)

    expect((await screen.findAllByText('Loading team stats…')).length).toBeGreaterThan(0)
    const card = await captainedCard('Phantom Squad')
    expect(await within(card).findByText(/2 matches/)).toBeInTheDocument()
    expect(within(card).getByText(/1W · 1L/)).toBeInTheDocument()
    expect(within(card).getByText(/tournament/)).toBeInTheDocument()
  })

  it('shows an empty stats state for a team with no recorded results', async () => {
    seedInvitations([])
    renderPage(<TeamsPage />)

    const heading = (await screen.findAllByRole('heading', { name: 'Knight Shift' }))[0]
    const card = heading.closest('.panel') as HTMLElement
    expect(await within(card).findByText('No recorded stats yet')).toBeInTheDocument()
  })
})
