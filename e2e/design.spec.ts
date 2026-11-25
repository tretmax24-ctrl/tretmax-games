import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

/**
 * Lightweight hooks introduced by the redesign. Counts keep these checks
 * viewport-agnostic because the primary nav collapses on small screens.
 */
test.describe('Redesign stable hooks', () => {
  test('exposes the shell and route markers', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('[data-shell-header]')).toHaveCount(1)
    await expect(page.locator('[data-shell-nav]')).toHaveCount(1)
    await expect(page.locator('[data-landing-hero]')).toHaveCount(1)

    await page.goto('/auth')
    // AuthPage is a lazy chunk; parallel workers can exceed the 5s default.
    await expect(page.locator('[data-auth-card]')).toHaveCount(1, { timeout: 15_000 })
  })
})

/**
 * Crystal Broadcast design contract for the landing hero.
 *
 * Motion is on by default; OS prefers-reduced-motion is the only off switch.
 * These assertions pin the decorative layers, the motion-state attributes,
 * and the requirement that the hero live card is driven by real repository
 * data instead of hardcoded standings copy.
 */
test.describe('Crystal Broadcast hero', () => {
  test('omits the legacy arena orbs and scan sweep', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('h1:visible')).toHaveCount(1)

    await expect(page.locator('[data-crystal-orb]')).toHaveCount(0)
    await expect(page.locator('[data-crystal-scan]')).toHaveCount(0)
  })

  test('switches the motion state off under prefers-reduced-motion', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('[data-motion="on"]').first()).toBeVisible()

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(page.locator('[data-motion="off"]').first()).toBeVisible()
  })

  test('has no in-app motion pause control', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByRole('button', { name: /pause motion|resume motion/i })).toHaveCount(0)
    expect(await page.evaluate(() => localStorage.getItem('tretmax:motion'))).toBeNull()
  })

  test('hero live card shows the first featured fixture tournament', async ({ page }) => {
    await page.goto('/')

    const card = page.locator('[data-crystal-live-card]')
    await expect(card).toBeVisible()
    await expect(card.getByText('Volt Kraken Clash')).toBeVisible()

    // The old hero hardcoded these standings rows; the live card must be
    // driven by repository data instead.
    for (const label of ['Phantom Squad', 'Royal Renegades', 'Vortex Gaming', 'Master · 3,120 RP']) {
      await expect(card.getByText(label, { exact: true })).toHaveCount(0)
    }
  })
})

test.describe('Shell polish, accessibility and shareable filters', () => {
  test('games scope filter sets ?scope=team and stays pressed after reload', async ({ page }) => {
    await page.goto('/games')

    const teamButton = page.getByRole('button', { name: 'team play' })
    await expect(teamButton).toBeVisible()
    await expect(teamButton).toHaveAttribute('aria-pressed', 'false')

    await teamButton.click()
    await expect(page).toHaveURL(/[?&]scope=team/)
    await expect(teamButton).toHaveAttribute('aria-pressed', 'true')

    await page.reload()
    await expect(page.getByRole('button', { name: 'team play' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('tournament search and game select update the URL and the result list', async ({ page }) => {
    await page.goto('/tournaments')
    await expect(page.getByText('10 tournaments found')).toBeVisible()

    const search = page.getByLabel('Search tournaments')
    await expect(search).toBeVisible()
    await search.fill('kraken')

    await expect(page).toHaveURL(/[?&]search=kraken/)
    await expect(page.getByText('1 tournament found')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Volt Kraken Clash' })).toBeVisible()

    await page.getByLabel('Filter by game').selectOption({ label: 'Call of Duty: Mobile' })
    await expect(page).toHaveURL(/[?&]game=codm/)
    await expect(page.getByRole('link', { name: 'Volt Kraken Clash' })).toBeVisible()
    await expect(page.getByText('1 tournament found')).toBeVisible()
  })

  test('filter buttons expose aria-pressed; search input is named; detail tabs are semantic', async ({ page }) => {
    await page.goto('/games')
    await expect(page.getByRole('button', { name: 'All games' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'solo play' })).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByRole('button', { name: 'team play' })).toHaveAttribute('aria-pressed', 'false')

    await page.goto('/tournaments')
    await expect(page.getByRole('button', { name: 'All events' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Registering' })).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByLabel('Search tournaments')).toBeVisible()

    await page.goto('/tournaments/t_kraken')
    const tablist = page.getByRole('tablist')
    await expect(tablist).toBeVisible()
    const selected = tablist.getByRole('tab', { name: 'Overview' })
    await expect(selected).toHaveAttribute('aria-selected', 'true')
    const controlsId = await selected.getAttribute('aria-controls')
    expect(controlsId).toBeTruthy()
    const panel = page.locator(`[id="${controlsId}"]`)
    await expect(panel).toBeVisible()
    await expect(panel).toHaveAttribute('aria-labelledby', await selected.getAttribute('id'))
  })
})

test.describe('Demo payment surfaces', () => {
  const player = { playerId: 'p_you', email: 'you@tretmax.local', role: 'player', handle: 'KampalaKid' }

  const walletKey = (session: typeof player) => `tretmax:payments-demo:v1:${session.playerId}`

  const wallet = (balance: number, playerId: string) => ({
    playerId,
    balance,
    transactions: balance > 0
      ? [{
          id: 'demo_tx_seed',
          type: 'deposit',
          amount: balance,
          status: 'completed',
          createdAt: '2026-11-24T08:00:00.000Z',
          label: 'Demo deposit',
          settlement: 'prepaid',
          playerId,
        }]
      : [],
  })

  const seed = async (page: import('@playwright/test').Page, session: typeof player, balance: number) => {
    await page.addInitScript(
      ({ nextSession, nextWallet, nextWalletKey }) => {
        localStorage.setItem('tretmax:auth:v1', JSON.stringify(nextSession))
        localStorage.setItem(nextWalletKey, JSON.stringify(nextWallet))
      },
      { nextSession: session, nextWallet: wallet(balance, session.playerId), nextWalletKey: walletKey(session) },
    )
  }

  test('serves the wallet route from the account menu with demo provider placeholders', async ({ page }) => {
    await seed(page, player, 0)

    await page.goto('/')
    await page.getByRole('button', { name: 'Open account menu' }).click()
    await page.getByRole('menuitem', { name: 'Wallet (demo)' }).click()

    await expect(page).toHaveURL(/\/wallet$/)
    await expect(page.getByRole('heading', { name: 'Wallet (demo)' })).toBeVisible()
    await expect(page.getByText('Demo only — no money moves. No payment provider is connected.')).toBeVisible()
    await expect(page.getByText('MTN Mobile Money — coming soon')).toBeVisible()
    await expect(page.getByText('Airtel Money — coming soon')).toBeVisible()
    await expect(page.getByText('Real payments are disabled in this build.')).toBeVisible()
  })

  test('records a demo entry fee before registering an eligible paid entrant', async ({ page }) => {
    await seed(page, player, 8000)

    await page.goto('/tournaments/t_inferno')
    const pay = page.getByRole('button', { name: 'Pay entry fee (demo)' })
    await expect(pay).toBeVisible()
    await pay.click()

    await expect(page.getByText('Entry fee recorded (demo). Registration confirmed.')).toBeVisible()
    await expect(page.getByText('You are registered')).toBeVisible()
    const stored = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? '{}'),
      walletKey(player),
    )
    expect(stored.balance).toBe(0)
    expect(stored.transactions.some((entry: { type: string; amount: number }) => entry.type === 'entry_fee' && entry.amount === 8000)).toBe(true)
  })

  test('blocks registration with an inline error when the demo balance is too low', async ({ page }) => {
    await seed(page, player, 0)

    await page.goto('/tournaments/t_inferno')
    await page.getByRole('button', { name: 'Pay entry fee (demo)' }).click()

    await expect(page.getByRole('alert')).toHaveText('Insufficient demo balance.')
    await expect(page.getByText('You are registered')).toHaveCount(0)
    const stored = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? '{}'),
      walletKey(player),
    )
    expect(stored.balance).toBe(0)
    expect(stored.transactions).toHaveLength(0)
  })

  test('prompts for a demo Airtel deposit before registering a short-balance player', async ({ page }) => {
    await seed(page, player, 0)

    await page.goto('/tournaments/t_inferno')
    await expect(page.getByRole('button', { name: 'Register and pay at venue (demo)' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Deposit UGX 8,000 with MTN (demo)' })).toBeVisible()
    await page.getByRole('button', { name: 'Deposit UGX 8,000 with Airtel (demo)' }).click()

    await expect(page.getByText(/Demo deposit via Airtel Money recorded \(demo\)/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Deposit UGX 8,000 with MTN (demo)' })).toHaveCount(0)
    await expect(page.getByText('You are registered')).toHaveCount(0)

    const pay = page.getByRole('button', { name: 'Pay entry fee (demo)' })
    await expect(pay).toBeEnabled()
    await pay.click()

    await expect(page.getByText('Entry fee recorded (demo). Registration confirmed.')).toBeVisible()
    await expect(page.getByText('You are registered')).toBeVisible()
    const stored = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? '{}'),
      walletKey(player),
    )
    expect(stored.balance).toBe(0)
    expect(stored.transactions).toHaveLength(2)
    expect(stored.transactions[0]).toMatchObject({
      type: 'deposit',
      amount: 8000,
      label: 'Demo deposit via Airtel Money',
      playerId: player.playerId,
    })
    expect(stored.transactions[1]).toMatchObject({
      type: 'entry_fee',
      amount: 8000,
      playerId: player.playerId,
    })
  })

  test('shows the demo ledger in finance without implying live money', async ({ page }) => {
    await seed(page, { ...player, role: 'admin', email: 'operator@tretmax.local', handle: 'Operator' }, 1000)

    await page.goto('/admin/finance')
    await expect(page.locator('[data-admin-rail]')).toBeVisible({ timeout: 15_000 })

    await expect(page.getByRole('heading', { name: 'Demo ledger' })).toBeVisible()
    await expect(page.getByText('Demo — no money moves', { exact: false })).toBeVisible()
    await expect(page.getByText('UGX 1,000', { exact: true })).toBeVisible()
    await expect(page.getByText('Demo deposit')).toBeVisible()
  })
})

test.describe('Crystal Ops command center', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('tretmax:auth:v1', JSON.stringify({
        playerId: 'p_you', email: 'operator@tretmax.local', role: 'admin', handle: 'Operator',
      }))
    })
    await page.goto('/admin/overview')
    // AdminPage is a lazy chunk; under parallel workers the first render can
    // sit on the route-level loading state longer than the default 5s expect.
    await expect(page.locator('[data-admin-rail]')).toBeVisible({ timeout: 15_000 })
  })

  test('renders the rail and chart panels', async ({ page }) => {
    await expect(page.locator('[data-admin-rail]')).toBeVisible()
    await expect(page.locator('[data-admin-panel="pulse"]')).toBeVisible()
    await expect(page.locator('[role="img"][aria-label^="Chart:"]').first()).toBeVisible()
    await expect(page.getByRole('link', { name: 'Activity log' })).toHaveAttribute('href', '/admin/audit')
  })

  test('keeps every owner rail link visible on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.locator('[data-admin-rail] a')).toHaveCount(13)
    for (const href of [
      'overview', 'tournaments', 'players', 'matches', 'finance', 'content', 'staff', 'settings',
      'registrations', 'results', 'disputes', 'audit', 'approvals',
    ]) {
      await expect(page.locator(`[data-admin-rail] a[href="/admin/${href}"]`)).toBeVisible()
    }
    await expect(page.locator('[data-admin-legacy] a[href="/admin/audit"]')).toBeVisible()
  })

  test('runs a match from generation through referee approval into the public bracket', async ({ page }) => {
    // This workflow spans five navigations and a real staff assignment; under
    // parallel workers mobile can exceed the 30s default even when every step passes.
    test.slow()
    await page.goto('/admin/matches')
    await page.getByRole('button', { name: 'Generate bracket' }).click()

    const firstMatch = page.locator('[data-match-id]').filter({ has: page.getByRole('button', { name: /^Check in / }) }).first()
    await expect(firstMatch).toBeVisible()
    const matchId = await firstMatch.getAttribute('data-match-id')
    expect(matchId).toBeTruthy()
    const card = page.locator(`[data-match-id="${matchId}"]`)

    for (let checkedIn = 0; checkedIn < 2; checkedIn += 1) {
      await card.getByRole('button', { name: /^Check in / }).first().click()
      await expect(card.getByRole('button', { name: /^Check in / })).toHaveCount(1 - checkedIn)
    }
    await card.getByRole('button', { name: /^Start match / }).click()

    await card.getByLabel(/^Score for /).first().fill('2')
    await card.getByLabel(/^Score for /).last().fill('1')
    await card.getByLabel(/^Result evidence for /).fill('scoreboard.png')
    await card.getByRole('button', { name: 'Submit result' }).click()
    await expect(card).toContainText(/result submitted/i)

    await page.goto('/admin/staff')
    await page.locator('#staff-user-id').fill('p_you')
    await page.locator('#staff-role').selectOption('match_referee')
    await page.getByRole('button', { name: 'Assign role' }).click()
    await expect(page.getByText('Staff assignment saved.')).toBeVisible()
    await page.goto('/admin/matches')
    const reviewCard = page.locator(`[data-match-id="${matchId}"]`)
    await reviewCard.getByLabel(/^Review note for /).fill('Evidence checked')
    await reviewCard.getByRole('button', { name: /^Approve result for / }).click()
    await expect(reviewCard).toContainText(/completed/i)

    await page.goto('/tournaments/t_kraken?tab=bracket')
    await expect(page.locator(`[data-match-id="${matchId}"]`)).toContainText(/completed/i)
  })
})

test.describe('Governance', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      if (!localStorage.getItem('tretmax:auth:v1')) {
        localStorage.setItem('tretmax:auth:v1', JSON.stringify({
          playerId: 'p_you', email: 'operator@tretmax.local', role: 'admin', handle: 'Operator',
        }))
      }
      if (!localStorage.getItem('tretmax:demo-state:v1')) {
        localStorage.setItem('tretmax:demo-state:v1', JSON.stringify({
          matches: [{
            id: 'm_gov',
            tournamentId: 't_kraken',
            tournamentTitle: 'Volt Kraken Clash',
            gameId: 'codm',
            round: 1,
            position: 0,
            a: { id: 'p_you', label: 'You', seed: 1, isTeam: false },
            b: { id: 'p_opponent', label: 'Opponent', seed: 2, isTeam: false },
            matchType: 'solo',
            scheduledAt: '2026-11-24T10:00:00Z',
            status: 'scheduled',
          }],
        }))
      }
    })
  })

  test('exports audit, gates deletion behind approval, expires staff roles and blocks referee conflicts', async ({ page }) => {
    test.slow()

    await page.goto('/admin/audit')
    await expect(page.locator('[data-admin-rail]')).toBeVisible({ timeout: 15_000 })
    await page.getByRole('textbox', { name: 'From', exact: true }).fill('2026-11-19')
    await page.getByRole('textbox', { name: 'To', exact: true }).fill('2026-11-20')
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export CSV' }).click()
    expect((await downloadPromise).suggestedFilename()).toBe('audit-2026-11-19-2026-11-20.csv')
    await expect(page.getByTestId('audit-export-status')).toHaveText('Export ready')

    await page.goto('/admin/tournaments')
    await expect(page.getByLabel('Change status for Blitz Masters Cup')).toBeVisible({ timeout: 15_000 })
    page.once('dialog', (dialog) => void dialog.accept())
    await page.getByRole('button', { name: 'Request deletion for Blitz Masters Cup' }).click()
    const status = page.getByTestId('tournament-governance-status')
    await expect(status).toContainText(/apr_/)
    const requestId = (await status.textContent())?.match(/apr_[a-z0-9]+/)?.[0]
    expect(requestId).toBeTruthy()

    await page.goto('/admin/approvals')
    await expect(page.getByRole('heading', { name: 'Owner approvals' })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(requestId!)).toBeVisible()
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map((violation) => `${violation.id}: ${violation.nodes.length} node(s)`)).toEqual([])
    const requestRow = page.locator('tr').filter({ hasText: requestId! })
    await requestRow.getByRole('button', { name: 'Approve' }).click()
    await expect(requestRow.getByText('approved')).toBeVisible()
    const deleteButton = requestRow.getByRole('button', { name: 'Delete tournament' })
    await expect(deleteButton).toBeEnabled()
    await deleteButton.click()
    await expect(page.getByTestId('approval-status')).toContainText(/deleted with approval/)

    await page.goto('/admin/staff')
    await expect(page.getByLabel('Expires at')).toBeVisible({ timeout: 15_000 })
    await page.locator('#staff-user-id').fill('p_temp')
    await page.locator('#staff-role').selectOption('match_referee')
    await page.getByLabel('Expires at').fill('2020-01-01T00:00')
    await page.getByRole('button', { name: 'Assign role' }).click()
    await expect(page.getByText('Staff assignment saved.')).toBeVisible()
    await expect(page.getByText('p_temp')).toHaveCount(0)

    await page.goto('/admin/matches')
    const referee = page.getByLabel('Referee for m_gov', { exact: true })
    await expect(referee).toBeVisible({ timeout: 15_000 })
    await referee.selectOption('p_you')
    await expect(page.getByText('Referee conflict: same-participant')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Assign referee for m_gov' })).toBeDisabled()
  })
})

test.describe('Profile pictures', () => {
  const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  )

  test('can be set and restored after reload', async ({ page }) => {
    test.slow()
    await page.addInitScript(() => {
      localStorage.setItem('tretmax:auth:v1', JSON.stringify({
        playerId: 'p_you', email: 'you@tretmax.local', role: 'player', handle: 'KampalaKid',
      }))
    })
    await page.goto('/profile')
    // ProfilePage is a lazy chunk; parallel workers can exceed the 5s default.
    await expect(page.getByRole('heading', { name: '@KampalaKid' })).toBeVisible({ timeout: 15_000 })

    await page.getByRole('button', { name: /Edit profile/i }).click()
    await page.getByLabel('Profile picture').setInputFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: pixel })
    await expect(page.locator('[data-profile-picture-editor] [data-profile-picture]'))
      .toHaveAttribute('src', /^data:image\/jpeg;base64,/)

    await page.getByRole('button', { name: /Save changes/i }).click()
    await expect(page.getByRole('heading', { name: 'Edit profile' })).toHaveCount(0)
    await expect(page.locator('main [data-profile-picture]').first()).toBeVisible()
    await page.reload()
    await expect(page.locator('main [data-profile-picture]').first()).toBeVisible()
  })
})

test.describe('Event operations', () => {
  const adminSession = { playerId: 'p_you', email: 'operator@tretmax.local', role: 'admin', handle: 'Operator' }

  test('edits an event with a version guard and non-blocking conflict warning', async ({ page }) => {
    test.slow()
    await page.addInitScript((session) => {
      localStorage.setItem('tretmax:auth:v1', JSON.stringify(session))
      localStorage.setItem('tretmax:demo-state:v1', JSON.stringify({
        tournamentPatches: {
          t_kraken: { startDate: '2026-09-13T10:00:00Z', endDate: '2026-09-15T10:00:00Z' },
        },
      }))
    }, adminSession)

    await page.goto('/admin/tournaments')
    await expect(page.locator('[data-admin-rail]')).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: 'Edit Volt Kraken Clash' }).click()
    await expect(page.getByRole('heading', { name: 'Edit tournament' })).toBeVisible()

    await expect(page.getByLabel('Expected version')).toHaveValue('1')
    await expect(page.getByText('Rules (one per line)')).toBeVisible()
    await expect(page.getByText('Eligibility (one per line)')).toBeVisible()
    await expect(page.getByText('Featured')).toBeVisible()
    await expect(page.getByText('Capacity reduction reason')).toBeVisible()
    await expect(page.getByText('Scheduling conflict: overlaps Season 2 Championship. You can still save.')).toBeVisible()

    await page.getByLabel('Title').fill('Volt Kraken Finals')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByText('Volt Kraken Finals saved at version 2.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Edit Volt Kraken Finals' })).toBeVisible()
  })

  test('manages registrations, waitlist, bulk check-in and CSV export', async ({ page }) => {
    test.slow()
    await page.addInitScript((session) => {
      const at = '2026-11-20T10:00:00Z'
      localStorage.setItem('tretmax:auth:v1', JSON.stringify(session))
      localStorage.setItem('tretmax:demo-state:v1', JSON.stringify({
        tournamentPatches: { t_kraken: { maxParticipants: 2 } },
        registrationRecords: [
          { id: 'rr_1', tournamentId: 't_kraken', playerId: 'p_you', status: 'registered', createdAt: at, updatedAt: at },
          { id: 'rr_2', tournamentId: 't_kraken', playerId: 'p_6', status: 'registered', createdAt: at, updatedAt: at },
          { id: 'rr_3', tournamentId: 't_kraken', playerId: 'p_8', status: 'waitlisted', createdAt: at, updatedAt: at },
        ],
      }))
    }, adminSession)

    await page.goto('/admin/registrations')
    await expect(page.locator('[data-admin-rail]')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByLabel('Add player')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add registration' })).toBeVisible()
    await expect(page.getByLabel('Override capacity')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Waitlist' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Promote p_8' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Check in selected' })).toBeVisible()

    await page.getByLabel('Add player').selectOption('p_9')
    await page.getByRole('button', { name: 'Add registration' }).click()
    await expect(page.getByRole('button', { name: 'Promote p_9' })).toBeVisible()

    await page.locator('#removal-p_6').fill('No show')
    await page.getByRole('button', { name: 'Remove p_6' }).click()
    await expect(page.getByText('Registration removed and waitlist updated.', { exact: true }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Promote p_8' })).toHaveCount(0)
    await expect(page.getByLabel('Select p_8 for check-in')).toBeVisible()

    await page.getByLabel('Select p_you for check-in').check()
    await page.getByRole('button', { name: 'Check in selected' }).click()
    await page.getByRole('button', { name: 'Confirm check-in for selected players' }).click()
    await expect(page.getByText('Selected players checked in.', { exact: true }).first()).toBeVisible()

    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export CSV' }).click()
    expect((await downloadPromise).suggestedFilename()).toBe('registrations-t_kraken.csv')
  })

  test('warns about schedule overlaps without blocking the save', async ({ page }) => {
    test.slow()
    await page.addInitScript((session) => {
      const match = {
        tournamentId: 't_kraken', tournamentTitle: 'Volt Kraken Clash', gameId: 'codm',
        round: 1, position: 0, matchType: 'solo', status: 'scheduled',
        a: { id: 'p_you', label: 'KampalaKid', seed: 1, isTeam: false },
        b: { id: 'p_6', label: 'Nova', seed: 2, isTeam: false },
      }
      localStorage.setItem('tretmax:auth:v1', JSON.stringify(session))
      localStorage.setItem('tretmax:demo-state:v1', JSON.stringify({
        matches: [
          { ...match, id: 'm_e2e_1', scheduledAt: '2026-11-23T10:00:00Z' },
          { ...match, id: 'm_e2e_2', scheduledAt: '2026-11-23T10:30:00Z' },
        ],
      }))
    }, adminSession)

    await page.goto('/admin/matches')
    await expect(page.locator('[data-admin-rail]')).toBeVisible({ timeout: 15_000 })
    const schedule = page.getByLabel('Scheduled at for m_e2e_1')
    await expect(schedule).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save schedule for m_e2e_1' })).toBeVisible()

    await schedule.fill('2026-11-23T10:15')
    await expect(page.getByText('Scheduling conflict: KampalaKid vs Nova overlaps this time.')).toBeVisible()
    await page.getByRole('button', { name: 'Save schedule for m_e2e_1' }).click()
    await expect(page.getByText('Schedule saved. Conflicts remain advisory.')).toBeVisible()
  })

  test('publishes standings, then opens the immutable snapshot as a visitor', async ({ page }) => {
    test.slow()
    await page.addInitScript((session) => {
      if (localStorage.getItem('tretmax:e2e:seeded')) return
      localStorage.setItem('tretmax:auth:v1', JSON.stringify(session))
      localStorage.setItem('tretmax:demo-state:v1', JSON.stringify({
        tournamentPatches: {
          t_kraken: {
            standings: [{
              rank: 1, participantId: 'p_you', label: 'KampalaKid',
              points: 12, wins: 4, losses: 0, prize: 'UGX 500,000',
            }],
          },
        },
      }))
      localStorage.setItem('tretmax:e2e:seeded', '1')
    }, adminSession)

    await page.goto('/admin/tournaments')
    await expect(page.locator('[data-admin-rail]')).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: 'Publish standings for Volt Kraken Clash' }).click()
    const publishedLink = page.getByRole('link', { name: 'View standings' })
    await expect(publishedLink).toBeVisible()
    const snapshotHref = await publishedLink.getAttribute('href')
    expect(snapshotHref).toMatch(/^\/standings\/snap_/)

    await page.evaluate(() => localStorage.removeItem('tretmax:auth:v1'))
    await page.goto(snapshotHref!)
    await expect(page.getByRole('heading', { name: 'Published standings' })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText('Volt Kraken Clash · Published', { exact: false })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Prize' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Export standings CSV' })).toBeVisible()
    await expect(page.getByRole('button', { name: /edit/i })).toHaveCount(0)
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map((violation) => `${violation.id}: ${violation.nodes.length} node(s)`)).toEqual([])

    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export standings CSV' }).click()
    expect((await downloadPromise).suggestedFilename()).toBe(`standings-${snapshotHref!.split('/').pop()}.csv`)

    await page.goto('/tournaments/t_kraken')
    await expect(page.getByRole('heading', { name: 'Published standings' }).first()).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('link', { name: 'View published table' })).toHaveAttribute('href', snapshotHref!)

    await page.goto('/standings/snap_missing')
    await expect(page.getByText('Standings not found')).toBeVisible({ timeout: 15_000 })
  })
})

test.describe('Help centre', () => {
  test('loads publicly, filters answers, accepts keyboard focus and passes axe', async ({ page }) => {
    test.setTimeout(60_000)
    await page.goto('/help')
    await expect(page.getByRole('heading', { level: 1, name: 'Help centre' })).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('[data-help-topic]')).toHaveCount(6)

    const search = page.getByRole('searchbox', { name: 'Search help answers' })
    for (let tab = 0; tab < 20; tab += 1) {
      await page.keyboard.press('Tab')
      if (await search.evaluate((element) => element === document.activeElement)) break
    }
    await expect(search).toBeFocused()

    await search.fill('captaincy')
    await expect(page.locator('[data-faq-entry]')).toHaveCount(1)
    await expect(page.locator('[data-faq-entry]')).toContainText('What can a captain manage?')

    await search.fill('zzz-no-such-answer')
    await expect(page.getByText('No matching answers')).toBeVisible()
    await expect(page.locator('[data-faq-entry]')).toHaveCount(0)

    await search.fill('')
    const { violations } = await new AxeBuilder({ page }).analyze()
    const summary = violations.map(
      (violation) =>
        `${violation.id} (${violation.impact}): ${violation.nodes.length} node(s) — ${violation.nodes
          .map((node) => node.target.join(' '))
          .slice(0, 6)
          .join(', ')}`,
    )
    expect(summary).toEqual([])
  })
})

test.describe('Team invitations', () => {
  test('captain invites a player who accepts in a later session', async ({ page }) => {
    // This flow spans two sessions and several lazy routes; the default 30s
    // timeout is too tight under parallel workers.
    test.slow()

    const setSession = (playerId: string, handle: string, email: string) =>
      page.evaluate(({ playerId, handle, email }) => {
        localStorage.setItem('tretmax:auth:v1', JSON.stringify({ playerId, handle, email, role: 'player' }))
      }, { playerId, handle, email })

    await page.goto('/')
    await setSession('p_you', 'KampalaKid', 'captain@tretmax.local')
    await page.goto('/teams')
    await expect(page.getByRole('heading', { name: 'Team roster' })).toBeVisible({ timeout: 15_000 })

    const yourTeams = page.getByRole('region', { name: 'Your teams' })
    const phantom = yourTeams.locator('[data-team-id="t_phantom"]')
    await expect(phantom).toBeVisible({ timeout: 15_000 })
    await phantom.getByRole('button', { name: 'Manage roster' }).click()
    await phantom.getByLabel('Invite player').selectOption('p_8')
    await phantom.getByRole('button', { name: 'Invite', exact: true }).click()

    await expect(page.getByText('GoalMachine invited to Phantom Squad.')).toBeVisible()
    const invitations = page.getByRole('region', { name: 'Invitations' })
    await expect(invitations.getByText('GoalMachine')).toBeVisible({ timeout: 15_000 })
    await expect(invitations.getByRole('button', { name: 'Revoke' })).toBeVisible()

    // Switching the persisted workspace session proves the invitee, not the
    // captain, is the actor allowed to answer the pending invitation.
    await setSession('p_8', 'GoalMachine', 'goalmachine@tretmax.local')
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Team roster' })).toBeVisible({ timeout: 15_000 })

    const incoming = page.getByRole('region', { name: 'Invitations' })
    await expect(incoming.getByRole('button', { name: 'Accept' })).toBeVisible({ timeout: 15_000 })
    await incoming.getByRole('button', { name: 'Accept' }).click()
    await expect(page.getByText('Invitation accepted.')).toBeVisible()

    await page.reload()
    await expect(page.getByRole('heading', { name: 'Team roster' })).toBeVisible({ timeout: 15_000 })
    await expect(yourTeams.locator('[data-team-id="t_phantom"]')).toBeVisible({ timeout: 15_000 })
  })
})

test.describe('Room details and receipts', () => {
  test('publishes rooms, gates join details and completes a receipt flow', async ({ page, context }) => {
    // This flow spans three sessions and six lazy routes under parallel
    // workers; the default 30s timeout is too tight.
    test.slow()
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])

    const roomWindow = await page.evaluate(() => {
      const at = (offsetMinutes: number) => {
        const date = new Date(Date.now() + offsetMinutes * 60_000)
        const pad = (value: number) => String(value).padStart(2, '0')
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
      }
      return { opensAt: at(-30), closesAt: at(240) }
    })
    const setSession = (playerId: string, role: 'admin' | 'player', handle: string) =>
      page.evaluate((session) => {
        localStorage.setItem('tretmax:auth:v1', JSON.stringify(session))
      }, { playerId, role, handle, email: `${playerId}@tretmax.local` })

    await page.goto('/')
    await setSession('p_you', 'admin', 'Operator')
    await page.evaluate(() => {
      localStorage.setItem('tretmax:demo-state:v1', JSON.stringify({
        registrations: { t_kraken: ['p_you', 'p_6', 'p_10'] },
        checkIns: { t_kraken: [] },
        tournamentStatusPatches: { t_kraken: 'check-in' },
      }))
    })

    await page.goto('/admin/matches')
    await expect(page.locator('[data-admin-screen="matches"]')).toBeVisible({ timeout: 15_000 })
    await page.locator('#matches-tournament').selectOption('t_kraken')
    await page.getByRole('button', { name: 'Generate bracket' }).click()
    await expect(page.locator('#room-matches option')).not.toHaveCount(0, { timeout: 15_000 })

    await page.locator('#room-id').fill('ARENA-1')
    await page.locator('#room-link').fill('https://rooms.tretmax.local/ARENA-1')
    await page.locator('#room-opens').fill(roomWindow.opensAt)
    await page.locator('#room-closes').fill(roomWindow.closesAt)
    await page.getByRole('button', { name: 'Assign room', exact: true }).click()
    await expect(page.locator('[data-admin-screen="matches"]')).toContainText('Room assigned')

    await page.locator('#room-matches').selectOption({ index: 0 })
    await page.getByRole('button', { name: 'Assign rooms to selected matches' }).click()
    await expect(page.locator('[data-admin-screen="matches"]')).toContainText(/1 rooms assigned/)

    await setSession('p_you', 'player', 'KampalaKid')
    await page.goto('/tournaments/t_kraken')
    await expect(page.locator('[data-room-details]')).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('[data-room-details]')).toContainText('ARENA-1')
    await expect(page.locator('[data-checkin-receipt]')).toContainText('Your receipt will appear after check-in.')
    const copyJoinLink = page.locator('[data-room-details]').getByRole('button', { name: 'Copy join link' })
    await expect(copyJoinLink).toBeEnabled()
    await copyJoinLink.click()
    await expect(page.locator('[data-room-details] [role="status"]')).toHaveText('Link copied')

    await page.getByRole('button', { name: 'Check in now' }).click()
    await expect(page.getByText('Checked in. Room: ARENA-1. Your receipt is ready.')).toBeVisible()
    await expect(page.locator('[data-checkin-summary]')).toContainText('ARENA-1')
    await expect(page.locator('[data-checkin-summary]')).toContainText('TMX-')
    await expect(page.locator('[data-checkin-receipt]')).toContainText('TMX-')
    await page.locator('[data-checkin-receipt]').getByRole('button', { name: 'Copy receipt code' }).click()
    await expect(page.locator('[data-checkin-receipt] [role="status"]')).toHaveText('Link copied')

    await page.goto('/notifications')
    await expect(page.locator('[data-reminder-preferences]')).toBeVisible({ timeout: 15_000 })
    await page.getByLabel('Match start').uncheck()
    await page.getByRole('button', { name: 'Save preferences' }).click()
    await expect(page.locator('[data-reminder-status]')).toHaveText('Preferences saved')

    await setSession('p_9', 'player', 'RaptorUG')
    await page.goto('/tournaments/t_kraken')
    await expect(page.locator('[data-room-details]')).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('[data-room-details]')).not.toContainText('ARENA-1')
    await expect(page.getByRole('button', { name: 'Copy join link' })).toBeDisabled()
  })
})

test.describe('Account settings', () => {
  const playerSession = { playerId: 'p_you', email: 'you@tretmax.local', role: 'player', handle: 'KampalaKid' }

  test('player can save privacy, request verification and export data', async ({ page }) => {
    test.slow()
    await page.addInitScript((session) => {
      localStorage.setItem('tretmax:auth:v1', JSON.stringify(session))
    }, playerSession)
    await page.goto('/')

    await page.getByRole('button', { name: 'Open account menu' }).click()
    await page.getByRole('menuitem', { name: 'Account settings' }).click()
    // SettingsPage is a lazy chunk; parallel workers can exceed the 5s default.
    await expect(page.getByRole('heading', { name: 'Account settings' })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(
      'No password is stored in the local workspace. Use Supabase mode to change credentials.',
    )).toBeVisible()

    await page.getByLabel('Who can see my profile').selectOption('private')
    await page.getByLabel('Hide my stats').check()
    await page.getByRole('button', { name: 'Save privacy settings' }).click()
    await expect(page.getByRole('status')).toHaveText('Privacy settings saved')

    await page.getByLabel('Proof reference').fill('Student ID ref STD-42')
    await page.getByRole('button', { name: 'Submit verification request' }).click()
    await expect(page.getByRole('status')).toHaveText('Verification request submitted')
    await expect(page.getByRole('button', { name: 'Submit verification request' })).toBeDisabled()

    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export my data (JSON)' }).click()
    expect((await downloadPromise).suggestedFilename()).toBe('tretmax-my-data.json')

    await page.getByRole('button', { name: 'Open account menu' }).click()
    await page.getByRole('menuitem', { name: 'Dashboard' }).click()
    await expect(page.getByRole('heading', { name: 'Get started' })).toBeVisible({ timeout: 15_000 })
    for (const label of [
      'Complete your profile', 'Join or create a team', 'Register for a tournament', 'Check in',
    ]) {
      await expect(page.getByRole('link', { name: label })).toBeVisible()
    }
    await expect(page.getByRole('button', { name: 'Hide checklist' })).toBeVisible()
  })

  test('operator reviews a pending verification request from the players screen', async ({ page }) => {
    test.slow()
    await page.addInitScript(() => {
      localStorage.setItem('tretmax:auth:v1', JSON.stringify({
        playerId: 'p_you', email: 'operator@tretmax.local', role: 'admin', handle: 'Operator',
      }))
      localStorage.setItem('tretmax:demo-state:v1', JSON.stringify({
        verificationRequests: [{
          id: 'vr_e2e', playerId: 'p_2', proofNote: 'Student ref E2E-42',
          status: 'pending', submittedAt: '2026-11-24T00:00:00.000Z',
        }],
      }))
    })
    await page.goto('/admin/players')

    await expect(page.getByRole('heading', { name: 'Verification requests' })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText('Student ref E2E-42')).toBeVisible()
    await page.getByLabel('Review note').fill('Registry checked')
    await page.getByRole('button', { name: 'Approve' }).click()
    await expect(page.getByText('Student ref E2E-42')).toHaveCount(0)
    await expect(page.locator('[data-admin-screen="players"]')).toContainText('Verification request reviewed.')
  })
})
