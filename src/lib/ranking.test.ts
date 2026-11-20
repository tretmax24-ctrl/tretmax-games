import { describe, expect, it } from 'vitest'
import { buildPlayerLeaderboard, computeRankPoints, rankTier } from './ranking'
import type { Player } from '@/types'

function player(id: string, rankPoints: number, mainGame = 'codm'): Player {
  return {
    id,
    handle: id,
    displayName: id,
    avatarGradient: 'linear-gradient(#000,#fff)',
    country: 'UG',
    city: 'Kampala',
    joinedAt: '2026-01-01T00:00:00Z',
    bio: '',
    verified: false,
    gameIds: [],
    stats: { wins: 0, losses: 0, tournaments: 0, earnings: 0, rankPoints, winRate: 0 },
    achievements: [],
    teamIds: [],
    mainGame: mainGame as Player['mainGame'],
  }
}

describe('computeRankPoints', () => {
  it('adds participation, win and consistency bonuses', () => {
    expect(computeRankPoints(10, 20, 50)).toBe(240 + 1400 + 200)
  })

  it('caps participation credit at 50 tournaments', () => {
    expect(computeRankPoints(0, 100, 0)).toBe(600)
    expect(computeRankPoints(0, 50, 0)).toBe(600)
  })
})

describe('rankTier', () => {
  it('resolves each boundary to the correct tier', () => {
    expect(rankTier(0).label).toBe('Rising')
    expect(rankTier(599).label).toBe('Rising')
    expect(rankTier(600).label).toBe('Gold')
    expect(rankTier(3000).label).toBe('Master')
    expect(rankTier(5876).label).toBe('Grandmaster')
    expect(rankTier(8000).label).toBe('Legend')
    expect(rankTier(99999).label).toBe('Legend')
  })
})

describe('buildPlayerLeaderboard', () => {
  it('sorts by rank points and assigns sequential ranks', () => {
    const board = buildPlayerLeaderboard([player('low', 100), player('high', 900), player('mid', 500)])
    expect(board.map((entry) => entry.playerId)).toEqual(['high', 'mid', 'low'])
    expect(board.map((entry) => entry.rank)).toEqual([1, 2, 3])
  })

  it('filters by game when provided', () => {
    const board = buildPlayerLeaderboard([player('a', 100, 'codm'), player('b', 900, 'chess')], 'chess')
    expect(board).toHaveLength(1)
    expect(board[0].playerId).toBe('b')
    expect(board[0].rank).toBe(1)
  })
})
