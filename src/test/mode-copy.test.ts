import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const stubDataSource = (supabase: boolean) => {
  vi.stubEnv('VITE_DATA_SOURCE', supabase ? 'supabase' : '')
  vi.stubEnv('VITE_SUPABASE_URL', supabase ? 'https://example.supabase.co' : '')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', supabase ? 'sb_publishable_test' : '')
}

describe('data-source-aware admin copy', () => {
  beforeEach(() => {
    vi.resetModules()
    stubDataSource(false)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('keeps the mock wording by default', async () => {
    const { modeNote } = await import('@/lib/modeCopy')

    expect(modeNote('local wording', 'server wording')).toBe('local wording')
  })

  it('uses server wording in Supabase mode', async () => {
    stubDataSource(true)
    const { modeNote } = await import('@/lib/modeCopy')

    expect(modeNote('local wording', 'server wording')).toBe('server wording')
  })
})
