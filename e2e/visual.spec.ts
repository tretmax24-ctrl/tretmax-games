import { expect, test } from '@playwright/test'

type VisualRoute = { path: string; name: string; auth?: 'demo-admin' }

const routes: VisualRoute[] = [
  { path: '/', name: 'home' },
  { path: '/games', name: 'games' },
  { path: '/tournaments', name: 'tournaments' },
  { path: '/leaderboards', name: 'leaderboards' },
  { path: '/auth', name: 'auth' },
  { path: '/admin/overview', name: 'admin-overview', auth: 'demo-admin' },
]

/**
 * Pixel baselines catch visual regressions that DOM assertions cannot see —
 * a broken gradient, clipped card, or shifted layout still passes axe and the
 * overflow test. Reduced motion is forced so Lottie, CountUp, the ticker and
 * entrance transitions all settle at a deterministic frame before capture.
 */
for (const route of routes) {
  test(`${route.name} matches its visual baseline`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    if (route.auth === 'demo-admin') {
      await page.addInitScript(() => {
        localStorage.setItem('tretmax:auth:v1', JSON.stringify({
          playerId: 'p_demo', email: 'admin@tretmax.local', role: 'admin', handle: 'DemoAdmin',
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
      // Blurred aurora gradients and SVG filters antialias a few pixels
      // differently between captures; ignore sub-visual noise, not layout shifts.
      threshold: 0.2,
      maxDiffPixelRatio: 0.005,
      // Full-page captures on the tall marketing/dashboard pages (up to ~4600px)
      // need two stability passes and exceed Playwright's 5s default.
      timeout: 60_000,
    })
  })
}
