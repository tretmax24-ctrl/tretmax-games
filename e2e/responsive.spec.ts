import { expect, test } from '@playwright/test'

const publicRoutes = ['/', '/games', '/tournaments', '/leaderboards', '/auth']

/**
 * A horizontal scrollbar on a phone is the break this catches: one fixed-width
 * child escapes the viewport and forces the whole page to scroll sideways.
 */
for (const route of publicRoutes) {
  test(`${route} has no horizontal overflow`, async ({ page }) => {
    await page.goto(route)
    await expect(page.locator('h1:visible')).toHaveCount(1)

    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }))

    expect(scrollWidth, `document scrolls sideways on ${route}`).toBeLessThanOrEqual(innerWidth + 1)
  })

  test(`${route} does not scroll past the footer`, async ({ page }) => {
    await page.goto(route)
    await expect(page.locator('h1:visible')).toHaveCount(1)
    await expect(page.locator('footer')).toBeVisible()

    const { scrollHeight, footerBottom } = await page.evaluate(() => ({
      scrollHeight: document.documentElement.scrollHeight,
      footerBottom: Math.round(document.querySelector('footer')!.getBoundingClientRect().bottom + window.scrollY),
    }))

    expect(scrollHeight - footerBottom, `empty space below the footer on ${route}`).toBeLessThanOrEqual(1)
  })
}

/**
 * The nav switches at Tailwind's md breakpoint (768px). This catches a broken
 * breakpoint: desktop nav hidden on tablet, or the mobile toggle leaking onto
 * large screens.
 */
test('navigation mode matches the viewport width', async ({ page }) => {
  await page.goto('/')
  const width = page.viewportSize()!.width
  const primaryNav = page.getByRole('navigation', { name: 'Primary navigation' })
  const toggle = page.getByRole('button', { name: 'Toggle navigation' })

  if (width >= 768) {
    await expect(primaryNav).toBeVisible()
    await expect(toggle).toBeHidden()
  } else {
    await expect(primaryNav).toBeHidden()
    await expect(toggle).toBeVisible()
  }
})

/** Catches a mobile menu that renders but cannot be opened or dismissed. */
test('mobile menu opens and closes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')

  const toggle = page.getByRole('button', { name: 'Toggle navigation' })
  const mobileNav = page.getByRole('navigation', { name: 'Mobile navigation' })

  await expect(mobileNav).toBeHidden()
  await toggle.click()
  await expect(mobileNav).toBeVisible()
  await expect(mobileNav.getByRole('link', { name: 'Tournaments' })).toBeVisible()

  await toggle.click()
  await expect(mobileNav).toBeHidden()
})

/** Catches a mobile menu that stays open after navigating, covering the content. */
test('mobile menu closes after following a link', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')

  await page.getByRole('button', { name: 'Toggle navigation' }).click()
  await page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('link', { name: 'Games' }).click()

  await expect(page).toHaveURL(/\/games$/)
  await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeHidden()
})
