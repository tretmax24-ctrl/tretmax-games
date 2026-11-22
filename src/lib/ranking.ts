import type { LeaderboardEntry, Player, Team } from '@/types'

/**
 * Transparent ranking model (demo implementation).
 * Rank points = tournament wins weighted by prize-pool tier + win-rate bonus.
 * A real deployment moves this into a server-side scheduled job.
 */
export function computeRankPoints(wins: number, tournaments: number, winRatePct: number): number {
  const participationBonus = Math.min(tournaments, 50) * 12
  const winBonus = wins * 140
  const consistencyBonus = Math.round(winRatePct * 4)
  return participationBonus + winBonus + consistencyBonus
}

const tierThresholds = [
  { label: 'Legend', floor: 8000, next: 12000, color: '#FF2E7E' },
  { label: 'Grandmaster', floor: 5000, next: 8000, color: '#9B73F7' },
  { label: 'Master', floor: 3000, next: 5000, color: '#35E0FF' },
  { label: 'Diamond', floor: 1500, next: 3000, color: '#C6FF4A' },
  { label: 'Gold', floor: 600, next: 1500, color: '#F5B942' },
  { label: 'Rising', floor: 0, next: 600, color: '#A7A2C4' },
]

export function rankTier(points: number): { label: string; color: string; next: number; floor: number } {
  return tierThresholds.find((tier) => points >= tier.floor) ?? tierThresholds[tierThresholds.length - 1]
}

export function buildPlayerLeaderboard(players: Player[], gameId?: string): LeaderboardEntry[] {
  return players
    .filter((player) => !gameId || player.mainGame === gameId)
    .map((player) => ({
      rank: 0,
      playerId: player.id,
      gameId: player.mainGame,
      rankPoints: player.stats.rankPoints,
      wins: player.stats.wins,
      losses: player.stats.losses,
      winRate: player.stats.winRate,
      trend: Math.round((player.stats.rankPoints % 7) - 3),
    }))
    .sort((a, b) => b.rankPoints - a.rankPoints)
    .map((entry, index) => ({ ...entry, rank: index + 1 }))
}

export function buildTeamLeaderboard(teams: Team[]): Team[] {
  return [...teams].sort((a, b) => b.rankPoints - a.rankPoints)
}
