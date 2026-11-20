import { describe, expect, it } from 'vitest'
import { cn, formatCurrency, formatNumber, initials, winRate } from './utils'

describe('formatCurrency', () => {
  it('labels zero as Free', () => {
    expect(formatCurrency(0)).toBe('Free')
  })

  it('formats UGX amounts with grouping', () => {
    expect(formatCurrency(1_850_000)).toBe('UGX 1,850,000')
    expect(formatCurrency(500, 'USD')).toBe('USD 500')
  })
})

describe('formatNumber', () => {
  it('uses Ugandan grouping', () => {
    expect(formatNumber(52410)).toBe('52,410')
  })
})

describe('initials', () => {
  it('handles handles with separators and empty values', () => {
    expect(initials('Kampala Kid')).toBe('KK')
    expect(initials('sniper_girl-ug')).toBe('SG')
    expect(initials('')).toBe('')
  })
})

describe('winRate', () => {
  it('returns zero for no matches and rounds otherwise', () => {
    expect(winRate(0, 0)).toBe(0)
    expect(winRate(2, 1)).toBe(67)
    expect(winRate(1, 1)).toBe(50)
  })
})

describe('cn', () => {
  it('merges conflicting Tailwind classes', () => {
    expect(cn('px-2', 'px-4', 'text-white')).toBe('px-4 text-white')
  })
})
