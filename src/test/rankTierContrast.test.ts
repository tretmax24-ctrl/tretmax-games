import { expect, test } from 'vitest'
import { rankTier } from '@/lib/ranking'

const SURFACE = '#0d131c'

function channel(value: number): number {
  const normalized = value / 255
  return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const value = hex.replace('#', '')
  return (
    0.2126 * channel(parseInt(value.slice(0, 2), 16)) +
    0.7152 * channel(parseInt(value.slice(2, 4), 16)) +
    0.0722 * channel(parseInt(value.slice(4, 6), 16))
  )
}

function contrastRatio(foreground: string, background: string): number {
  const lighter = Math.max(luminance(foreground), luminance(background))
  const darker = Math.min(luminance(foreground), luminance(background))
  return (lighter + 0.05) / (darker + 0.05)
}

test('rank tier colors meet AA contrast on the surface palette', () => {
  const samples = [
    [9000, 'Legend'],
    [6000, 'Grandmaster'],
    [4000, 'Master'],
    [2000, 'Diamond'],
    [1000, 'Gold'],
    [100, 'Rising'],
  ] as const

  for (const [points, label] of samples) {
    const tier = rankTier(points)
    expect(tier.label).toBe(label)
    expect(contrastRatio(tier.color, SURFACE), `${label} on ${SURFACE}`).toBeGreaterThanOrEqual(4.5)
  }
})
