import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const css = readFileSync(path.join(repoRoot, 'src/index.css'), 'utf8')
const tokensCss = readFileSync(path.join(repoRoot, 'src/styles/design-tokens.css'), 'utf8')
const tailwindConfig = readFileSync(path.join(repoRoot, 'tailwind.config.js'), 'utf8')

describe('competition-control design system', () => {
  it('defines the semantic token layer', () => {
    for (const token of [
      '--display',
      '--font-ui',
      '--canvas',
      '--surface',
      '--raised',
      '--line',
      '--accent',
      '--success',
      '--warning',
      '--danger',
      '--info',
    ]) {
      expect(tokensCss, `token sheet should define ${token}`).toContain(`${token}:`)
    }
  })

  it('declares both self-hosted font families', () => {
    expect(css).toContain('@font-face')
    expect(css).toContain("font-family: Inter;")
    expect(css).toContain("font-family: Oxanium;")
    expect(css).toContain("url('/fonts/InterVariable.woff2')")
    expect(css).toContain("url('/fonts/Oxanium[wght].ttf')")
  })

  it('provides reusable surface, data, status and motion classes', () => {
    for (const selector of [
      '.panel',
      '.panel-tight',
      '.data-row',
      '.status-chip',
      '.eyebrow',
      '.numeric',
      '.rules',
      '.progress-track',
      '.bracket-rail',
      '.motion-surface',
    ]) {
      expect(css, `CSS should define ${selector}`).toContain(selector)
    }
  })

  it('disables animation and transition entirely under reduced motion', () => {
    expect(css).toContain('@media (prefers-reduced-motion: reduce)')
    expect(css).toMatch(/animation:\s*none/)
    expect(css).toMatch(/transition:\s*none/)
  })

  it('maps Tailwind aliases to the competition type system', () => {
    expect(tailwindConfig).toContain("display: ['var(--display)']")
    expect(tailwindConfig).toContain("sans: ['Inter'")
    expect(tailwindConfig).toContain("ui: ['var(--font-ui)']")
    expect(tailwindConfig).toContain('canvas:')
    expect(tailwindConfig).toContain('ink:')
  })
})
