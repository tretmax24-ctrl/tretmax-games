import type { SocialLink } from '@/types'
import { toCsv } from '@/lib/scheduling'

const HANDLE_PATTERN = /^[a-z0-9_.-]{3,}$/i

/** Handles are compared case-insensitively; short or punctuation-heavy ones are rejected. */
export function isValidHandle(handle: string): boolean {
  const value = handle.trim()
  return HANDLE_PATTERN.test(value) && !/\s/.test(value)
}

export const normaliseHandle = (handle: string): string => handle.trim().toLowerCase()

/** Shared by both repositories so malformed links cannot be persisted through a seam. */
export function validateSocialLinks(links: SocialLink[] | undefined): SocialLink[] {
  if (!links) return []
  return links.map((link) => {
    const label = link.label.trim()
    if (!label) throw new Error('Add a label for each social link')
    const url = link.url.trim()
    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      throw new Error('Enter a valid http(s) URL for each social link')
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Enter a valid http(s) URL for each social link')
    }
    return { label, url }
  })
}

/** Shared JSON shape for both repository implementations. */
export interface OwnExportData {
  player: Record<string, unknown>
  teams: Array<{ id: string; name: string }>
  registrations: Array<{ tournamentId: string; status: string }>
  checkedIn: string[]
  notifications: Array<{ id: string; body: string }>
  matches: Array<{ id: string; status: string }>
  verificationRequests: Array<{ id: string; status: string }>
}

const csvValue = (value: unknown): string => {
  if (value === undefined) return ''
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

/** RFC-4180 flattening with an explicit section column, reused by both seams. */
export function ownDataCsv(data: OwnExportData): string {
  const rows: Array<Record<string, string | number>> = []
  for (const [field, value] of Object.entries(data.player)) {
    rows.push({ section: 'player', field, value: csvValue(value) })
  }
  for (const team of data.teams) rows.push({ section: 'teams', field: team.id, value: team.name })
  for (const row of data.registrations) {
    rows.push({ section: 'registrations', field: row.tournamentId, value: row.status })
  }
  for (const tournamentId of data.checkedIn) {
    rows.push({ section: 'checkedIn', field: tournamentId, value: 'checked-in' })
  }
  for (const item of data.notifications) rows.push({ section: 'notifications', field: item.id, value: item.body })
  for (const match of data.matches) rows.push({ section: 'matches', field: match.id, value: match.status })
  for (const request of data.verificationRequests) {
    rows.push({ section: 'verificationRequests', field: request.id, value: request.status })
  }
  return toCsv(rows, ['section', 'field', 'value'])
}
