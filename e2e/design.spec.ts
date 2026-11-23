import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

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
    await expect(page.locator('[data-admin-rail] a')).toHaveCount(12)
    for (const href of [
      'overview', 'tournaments', 'players', 'matches', 'finance', 'content', 'staff', 'settings',
      'registrations', 'results', 'disputes', 'audit',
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
