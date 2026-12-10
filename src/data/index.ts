import type { Repository } from './repository'
import { mockRepository } from './mockRepository'
import { supabaseRepository } from './supabaseRepository'
import { isSupabaseConfigured, supabaseConfig } from '@/lib/supabase'

const requestedSource = import.meta.env.VITE_DATA_SOURCE
const wantsSupabase = requestedSource === 'supabase'

/**
 * A requested Supabase deployment must never silently fall back to local
 * workspace data. The app renders this error and no repository call is made.
 */
export const configurationError = wantsSupabase && !isSupabaseConfigured
  ? `Supabase mode is configured but missing: ${supabaseConfig.missing.join(', ')}`
  : null

export const isSupabaseMode = wantsSupabase && isSupabaseConfigured && configurationError === null
export const isLocalWorkspace = !wantsSupabase && configurationError === null

const unavailableRepository = new Proxy({} as Repository, {
  get(_target, _property) {
    throw new Error(`Repository unavailable: invalid data source configuration: ${configurationError ?? 'unknown configuration error'}`)
  },
})

export const repository: Repository = configurationError
  ? unavailableRepository
  : isSupabaseMode
    ? supabaseRepository
    : mockRepository
