import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const clearSupabaseEnv = () => {
  vi.stubEnv('VITE_DATA_SOURCE', '')
  vi.stubEnv('VITE_SUPABASE_URL', '')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '')
}

describe('data source selection', () => {
  beforeEach(() => {
    vi.resetModules()
    clearSupabaseEnv()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('keeps the mock repository as the default', async () => {
    const { isSupabaseMode, repository } = await import('@/data')
    const { mockRepository } = await import('@/data/mockRepository')

    expect(isSupabaseMode).toBe(false)
    expect(repository).toBe(mockRepository)
  })

  it('falls back to mock and warns when Supabase is requested without complete env vars', async () => {
    vi.stubEnv('VITE_DATA_SOURCE', 'supabase')
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const { isSupabaseMode, repository } = await import('@/data')
    const { mockRepository } = await import('@/data/mockRepository')

    expect(isSupabaseMode).toBe(false)
    expect(repository).toBe(mockRepository)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('falling back to mock'))
  })

  it('selects the Supabase repository when the flag and env vars are present', async () => {
    vi.stubEnv('VITE_DATA_SOURCE', 'supabase')
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')

    const { isSupabaseMode, repository } = await import('@/data')
    const { supabaseRepository } = await import('@/data/supabaseRepository')

    expect(isSupabaseMode).toBe(true)
    expect(repository).toBe(supabaseRepository)
  })
})
