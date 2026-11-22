import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const css = readFileSync(path.join(repoRoot, 'src/index.css'), 'utf8')
const tailwindConfig = readFileSync(path.join(repoRoot, 'tailwind.config.js'), 'utf8')
const html = readFileSync(path.join(repoRoot, 'index.html'), 'utf8')

describe('Crystal Broadcast design token contract', () => {
  it('defines the obsidian/glass/ice/champagne/platinum token ramp in :root', () => {
    expect(css).toContain(':root')
    expect(css).toContain('--obsidian: #05080d;')
    expect(css).toContain('--deep: #0a1018;')
    expect(css).toContain('--glass: rgba(255, 255, 255, 0.075);')
    expect(css).toContain('--ice: #7ee7ff;')
    expect(css).toContain('--champagne: #d9c6a5;')
    expect(css).toContain('--platinum: #eef4ff;')
  })

  it('animates only via transform and never uses transition: all or background-position', () => {
    expect(css).not.toMatch(/transition:\s*all/)
    expect(css).not.toMatch(/transition-all/)
    expect(css).not.toMatch(/background-position/)
  })

  it('defines the crystal broadcast keyframes and reduced-motion fallback', () => {
    expect(css).toContain('@keyframes crystal-drift')
    expect(css).toContain('@keyframes crystal-sheen')
    expect(css).toContain('@keyframes scan-sweep')
    expect(css).toContain('@media (prefers-reduced-motion: reduce)')
  })

  it('maps the Crystal Broadcast tailwind colors and drops legacy motion tokens', () => {
    expect(tailwindConfig).toContain("ice: '#7ee7ff'")
    expect(tailwindConfig).toContain("champagne: '#d9c6a5'")
    expect(tailwindConfig).toContain("coral: '#ff6b6b'")
    expect(tailwindConfig).not.toContain('backgroundPosition')
    expect(tailwindConfig).not.toContain('shimmer')
    expect(tailwindConfig).not.toContain('auroraShift')
  })

  it('sets the crystal obsidian theme color', () => {
    expect(html).toContain('content="#05080d"')
  })

  it('contains the crystal scan overlay within its host and keeps the aurora sheen behind the label', () => {
    expect(css).toMatch(/\.crystal-scan\s*\{[^}]*overflow:\s*hidden/)
    expect(css).toMatch(/\.crystal-scan::after\s*\{[^}]*pointer-events:\s*none/)
    expect(css).toMatch(/\.btn-aurora\s*\{[^}]*isolation:\s*isolate/)
    expect(css).toMatch(/\.btn-aurora::after\s*\{[^}]*z-index:\s*-1/)
    expect(css).toContain('rgba(255, 255, 255, 0.3)')
  })
})
