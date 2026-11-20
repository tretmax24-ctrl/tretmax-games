import type { Achievement, Player } from '@/types'
import { winRate } from '@/lib/utils'

const achievement = (
  id: string,
  title: string,
  description: string,
  icon: string,
  rarity: Achievement['rarity'],
  unlockedAt?: string,
): Achievement => ({ id, title, description, icon, rarity, unlockedAt })

export const achievements: Achievement[] = [
  achievement('a_first', 'First Blood', 'Complete your first tournament', 'swords', 'common', '2025-03-12'),
  achievement('a_streak', 'On Fire', 'Win 5 matches in a row', 'flame', 'rare', '2025-06-04'),
  achievement('a_champ', 'Champion', 'Win a premium tournament', 'trophy', 'epic', '2025-09-21'),
  achievement('a_legend', 'Legendary', 'Reach 5,000 rank points', 'crown', 'legendary'),
]

const gradients = [
  'linear-gradient(135deg, #C6FF4A, #35E0FF)',
  'linear-gradient(135deg, #FF5E3A, #FF2E7E)',
  'linear-gradient(135deg, #8B5CF6, #35E0FF)',
  'linear-gradient(135deg, #F5B942, #FF3D3D)',
  'linear-gradient(135deg, #00E5C0, #3B82F6)',
  'linear-gradient(135deg, #D4AF37, #FFF3C4)',
  'linear-gradient(135deg, #FF2E7E, #8B5CF6)',
  'linear-gradient(135deg, #22C55E, #C6FF4A)',
]

interface Seed {
  id: string
  handle: string
  displayName: string
  city: string
  mainGame: Player['mainGame']
  joinedAt: string
  bio: string
  wins: number
  losses: number
  tournaments: number
  earnings: number
  verified?: boolean
  unlocked: number
  teamIds?: string[]
  gameIds: Player['gameIds']
}

const seeds: Seed[] = [
  {
    id: 'p_you',
    handle: 'KampalaKid',
    displayName: 'Brian Mugisha',
    city: 'Kampala',
    mainGame: 'codm',
    joinedAt: '2024-11-02',
    bio: 'Aggressive entry fragger. Coffee-fuelled. Chasing the next podium. 🇺🇬',
    wins: 38,
    losses: 19,
    tournaments: 24,
    earnings: 1850000,
    verified: true,
    unlocked: 3,
    teamIds: ['t_phantom'],
    gameIds: [
      { gameId: 'codm', identifier: 'UID 88120473' },
      { gameId: 'pubgm', identifier: 'UID 55201984' },
      { gameId: 'chess', identifier: 'kampalakid' },
    ],
  },
  {
    id: 'p_2',
    handle: 'NinjaWanjiku',
    displayName: 'Wanjiku Njeri',
    city: 'Nairobi',
    mainGame: 'freefire',
    joinedAt: '2024-08-14',
    bio: 'Solo queen. Booyah hunter.',
    wins: 52,
    losses: 21,
    tournaments: 31,
    earnings: 3200000,
    verified: true,
    unlocked: 4,
    gameIds: [{ gameId: 'freefire', identifier: 'UID 19028374' }],
  },
  {
    id: 'p_3',
    handle: 'VoidStriker',
    displayName: 'David Okello',
    city: 'Kampala',
    mainGame: 'pubgm',
    joinedAt: '2025-01-19',
    bio: 'IGL and shot caller. Zone control specialist.',
    wins: 44,
    losses: 26,
    tournaments: 28,
    earnings: 2450000,
    verified: true,
    unlocked: 3,
    teamIds: ['t_phantom'],
    gameIds: [{ gameId: 'pubgm', identifier: 'UID 77419023' }],
  },
  {
    id: 'p_4',
    handle: 'QueenPawn',
    displayName: 'Aisha Nabatο',
    city: 'Entebbe',
    mainGame: 'chess',
    joinedAt: '2024-06-30',
    bio: 'Blitz tactician. Opening book obsessive.',
    wins: 61,
    losses: 18,
    tournaments: 35,
    earnings: 980000,
    verified: true,
    unlocked: 4,
    gameIds: [{ gameId: 'chess', identifier: 'queenpawn' }],
  },
  {
    id: 'p_5',
    handle: 'IceCold',
    displayName: 'Moses Bwoge',
    city: 'Gulu',
    mainGame: 'fc-mobile',
    joinedAt: '2025-02-11',
    bio: 'Tiki-taka or nothing.',
    wins: 29,
    losses: 17,
    tournaments: 19,
    earnings: 720000,
    unlocked: 2,
    gameIds: [{ gameId: 'fc-mobile', identifier: 'UID 33209118' }],
  },
  {
    id: 'p_6',
    handle: 'SniperGirlUG',
    displayName: 'Rebecca Tumusiime',
    city: 'Mbarara',
    mainGame: 'codm',
    joinedAt: '2025-03-08',
    bio: 'Long-range only. Patience is a weapon.',
    wins: 33,
    losses: 22,
    tournaments: 21,
    earnings: 1150000,
    unlocked: 3,
    teamIds: ['t_vortex'],
    gameIds: [{ gameId: 'codm', identifier: 'UID 66019273' }],
  },
  {
    id: 'p_7',
    handle: 'TheCueMaster',
    displayName: 'Patrick Ssempa',
    city: 'Kampala',
    mainGame: '8ball',
    joinedAt: '2024-12-21',
    bio: 'Angle whisperer. Never foul.',
    wins: 47,
    losses: 14,
    tournaments: 27,
    earnings: 640000,
    verified: true,
    unlocked: 3,
    gameIds: [{ gameId: '8ball', identifier: 'PID 4421900' }],
  },
  {
    id: 'p_8',
    handle: 'GoalMachine',
    displayName: 'Ibrahim Ssebuufu',
    city: 'Jinja',
    mainGame: 'efootball',
    joinedAt: '2025-04-02',
    bio: 'Counter-attack enthusiast.',
    wins: 26,
    losses: 20,
    tournaments: 17,
    earnings: 510000,
    unlocked: 2,
    gameIds: [{ gameId: 'efootball', identifier: 'EID 9981203' }],
  },
  {
    id: 'p_9',
    handle: 'RaptorUG',
    displayName: 'Emma Achieng',
    city: 'Kampala',
    mainGame: 'freefire',
    joinedAt: '2025-05-16',
    bio: 'Rush or nothing. Full send.',
    wins: 21,
    losses: 24,
    tournaments: 15,
    earnings: 340000,
    unlocked: 1,
    gameIds: [{ gameId: 'freefire', identifier: 'UID 22819003' }],
  },
  {
    id: 'p_10',
    handle: 'GrandMasterX',
    displayName: 'Samuel Mutebi',
    city: 'Kampala',
    mainGame: 'codm',
    joinedAt: '2024-04-09',
    bio: 'Veteran. Mentor. Still hungry.',
    wins: 71,
    losses: 29,
    tournaments: 42,
    earnings: 4100000,
    verified: true,
    unlocked: 4,
    teamIds: ['t_vortex'],
    gameIds: [{ gameId: 'codm', identifier: 'UID 11002938' }],
  },
  {
    id: 'p_11',
    handle: 'KnightMove',
    displayName: 'Grace Nakato',
    city: 'Masaka',
    mainGame: 'chess',
    joinedAt: '2025-06-22',
    bio: 'Endgame grinder.',
    wins: 34,
    losses: 19,
    tournaments: 20,
    earnings: 430000,
    unlocked: 2,
    gameIds: [{ gameId: 'chess', identifier: 'knightmove' }],
  },
  {
    id: 'p_12',
    handle: 'AceOfSpades',
    displayName: 'Peter Okoth',
    city: 'Kisumu',
    mainGame: 'pubgm',
    joinedAt: '2025-07-04',
    bio: 'Clutch king. Final circle regular.',
    wins: 30,
    losses: 23,
    tournaments: 18,
    earnings: 890000,
    unlocked: 2,
    gameIds: [{ gameId: 'pubgm', identifier: 'UID 33912087' }],
  },
]

import { computeRankPoints } from '@/lib/ranking'

export const players: Player[] = seeds.map((seed, index) => {
  const rate = winRate(seed.wins, seed.losses)
  return {
    id: seed.id,
    handle: seed.handle,
    displayName: seed.displayName,
    avatarGradient: gradients[index % gradients.length],
    country: 'Uganda',
    city: seed.city,
    joinedAt: seed.joinedAt,
    bio: seed.bio,
    verified: seed.verified ?? false,
    gameIds: seed.gameIds,
    teamIds: seed.teamIds ?? [],
    mainGame: seed.mainGame,
    stats: {
      wins: seed.wins,
      losses: seed.losses,
      tournaments: seed.tournaments,
      earnings: seed.earnings,
      winRate: rate,
      rankPoints: computeRankPoints(seed.wins, seed.tournaments, rate),
    },
    achievements: seed.unlocked >= 4 ? achievements : achievements.slice(0, seed.unlocked),
  }
})

export const currentPlayerId = 'p_you'
