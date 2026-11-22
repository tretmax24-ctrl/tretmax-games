import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

const missing: string[] = []
if (!url) missing.push('VITE_SUPABASE_URL')
if (!publishableKey) missing.push('VITE_SUPABASE_PUBLISHABLE_KEY')

export const supabaseConfig = {
  complete: missing.length === 0,
  missing,
} as const

export const isSupabaseConfigured = supabaseConfig.complete

export const supabase: SupabaseClient | null = supabaseConfig.complete
  ? createClient(url!, publishableKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null
