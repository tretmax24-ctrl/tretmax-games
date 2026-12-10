import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AdminDistribution, ActionMessage, AdminPanel } from '@/components/admin/AdminPrimitives'
import { AdminRail } from '@/components/admin/AdminRail'
import { ApprovalsScreen } from '@/pages/admin/ApprovalsScreen'
import { useAuth } from '@/store/useAuth'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (relative: string) => readFileSync(path.join(repoRoot, relative), 'utf8')

const screens = [
  'ApprovalsScreen',
  'AuditScreen',
  'ContentScreen',
  'DisputesScreen',
  'FinanceScreen',
  'MatchesScreen',
  'OverviewScreen',
  'PlayersScreen',
  'RegistrationsScreen',
  'ResultsScreen',
  'SettingsScreen',
  'StaffScreen',
  'TournamentsScreen',
]

const ownedPaths = [
  ...screens.map((name) => `src/pages/admin/${name}.tsx`),
  'src/components/admin/AdminRail.tsx',
  'src/components/admin/AdminPrimitives.tsx',
  'src/components/admin/AnalyticsPanels.tsx',
]

const sources = Object.fromEntries(ownedPaths.map((file) => [file, read(file)])) as Record<string, string>

const legacyDecor =
  /glass|blur-|backdrop-blur|bg-gradient|gradient-|obsidian|\bbg-black\b|\btext-white(?:\/\d+)?\b|\bborder-white(?:\/\d+)?\b|\bbg-white(?:\/\d+)?\b|\bdivide-white(?:\/\d+)?\b|\bbg-ink-\d+\b|accent-\[|bg-\[var\(--aurora\)\]|rounded-(?:md|lg|xl|2xl|3xl)\b|\buppercase\b|tracking-wid(?:er|est)|tracking-\[0\.\d+em\]/i
const legacyColor =
  /\b(?:bg|text|border|divide|ring|fill|stroke|accent)-(?:volt|aqua|ember|champagne|ice|violet|magenta)(?:\/|\b)/i
const legacyTone = /\b(?:tone|variant)=["'](?:volt|aqua|ember|violet|magenta|outline-volt)["']|\btone:\s*['"](?:volt|aqua|ember|violet|magenta)['"]/

function wrap(ui: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('admin sub-screen redesign source guards', () => {
  it('uses token surfaces, lines, radii, depth and muted text in every owned file', () => {
    for (const [name, source] of Object.entries(sources)) {
      expect(source, `${name} needs a token surface`).toMatch(/bg-(?:panel|surface|elevated)\b/)
      expect(source, `${name} needs border-line`).toContain('border-line')
      expect(source, `${name} needs text-muted`).toContain('text-muted')
      expect(source, `${name} needs a token radius`).toMatch(/rounded-r[456]/)
      expect(source, `${name} needs token depth`).toContain('shadow-panel')
    }
  })

  it('has no legacy washes, white/black literals, arbitrary radii or uppercase eyebrows', () => {
    for (const [name, source] of Object.entries(sources)) {
      expect(source, `${name} has a legacy decoration`).not.toMatch(legacyDecor)
      // The approval status region keeps two token-backed aliases that are
      // pinned by the migration-sql regression suite; everything else is
      // expressed with semantic tone classes.
      const guarded = name.endsWith('ApprovalsScreen.tsx')
        ? source.replace(/\btext-volt\b/, '').replace(/\btext-ember\b/, '')
        : source
      expect(guarded, `${name} has a legacy colour class`).not.toMatch(legacyColor)
      expect(source, `${name} has a legacy tone`).not.toMatch(legacyTone)
    }
  })

  it('reserves accent for focus rings and keeps status tones semantic', () => {
    for (const [name, source] of Object.entries(sources)) {
      expect(source, `${name} uses accent as a colour`).not.toMatch(/\b(?:bg|text|border|divide)-accent(?:\/|\b)/)
      expect(source, `${name} uses a non-semantic badge tone`).not.toMatch(/tone=["']accent["']/)
    }
    expect(sources['src/components/admin/AdminRail.tsx']).toContain('focus-visible:ring-accent')
  })

  it('preserves the admin data hooks, permissions, mutations and controls', () => {
    const hooks: Record<string, string[]> = {
      'ApprovalsScreen': ['queryKeys.approvals()', 'repository.getApprovalRequests()', 'repository.decideApprovalRequest', 'repository.deleteTournamentAsOwner', 'Owner approvals', 'Delete tournament', 'Awaiting owner approval'],
      'AuditScreen': ['queryKeys.adminAudit', 'repository.getAuditExport', 'filterAudit', 'data-admin-audit-entry', 'Export CSV', 'Export JSON', 'Activity log', 'Audit entries cannot be edited.'],
      'ContentScreen': ['queryKeys.notifications', 'repository.getNotifications', 'Read-only in this release', 'Announcements', 'No announcements yet'],
      'DisputesScreen': ['queryKeys.disputes', 'repository.getDisputes', 'repository.updateDisputeStatus', 'data-admin-dispute-card', 'Start review', 'Resolve', 'Dismiss', 'Reopen case'],
      'FinanceScreen': ['queryKeys.tournaments', 'getAllDemoWallets', 'data-admin-table', 'data-demo-ledger', 'Demo — no money moves.', 'Read-only in this release'],
      'MatchesScreen': ['queryKeys.matches', 'repository.generateMatches', 'repository.setRoomAssignment', 'repository.bulkAssignRooms', 'repository.assignReferee', 'repository.reviewMatchResult', 'hasPermission', 'canTransition', 'data-admin-screen="matches"', 'No matches to show'],
      'OverviewScreen': ['queryKeys.adminMetrics', 'queryKeys.adminTrend', 'deriveAdminAnalytics', 'data-admin-panel="pulse"', 'data-admin-panel="activity-stream"', 'Activity pulse', 'Priority queue'],
      'PlayersScreen': ['queryKeys.players', 'queryKeys.verificationRequests', 'repository.reviewVerificationRequest', 'data-verification-request', 'Review note', 'Approve', 'Reject'],
      'RegistrationsScreen': ['queryKeys.registrations', 'repository.adminAddRegistration', 'repository.adminRemoveRegistration', 'repository.promoteRegistration', 'repository.bulkCheckIn', 'admin-event-select', 'Override capacity', 'Check in selected', 'Export CSV'],
      'ResultsScreen': ['queryKeys.submissions', 'repository.reviewResultSubmission', 'data-admin-filter', 'data-admin-result-card', 'A review note is required.', 'Review note (required) — what did you check?', 'Approve', 'Reject'],
      'SettingsScreen': ['isSupabaseMode', 'permissionsFor', 'roleMeta', 'Data source', 'Money integration', 'Role permissions', 'Open activity log'],
      'StaffScreen': ['queryKeys.staffAssignments', 'hasPermission(access, \'admin.staff.manage\')', 'repository.setStaffAssignment', 'repository.revokeExpiredStaffAssignments', 'repository.createApprovalRequest', 'repository.removeStaffAssignment', 'staff-user-id', 'staff-role', 'staff-scope', 'staff-expires-at', 'Assign role', 'Request owner approval'],
      'TournamentsScreen': ['queryKeys.tournaments', 'repository.createTournamentAsAdmin', 'repository.updateTournamentAsAdmin', 'repository.publishStandings', 'repository.createApprovalRequest', 'data-admin-table', 'Create tournament', 'Request deletion', 'Publish standings'],
    }
    for (const [screen, expected] of Object.entries(hooks)) {
      const source = sources[`src/pages/admin/${screen}.tsx`]
      for (const hook of expected) {
        expect(source, `${screen} lost ${hook}`).toContain(hook)
      }
    }
  })

  it('keeps every admin route and the rail labels available', () => {
    const rail = sources['src/components/admin/AdminRail.tsx']
    for (const route of [
      'overview', 'tournaments', 'players', 'matches', 'finance', 'content', 'staff', 'settings',
      'registrations', 'results', 'disputes', 'audit', 'approvals',
    ]) {
      expect(rail, `rail lost ${route}`).toContain(`'${route}'`)
    }
    for (const label of [
      'Overview', 'Tournaments', 'Players', 'Matches', 'Finance', 'Content', 'Staff', 'Settings',
      'Registrations', 'Result review', 'Disputes', 'Activity log', 'Owner approvals', 'Tretmax Ops',
    ]) {
      expect(rail, `rail lost ${label}`).toContain(label)
    }
  })
})

describe('admin sub-screen redesign rendering', () => {
  it('restyles rail links with token surfaces and visible keyboard focus', () => {
    render(<MemoryRouter><AdminRail visibleModules={['overview', 'matches']} /></MemoryRouter>)

    const rail = document.querySelector('[data-admin-rail]') as HTMLElement
    expect(rail).toHaveClass('border-line', 'bg-surface')
    for (const link of Array.from(rail.querySelectorAll('a'))) {
      expect(link, `${link.textContent} is missing a token surface`).toHaveClass('rounded-r4', 'border-line')
      expect(link).toHaveClass('focus-visible:ring-2', 'focus-visible:ring-accent')
      expect((link as HTMLElement).tabIndex).toBeGreaterThanOrEqual(0)
    }
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute('href', '/admin/overview')
    expect(screen.getByRole('link', { name: 'Matches' })).toHaveAttribute('href', '/admin/matches')
  })

  it('restyles shared admin chrome without losing messages, distribution or focus', () => {
    wrap(
      <>
        <AdminPanel data-testid="restyled-panel" title="Queue" subtitle="Current queue">
          <ActionMessage message="Saved" />
          <ActionMessage error="Failed" />
          <AdminDistribution data={[{ label: 'Open', value: 2 }]} tone="warning" />
        </AdminPanel>
      </>,
    )

    const panel = screen.getByTestId('restyled-panel')
    expect(panel).toHaveClass('panel', 'rounded-r5', 'border-line', 'bg-panel', 'shadow-panel')
    expect(panel.querySelector('h2')).toHaveClass('text-text')
    expect(panel.querySelector('p')).toHaveClass('text-muted')

    const error = screen.getByText('Failed')
    expect(error).toHaveClass('rounded-r4', 'border-danger', 'bg-danger/10', 'text-danger')
    const success = screen.getByText('Saved')
    expect(success.className).not.toMatch(/border-danger|text-danger/)

    const distribution = document.querySelector('[data-admin-distribution]') as HTMLElement
    expect(distribution).toHaveClass('text-muted')
    expect(distribution.querySelector('span')).toHaveClass('text-muted')
  })

  it('keeps the approval queue controls, copy and keyboard focus on token surfaces', async () => {
    useAuth.setState({ playerId: 'p_owner', role: 'owner' })
    wrap(<ApprovalsScreen />)

    expect(screen.getByText('Owner approvals')).toBeInTheDocument()
    const status = await screen.findByLabelText('Decision status')
    const note = screen.getByLabelText('Decision note')
    for (const field of [status, note]) {
      expect(field).toHaveClass('rounded-r4', 'border-line', 'bg-elevated')
      expect(field).toHaveClass('focus-visible:ring-2', 'focus-visible:ring-accent')
      expect((field as HTMLElement).tabIndex).toBeGreaterThanOrEqual(0)
    }
    const panel = status.closest('.panel') as HTMLElement
    expect(panel).toHaveClass('rounded-r5', 'border-line', 'bg-panel', 'shadow-panel')

    expect(await screen.findByText('No approval requests')).toBeInTheDocument()
    const empty = screen.getByText('No approval requests').closest('.panel') as HTMLElement
    expect(empty).toHaveClass('rounded-r6', 'border-line', 'bg-panel', 'shadow-panel')
    expect(within(panel).getByText('Pending and decided requests from operators')).toHaveClass('text-muted')
  })
})
