import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const srcRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) return sourceFiles(fullPath)
    return /\.(ts|tsx)$/.test(entry.name) ? [fullPath] : []
  })
}

describe('repository seam', () => {
  it('routes all UI data access through the selected repository', () => {
    const offenders = sourceFiles(srcRoot)
      .filter((file) => !file.includes(`${path.sep}test${path.sep}`))
      .filter((file) => !file.endsWith(`${path.sep}mockRepository.ts`))
      .filter((file) => readFileSync(file, 'utf8').includes("from '@/data/mockRepository'"))
      .map((file) => path.relative(srcRoot, file))

    expect(offenders).toEqual([])
  })

  it('removes role-bypass controls from product UI', () => {
    const files = [
      'src/app/RequireAdmin.tsx',
      'src/pages/AuthPage.tsx',
      'src/components/layout/AppShell.tsx',
      'src/pages/admin/StaffScreen.tsx',
    ]

    for (const relativePath of files) {
      const source = readFileSync(path.resolve(srcRoot, '..', relativePath), 'utf8')
      for (const forbidden of ['signInAsDemoAdmin', 'switchRole', 'setDemoRole', 'Enable demo admin role', 'Preview role']) {
        expect(source, `${relativePath} must not contain ${forbidden}`).not.toContain(forbidden)
      }
    }
  })
})
