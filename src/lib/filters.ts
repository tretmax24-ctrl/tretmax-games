import type { CompetitionScope, TournamentFilters, TournamentFormat, TournamentStatus } from '@/types'

/** Every status value the tournaments page writes to the ?status param. */
const tournamentStatuses: readonly TournamentStatus[] = ['registering', 'check-in', 'upcoming', 'live', 'completed']

const tournamentFormats: readonly TournamentFormat[] = [
  'single-elimination',
  'double-elimination',
  'round-robin',
  'battle-royale',
  'league',
  'squad',
  'team-deathmatch',
]

const tournamentEntryTypes: readonly ('free' | 'paid')[] = ['free', 'paid']

function pick<T extends string>(value: string | null, allowed: readonly T[]): T | undefined {
  return value !== null && (allowed as readonly string[]).includes(value) ? (value as T) : undefined
}

/** GamesPage scope: the ?scope param, or 'all' when absent/unknown. */
export function parseGamesScope(value: string | null): CompetitionScope | 'all' {
  return value === 'solo' || value === 'team' || value === 'both' ? value : 'all'
}

/** GamesPage scope → ?scope param; 'all' means the param is omitted. */
export function gamesScopeToParam(scope: CompetitionScope | 'all'): string | null {
  return scope === 'all' ? null : scope
}

/** Reads the shareable tournaments filter state from the URL query params. */
export function parseTournamentFilters(params: URLSearchParams): TournamentFilters & { tab: string | null } {
  return {
    search: params.get('search') || undefined,
    gameId: (params.get('game') || undefined) as TournamentFilters['gameId'],
    format: pick(params.get('format'), tournamentFormats),
    status: pick(params.get('status'), tournamentStatuses),
    entryType: pick(params.get('entry'), tournamentEntryTypes),
    tab: params.get('tab'),
  }
}

/** Writes the tournaments filter state back to URL query params, omitting empty/default values. */
export function tournamentFiltersToParams(filters: TournamentFilters & { tab?: string | null }): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.search) params.set('search', filters.search)
  if (filters.gameId) params.set('game', filters.gameId)
  if (filters.format) params.set('format', filters.format)
  if (filters.status) params.set('status', filters.status)
  if (filters.entryType) params.set('entry', filters.entryType)
  if (filters.tab) params.set('tab', filters.tab)
  return params
}
