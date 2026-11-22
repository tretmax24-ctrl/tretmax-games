import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

async function loadData(source: string | undefined, url = '', key = '') {
  vi.resetModules()
  if (source === undefined) vi.unstubAllEnvs()
  else vi.stubEnv('VITE_DATA_SOURCE', source)
  vi.stubEnv('VITE_SUPABASE_URL', url)
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', key)
  return import('@/data/index')
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('data source configuration', () => {
  it('uses the local workspace when Supabase is not requested', async () => {
    const data = await loadData('local')
    expect(data.isLocalWorkspace).toBe(true)
    expect(data.isSupabaseMode).toBe(false)
    expect(data.configurationError).toBeNull()
    await expect(data.repository.getGames()).resolves.toBeDefined()
  })

  it('fails fast when Supabase is requested without configuration', async () => {
    const data = await loadData('supabase', '', '')
    expect(data.isSupabaseMode).toBe(false)
    expect(data.isLocalWorkspace).toBe(false)
    expect(data.configurationError).toMatch(/supabase/i)
    expect(() => data.repository.getGames()).toThrow(/configuration/i)
  })

  it('uses Supabase when complete configuration is present', async () => {
    const data = await loadData('supabase', 'https://example.supabase.co', 'public-key')
    expect(data.configurationError).toBeNull()
    expect(data.isSupabaseMode).toBe(true)
    expect(data.isLocalWorkspace).toBe(false)
  })

  it('documents the local workspace and no demo environment value', () => {
    const envExample = readFileSync(path.join(repoRoot, '.env.example'), 'utf8')
    expect(envExample).toContain('VITE_DATA_SOURCE=local')
    expect(envExample).not.toContain('VITE_ENV=local-demo')
  })
})
