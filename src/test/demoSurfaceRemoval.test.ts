import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

function collectSource(directory: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'test') continue
      files.push(...collectSource(fullPath))
    } else if (/\.(ts|tsx|css)$/.test(entry.name)) {
      files.push(fullPath)
    }
  }
  return files
}

const sourceFiles = collectSource(path.join(repoRoot, 'src'))
const sourceText = [...sourceFiles, path.join(repoRoot, 'index.html')]
  .map((file) => readFileSync(file, 'utf8'))
  .join('\n')

const authSource = readFileSync(path.join(repoRoot, 'src/store/useAuth.ts'), 'utf8')

describe('MVP demo-surface removal', () => {
  it('removes demo chrome, seeded credentials and hardcoded product claims', () => {
    for (const forbidden of [
      'DemoBanner',
      'aria-label="Demo notice"',
      'Preview role',
      'Demo command center',
      'Demo sign-in',
      'demo admin',
      'tretmax.demo',
      'Season 3',
      'Demo build',
      'demo works offline',
      'Sample data',
      'for demonstration',
      'v0.1',
      '© 2026',
    ]) {
      expect(sourceText, `unexpected production string: ${forbidden}`).not.toContain(forbidden)
    }
  })

  it('removes role-preview and one-click admin bypass APIs from the auth store', () => {
    for (const forbidden of ['signInAsDemoAdmin', 'switchRole', 'setDemoRole', 'demoRole']) {
      expect(authSource, `unexpected auth API: ${forbidden}`).not.toContain(forbidden)
    }
  })
})
