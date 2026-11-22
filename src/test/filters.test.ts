import { describe, expect, it } from 'vitest'
import {
  gamesScopeToParam,
  parseGamesScope,
  parseTournamentFilters,
  tournamentFiltersToParams,
} from '@/lib/filters'

describe('parseGamesScope', () => {
  it('returns all for null and unknown values', () => {
    expect(parseGamesScope(null)).toBe('all')
    expect(parseGamesScope('')).toBe('all')
    expect(parseGamesScope('team-2')).toBe('all')
  })

  it('parses solo, team and both', () => {
    expect(parseGamesScope('solo')).toBe('solo')
    expect(parseGamesScope('team')).toBe('team')
    expect(parseGamesScope('both')).toBe('both')
  })
})

describe('gamesScopeToParam', () => {
  it('maps all to null and keeps explicit scopes', () => {
    expect(gamesScopeToParam('all')).toBeNull()
    expect(gamesScopeToParam('solo')).toBe('solo')
    expect(gamesScopeToParam('team')).toBe('team')
  })
})

describe('parseTournamentFilters', () => {
  it('reads search, game, format, status, entry and tab', () => {
    const filters = parseTournamentFilters(
      new URLSearchParams('search=kraken&game=codm&format=squad&status=live&entry=paid&tab=rules'),
    )
    expect(filters.search).toBe('kraken')
    expect(filters.gameId).toBe('codm')
    expect(filters.format).toBe('squad')
    expect(filters.status).toBe('live')
    expect(filters.entryType).toBe('paid')
    expect(filters.tab).toBe('rules')
  })

  it('ignores invalid status, entry and format values', () => {
    const filters = parseTournamentFilters(new URLSearchParams('status=banana&entry=pay&format=whatever&search=ok'))
    expect(filters.status).toBeUndefined()
    expect(filters.entryType).toBeUndefined()
    expect(filters.format).toBeUndefined()
    expect(filters.search).toBe('ok')
  })

  it('accepts every valid status value', () => {
    for (const status of ['registering', 'check-in', 'upcoming', 'live', 'completed'] as const) {
      expect(parseTournamentFilters(new URLSearchParams(`status=${status}`)).status).toBe(status)
    }
  })

  it('ignores the default status "all" and preserves tab when other values are invalid', () => {
    const filters = parseTournamentFilters(new URLSearchParams('status=all&tab=standings'))
    expect(filters.status).toBeUndefined()
    expect(filters.tab).toBe('standings')
  })

  it('reads empty and missing params as unset', () => {
    const filters = parseTournamentFilters(new URLSearchParams())
    expect(filters.search).toBeUndefined()
    expect(filters.gameId).toBeUndefined()
    expect(filters.format).toBeUndefined()
    expect(filters.status).toBeUndefined()
    expect(filters.entryType).toBeUndefined()
    expect(filters.tab).toBeNull()
  })
})

describe('tournamentFiltersToParams', () => {
  it('omits empty and default values', () => {
    const params = tournamentFiltersToParams({
      search: '',
      gameId: undefined,
      format: undefined,
      status: undefined,
      entryType: undefined,
      tab: null,
    })
    expect(params.toString()).toBe('')
  })

  it('preserves game and tab while writing the filter keys', () => {
    const params = tournamentFiltersToParams({
      search: 'kraken',
      gameId: 'codm',
      format: 'squad',
      status: 'live',
      entryType: 'paid',
      tab: 'rules',
    })
    expect(Object.fromEntries(params)).toEqual({
      search: 'kraken',
      game: 'codm',
      format: 'squad',
      status: 'live',
      entry: 'paid',
      tab: 'rules',
    })
  })
})

describe('round trip', () => {
  it('parse then serialize returns equivalent params', () => {
    const original = new URLSearchParams('search=kraken&game=codm&format=squad&status=live&entry=paid&tab=rules')
    const parsed = parseTournamentFilters(original)
    const serialized = tournamentFiltersToParams(parsed)
    expect(Object.fromEntries(serialized)).toEqual(Object.fromEntries(original))
  })

  it('drops unparseable values so parse(serialize(x)) stays equivalent', () => {
    const original = new URLSearchParams('search=kraken&game=codm&status=banana&entry=pay&tab=rules')
    const serialized = tournamentFiltersToParams(parseTournamentFilters(original))
    expect(Object.fromEntries(serialized)).toEqual({ search: 'kraken', game: 'codm', tab: 'rules' })
  })
})
