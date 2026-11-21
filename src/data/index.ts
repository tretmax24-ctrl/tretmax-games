import type { Repository } from './repository'
import { mockRepository } from './mockRepository'
import { supabaseRepository } from './supabaseRepository'
import { isSupabaseConfigured } from '@/lib/supabase'

export const isSupabaseMode = import.meta.env.VITE_DATA_SOURCE === 'supabase' && isSupabaseConfigured

export const repository: Repository = isSupabaseMode ? supabaseRepository : mockRepository
