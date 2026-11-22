import { expect, test } from '@playwright/test'

type VisualRoute = { path: string; name: string; auth?: 'operator' }

const routes: VisualRoute[] = [
  { path: '/', name: 'home' },
  { path: '/games', name: 'games' },
  { path: '/tournaments', name: 'tournaments' },
  { path: '/leaderboards', name: 'leaderboards' },
  { path: '/auth', name: 'auth' },
  { path: '/admin/overview', name: 'admin-overview', auth: 'operator' },
]

/**
 * Pixel baselines catch visual regressions that DOM assertions cannot see —
 * a clipped card or shifted layout still passes axe and the overflow test.
 * Reduced motion and the persisted pause flag settle every entrance, number
 * and connector at a deterministic final frame before capture.
 */
for (const route of routes) {
  test(`${route.name} matches its visual baseline`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript(() => localStorage.setItem('tretmax:motion', 'paused'))
    if (route.auth === 'operator') {
      await page.addInitScript(() => {
        localStorage.setItem('tretmax:auth:v1', JSON.stringify({
          playerId: 'p_you', email: 'operator@tretmax.local', role: 'admin', handle: 'Operator',
        }))
      })
    }
    await page.goto(route.path)
    await expect(page.locator('h1:visible')).toHaveCount(1)
    await page.evaluate(() => document.fonts.ready)
    // Recharts animates its series in after load; let lazy content settle.
    await page.waitForTimeout(1_500)

    await expect(page).toHaveScreenshot(`${route.name}.png`, {
      fullPage: true,
      animations: 'disabled',
      caret: 'hide',
      // Antialiasing varies a few pixels between captures; ignore sub-visual
      // noise, not layout shifts.
      threshold: 0.2,
      maxDiffPixelRatio: 0.005,
      // Full-page captures on the tall marketing/dashboard pages (up to ~4600px)
      // need two stability passes and exceed Playwright's 5s default.
      timeout: 60_000,
    })
  })
}
