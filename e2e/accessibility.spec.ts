import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const routes = ['/', '/games', '/tournaments', '/leaderboards', '/auth', '/help']

/**
 * jsdom has no layout engine, so the Vitest axe pass disables colour-contrast.
 * A real browser can compute it — this is the check that gap was leaving open.
 */
for (const route of routes) {
  test(`${route} has no WCAG A/AA violations`, async ({ page }) => {
    // axe's real-browser colour-contrast pass is CPU-bound and can take several
    // times longer while the other viewport suites run in parallel on 2 workers.
    test.setTimeout(60_000)
    await page.goto(route)
    await expect(page.locator('h1:visible')).toHaveCount(1)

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
}

test('/settings has no WCAG A/AA violations for a player session', async ({ page }) => {
  test.setTimeout(60_000)
  await page.addInitScript(() => {
    localStorage.setItem('tretmax:auth:v1', JSON.stringify({
      playerId: 'p_you', email: 'you@tretmax.local', role: 'player', handle: 'KampalaKid',
    }))
  })
  await page.goto('/settings')
  await expect(page.locator('h1:visible')).toHaveCount(1, { timeout: 15_000 })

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
