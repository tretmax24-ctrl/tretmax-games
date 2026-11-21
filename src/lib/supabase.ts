import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const isSupabaseConfigured = Boolean(url && publishableKey)

if (import.meta.env.VITE_DATA_SOURCE === 'supabase' && !isSupabaseConfigured) {
  console.warn(
    '[tretmax] VITE_DATA_SOURCE=supabase is missing VITE_SUPABASE_URL or ' +
      'VITE_SUPABASE_PUBLISHABLE_KEY; falling back to mock repository.',
  )
}

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, publishableKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null
