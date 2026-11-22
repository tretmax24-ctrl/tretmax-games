import { expect, test } from '@playwright/test'

/**
 * Crystal Broadcast design contract for the landing hero.
 *
 * Motion is always on by default; OS prefers-reduced-motion is the only
 * fallback. These assertions pin the decorative layers, the motion-state
 * attributes, and the requirement that the hero live card is driven by real
 * repository data instead of hardcoded standings copy.
 */
test.describe('Crystal Broadcast hero', () => {
  test('renders three animated arena orbs and a scan sweep', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('h1:visible')).toHaveCount(1)

    const orbs = page.locator('[data-crystal-orb]')
    await expect(orbs).toHaveCount(3)

    const values = await orbs.evaluateAll((elements) =>
      elements.map((element) => element.getAttribute('data-crystal-orb')),
    )
    expect(new Set(values)).toEqual(new Set(['ice', 'violet', 'champagne']))

    for (const orb of await orbs.all()) {
      await expect(orb).toHaveAttribute('aria-hidden', 'true')
      const animationName = await orb.evaluate((element) => getComputedStyle(element).animationName)
      expect(animationName, `orb should animate by default, got ${animationName}`).not.toBe('none')
    }

    const scan = page.locator('[data-crystal-scan]')
    await expect(scan).toHaveCount(1)
    await expect(scan).toHaveAttribute('aria-hidden', 'true')
    const scanAnimation = await scan.evaluate((element) => getComputedStyle(element).animationName)
    expect(scanAnimation, `scan should animate by default, got ${scanAnimation}`).not.toBe('none')
  })

  test('ticker and orbs stop under prefers-reduced-motion', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('[data-motion="on"]').first()).toBeVisible()

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(page.locator('[data-motion="off"]').first()).toBeVisible()

    const animationName = await page
      .locator('[data-crystal-orb]')
      .first()
      .evaluate((element) => getComputedStyle(element).animationName)
    expect(animationName, `orb should be static under reduced motion, got ${animationName}`).toBe('none')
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
