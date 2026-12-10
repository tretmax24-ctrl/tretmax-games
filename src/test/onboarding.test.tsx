import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { OnboardingChecklist } from '@/components/onboarding/OnboardingChecklist'
import { mockRepository } from '@/data/mockRepository'
import { useAuth } from '@/store/useAuth'

const STATE_KEY = 'tretmax:demo-state:v1'
const DISMISS_KEY = 'tretmax:onboarding:v1'

const wrap = (children: React.ReactNode) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter>{children}</MemoryRouter>
  </QueryClientProvider>
)

const steps = [
  { label: 'Complete your profile', href: '/profile' },
  { label: 'Join or create a team', href: '/teams' },
  { label: 'Register for a tournament', href: '/tournaments' },
  { label: 'Check in', href: '/tournaments' },
]

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('tretmax:auth:v1', JSON.stringify({ playerId: 'p_you', role: 'player' }))
  useAuth.setState({ playerId: 'p_you', role: 'player', handle: 'KampalaKid' })
})

describe('onboarding progress repository', () => {
  it('derives every step from seeded player, team, registration and check-in data', async () => {
    const progress = await mockRepository.getOnboardingProgress('p_you')

    expect(progress).toMatchObject({
      playerId: 'p_you',
      profileCompleted: true,
      teamJoined: true,
      tournamentEntered: true,
      checkedIn: true,
    })
    expect(Date.parse(progress.updatedAt)).toBeGreaterThan(0)
  })

  it('derives only the completed steps for a quieter player', async () => {
    localStorage.setItem(STATE_KEY, JSON.stringify({
      registrations: {},
      checkIns: {},
      teams: [],
      teamMemberships: [],
      playerPatches: { p_11: { bio: '', teamIds: [] } },
    }))

    const progress = await mockRepository.getOnboardingProgress('p_11')

    expect(progress.profileCompleted).toBe(false)
    expect(progress.teamJoined).toBe(false)
    expect(progress.tournamentEntered).toBe(false)
    expect(progress.checkedIn).toBe(false)
  })

  it('persists explicit step updates for the signed-in player', async () => {
    const updated = await mockRepository.setOnboardingStep('p_you', 'checkedIn', false)

    expect(updated.checkedIn).toBe(false)
    expect((await mockRepository.getOnboardingProgress('p_you')).checkedIn).toBe(false)
    expect(JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}').onboardingProgress).toBeDefined()
  })
})

describe('onboarding checklist', () => {
  it('renders four linked steps with accessible completion markers and no emoji', async () => {
    render(wrap(<OnboardingChecklist />))

    expect(await screen.findByRole('heading', { name: 'Get started' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText('Complete your profile complete')).toBeInTheDocument())
    for (const step of steps) {
      expect(screen.getByRole('link', { name: step.label })).toHaveAttribute('href', step.href)
      expect(screen.getByLabelText(`${step.label} complete`)).toBeInTheDocument()
    }
    expect(document.body.textContent).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u)
  })

  it('persists dismissal and stays hidden after a remount', async () => {
    const view = render(wrap(<OnboardingChecklist />))
    await screen.findByRole('heading', { name: 'Get started' })

    fireEvent.click(screen.getByRole('button', { name: 'Hide checklist' }))

    expect(screen.queryByRole('heading', { name: 'Get started' })).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(DISMISS_KEY) ?? '{}')).toMatchObject({ dismissed: true })
    view.unmount()
    render(wrap(<OnboardingChecklist />))
    expect(screen.queryByRole('heading', { name: 'Get started' })).not.toBeInTheDocument()
  })

  it('shows incomplete steps after an explicit repository update', async () => {
    await mockRepository.setOnboardingStep('p_you', 'profileCompleted', false)

    render(wrap(<OnboardingChecklist />))

    await waitFor(() => expect(screen.getByLabelText('Complete your profile incomplete')).toBeInTheDocument())
    await waitFor(() => expect(screen.getByLabelText('Join or create a team complete')).toBeInTheDocument())
  })
})
