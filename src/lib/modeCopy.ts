import { isSupabaseMode } from '@/data'

/**
 * Picks copy for the active data source. Mock wording is kept byte-identical
 * so existing visual baselines remain valid.
 */
export function modeNote(mockText: string, supabaseText: string): string {
  return isSupabaseMode ? supabaseText : mockText
}
