import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const exampleEnv = readFileSync(path.join(repoRoot, '.env.example'), 'utf8')

describe('environment contract', () => {
  it('documents the local-default data-source flag and Supabase publishable key', () => {
    expect(exampleEnv).toContain('VITE_DATA_SOURCE=local')
    expect(exampleEnv).toContain('VITE_SUPABASE_URL=')
    expect(exampleEnv).toContain('VITE_SUPABASE_PUBLISHABLE_KEY=')
  })

  it('does not advertise a legacy secret-style anon key variable', () => {
    expect(exampleEnv).not.toContain('VITE_SUPABASE_ANON_KEY')
  })
})
