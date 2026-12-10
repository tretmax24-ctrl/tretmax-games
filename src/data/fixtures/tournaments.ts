import type { BracketMatch, Standing, Tournament, TournamentStatus } from '@/types'

const bracket = (labels: string[], roundDates: string[]): BracketMatch[] => {
  const matches: BracketMatch[] = []
  let current = labels.map((label, index) => ({ label, seed: index + 1 }))
  let round = 1
  while (current.length > 1) {
    const next: typeof current = []
    for (let i = 0; i < current.length; i += 2) {
      const a = current[i]
      const b = current[i + 1]
      const completed = round < Math.log2(labels.length)
      const live = round === 2 && i === 0
      matches.push({
        id: `m_${round}_${i / 2}`,
        round,
        position: i / 2,
        a: { id: a.label.toLowerCase().replace(/\W+/g, '-'), label: a.label, seed: a.seed, score: completed ? Math.max(1, 2 - (i / 2) % 2) : undefined },
        b: { id: b.label.toLowerCase().replace(/\W+/g, '-'), label: b.label, seed: b.seed, score: completed ? Math.max(0, (i / 2) % 2) : undefined },
        status: live ? 'live' : completed ? 'completed' : 'scheduled',
        scheduledAt: roundDates[Math.min(round - 1, roundDates.length - 1)],
      })
      next.push({ label: completed ? (i / 2) % 2 === 0 ? a.label : b.label : `Winner ${next.length + 1}`, seed: 0 })
    }
    current = next
    round += 1
  }
  return matches
}

const standings = (entries: Array<[string, number, number, number, string?]>): Standing[] =>
  entries.map(([label, points, wins, losses, prize], index) => ({
    rank: index + 1,
    participantId: label.toLowerCase().replace(/\W+/g, '-'),
    label,
    points,
    wins,
    losses,
    prize,
  }))

interface Seed {
  id: string
  gameId: Tournament['gameId']
  title: string
  description: string
  format: Tournament['format']
  scope: Tournament['scope']
  entryType: Tournament['entryType']
  entryFee: number
  prizePool: number
  region: string
  maxParticipants: number
  currentParticipants: number
  registrationDeadline: string
  startDate: string
  endDate: string
  status: TournamentStatus
  featured?: boolean
  checkInRequired?: boolean
  gradient: string
  pattern: string
  registered?: string[]
  checkedIn?: string[]
  bracketLabels?: string[]
  standings?: Standing[]
}

const seeds: Seed[] = [
  {
    id: 't_kraken',
    gameId: 'codm',
    title: 'Volt Kraken Clash',
    description:
      'The flagship CODM showdown of the season. Sixty-four of Uganda’s sharpest operators enter the arena — only one squad walks out with the crown.',
    format: 'single-elimination',
    scope: 'solo',
    entryType: 'paid',
    entryFee: 15000,
    prizePool: 1200000,
    region: 'Uganda',
    maxParticipants: 64,
    currentParticipants: 58,
    registrationDeadline: '2026-11-22T18:00:00Z',
    startDate: '2026-11-23T10:00:00Z',
    endDate: '2026-11-24T20:00:00Z',
    status: 'registering',
    featured: true,
    checkInRequired: true,
    registered: ['p_you', 'p_6', 'p_10'],
    checkedIn: ['p_you'],
    gradient: 'linear-gradient(135deg, #FF5E3A 0%, #FF2E7E 50%, #8B5CF6 100%)',
    pattern: 'radial',
  },
  {
    id: 't_kampala',
    gameId: 'codm',
    title: 'Kampala Open 2026',
    description:
      'An open bracket for rising talent. Bring your best aim and your coolest head — the road to the pros starts here.',
    format: 'double-elimination',
    scope: 'team',
    entryType: 'free',
    entryFee: 0,
    prizePool: 450000,
    region: 'Kampala',
    maxParticipants: 32,
    currentParticipants: 24,
    registrationDeadline: '2026-11-25T18:00:00Z',
    startDate: '2026-11-27T09:00:00Z',
    endDate: '2026-11-29T18:00:00Z',
    status: 'registering',
    registered: ['p_you'],
    gradient: 'linear-gradient(135deg, #C6FF4A 0%, #35E0FF 100%)',
    pattern: 'grid',
  },
  {
    id: 't_dust',
    gameId: 'pubgm',
    title: 'Dust Storm Invitational',
    description:
      'Twenty-four squads. One shrinking zone. A battle royale gauntlet where positioning beats panic.',
    format: 'battle-royale',
    scope: 'team',
    entryType: 'paid',
    entryFee: 20000,
    prizePool: 2000000,
    region: 'East Africa',
    maxParticipants: 96,
    currentParticipants: 96,
    registrationDeadline: '2026-11-14T18:00:00Z',
    startDate: '2026-11-20T12:00:00Z',
    endDate: '2026-11-21T20:00:00Z',
    status: 'live',
    featured: true,
    checkInRequired: true,
    gradient: 'linear-gradient(135deg, #F5B942 0%, #FF7A29 55%, #FF3D3D 100%)',
    pattern: 'radial',
    standings: standings([
      ['Phantom Squad', 98, 14, 3, 'UGX 800,000'],
      ['Royal Renegades', 87, 12, 5, 'UGX 500,000'],
      ['Vortex Gaming', 76, 11, 6, 'UGX 300,000'],
      ['Nova Collective', 64, 9, 8, 'UGX 200,000'],
      ['RaptorUG', 51, 7, 10],
      ['AceOfSpades', 43, 6, 11],
    ]),
  },
  {
    id: 't_blitz',
    gameId: 'chess',
    title: 'Blitz Masters Cup',
    description:
      'Five minutes. No additions. A rapid-fire chess tournament for the tactically fearless.',
    format: 'round-robin',
    scope: 'solo',
    entryType: 'free',
    entryFee: 0,
    prizePool: 250000,
    region: 'Online',
    maxParticipants: 16,
    currentParticipants: 16,
    registrationDeadline: '2026-11-16T18:00:00Z',
    startDate: '2026-11-18T10:00:00Z',
    endDate: '2026-11-18T18:00:00Z',
    status: 'live',
    gradient: 'linear-gradient(135deg, #8B5CF6 0%, #D4AF37 55%, #F5E6A8 100%)',
    pattern: 'grid',
    standings: standings([
      ['QueenPawn', 12, 8, 1, 'UGX 120,000'],
      ['KnightMove', 10, 7, 2, 'UGX 80,000'],
      ['KampalaKid', 8, 6, 3, 'UGX 50,000'],
    ]),
  },
  {
    id: 't_inferno',
    gameId: 'freefire',
    title: 'Inferno Solo Series',
    description: 'Ten minutes. Forty players. One Booyah. Pure Free Fire adrenaline.',
    format: 'battle-royale',
    scope: 'solo',
    entryType: 'paid',
    entryFee: 8000,
    prizePool: 600000,
    region: 'Uganda',
    maxParticipants: 48,
    currentParticipants: 41,
    registrationDeadline: '2026-11-24T18:00:00Z',
    startDate: '2026-11-26T14:00:00Z',
    endDate: '2026-11-26T20:00:00Z',
    status: 'registering',
    gradient: 'linear-gradient(135deg, #FF8A00 0%, #FF3D00 55%, #B026FF 100%)',
    pattern: 'radial',
  },
  {
    id: 't_touchline',
    gameId: 'fc-mobile',
    title: 'Touchline Tactics Cup',
    description: 'Bring your ultimate XI. Tactical discipline is the only currency that matters here.',
    format: 'single-elimination',
    scope: 'solo',
    entryType: 'free',
    entryFee: 0,
    prizePool: 180000,
    region: 'Online',
    maxParticipants: 32,
    currentParticipants: 27,
    registrationDeadline: '2026-11-28T18:00:00Z',
    startDate: '2026-11-30T10:00:00Z',
    endDate: '2026-12-01T18:00:00Z',
    status: 'registering',
    gradient: 'linear-gradient(135deg, #35E0FF 0%, #3B82F6 55%, #8B5CF6 100%)',
    pattern: 'grid',
  },
  {
    id: 't_pitch',
    gameId: 'efootball',
    title: 'Pitch Perfect League',
    description: 'A season-long round robin for players who prefer simulation over spectacle.',
    format: 'league',
    scope: 'solo',
    entryType: 'free',
    entryFee: 0,
    prizePool: 150000,
    region: 'Online',
    maxParticipants: 12,
    currentParticipants: 10,
    registrationDeadline: '2026-11-29T18:00:00Z',
    startDate: '2026-12-02T10:00:00Z',
    endDate: '2026-12-20T18:00:00Z',
    status: 'upcoming',
    gradient: 'linear-gradient(135deg, #00E5C0 0%, #0EA5E9 55%, #6366F1 100%)',
    pattern: 'grid',
  },
  {
    id: 't_green',
    gameId: '8ball',
    title: 'Green Table Championship',
    description: 'Best-of-five frames. The cleanest break takes the table.',
    format: 'double-elimination',
    scope: 'solo',
    entryType: 'paid',
    entryFee: 5000,
    prizePool: 320000,
    region: 'Kampala',
    maxParticipants: 16,
    currentParticipants: 13,
    registrationDeadline: '2026-11-27T18:00:00Z',
    startDate: '2026-11-29T10:00:00Z',
    endDate: '2026-11-30T18:00:00Z',
    status: 'registering',
    gradient: 'linear-gradient(135deg, #C6FF4A 0%, #22C55E 55%, #0F5132 100%)',
    pattern: 'radial',
  },
  {
    id: 't_legacy',
    gameId: 'codm',
    title: 'Season 2 Championship',
    description: 'The inaugural TRETMAX major. A completed chapter in platform history.',
    format: 'single-elimination',
    scope: 'solo',
    entryType: 'paid',
    entryFee: 10000,
    prizePool: 900000,
    region: 'Uganda',
    maxParticipants: 64,
    currentParticipants: 64,
    registrationDeadline: '2026-09-10T18:00:00Z',
    startDate: '2026-09-12T10:00:00Z',
    endDate: '2026-09-14T18:00:00Z',
    status: 'completed',
    gradient: 'linear-gradient(135deg, #FF5E3A 0%, #FF2E7E 50%, #8B5CF6 100%)',
    pattern: 'radial',
    bracketLabels: ['GrandMasterX', 'NinjaWanjiku', 'VoidStriker', 'KampalaKid', 'QueenPawn', 'SniperGirlUG', 'TheCueMaster', 'RaptorUG'],
    standings: standings([
      ['GrandMasterX', 120, 7, 0, 'UGX 400,000'],
      ['NinjaWanjiku', 104, 6, 1, 'UGX 250,000'],
      ['KampalaKid', 91, 5, 2, 'UGX 150,000'],
      ['VoidStriker', 78, 4, 3, 'UGX 100,000'],
    ]),
  },
  {
    id: 't_checkin',
    gameId: 'pubgm',
    title: 'Rift Valley Showdown',
    description: 'Squad check-in is open. Confirm your roster before the lobby locks.',
    format: 'squad',
    scope: 'team',
    entryType: 'free',
    entryFee: 0,
    prizePool: 280000,
    region: 'Uganda',
    maxParticipants: 24,
    currentParticipants: 22,
    registrationDeadline: '2026-11-18T18:00:00Z',
    startDate: '2026-11-21T10:00:00Z',
    endDate: '2026-11-22T18:00:00Z',
    status: 'check-in',
    checkInRequired: true,
    registered: ['p_you', 'p_3'],
    gradient: 'linear-gradient(135deg, #F5B942 0%, #FF3D3D 100%)',
    pattern: 'grid',
  },
]

export const tournaments: Tournament[] = seeds.map((seed) => ({
  id: seed.id,
  gameId: seed.gameId,
  title: seed.title,
  description: seed.description,
  format: seed.format,
  scope: seed.scope,
  entryType: seed.entryType,
  entryFee: seed.entryFee,
  prizePool: seed.prizePool,
  currency: 'UGX',
  region: seed.region,
  maxParticipants: seed.maxParticipants,
  currentParticipants: seed.currentParticipants,
  registrationDeadline: seed.registrationDeadline,
  startDate: seed.startDate,
  endDate: seed.endDate,
  status: seed.status,
  checkInRequired: seed.checkInRequired ?? false,
  featured: seed.featured ?? false,
  rules: ['Fair play is mandatory', 'Results must be submitted with evidence', 'Admins may adjudicate disputes', 'Late check-ins forfeit the slot'],
  eligibility: ['Verified TRETMAX account', 'Minimum age 13', 'Correct game ID on profile'],
  gradient: seed.gradient,
  coverPattern: seed.pattern,
  registeredPlayerIds: seed.registered ?? [],
  checkedInPlayerIds: seed.checkedIn ?? [],
  bracket: seed.bracketLabels
    ? bracket(seed.bracketLabels, [seed.startDate, '2026-09-13T10:00:00Z', '2026-09-14T10:00:00Z'])
    : [],
  standings: seed.standings ?? [],
  version: 1,
  updatedAt: seed.startDate,
}))
