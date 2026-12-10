import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const html = readFileSync(path.join(repoRoot, 'index.html'), 'utf8')
const css = readFileSync(path.join(repoRoot, 'src/index.css'), 'utf8')

/** Extract only the declarations of an exact selector (not its pseudo-rules). */
function declarationBlock(stylesheet: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return stylesheet.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`))?.[1] ?? ''
}

describe('visual residue cleanup', () => {
  it('paints the browser chrome with the new canvas token', () => {
    expect(html).toMatch(/<meta\s+name="theme-color"\s+content="#0E1014"\s*\/>/)
    expect(html).not.toContain('#070a0f')
  })

  it('removes the generated eyebrow dash', () => {
    expect(css, 'no .eyebrow::before dash rule may remain').not.toMatch(/\.eyebrow\s*::\s*before/)
  })

  it('keeps eyebrow labels visible, muted and in sentence case', () => {
    const eyebrow = declarationBlock(css, '.eyebrow')
    expect(eyebrow, 'unowned components still use the .eyebrow class').not.toBe('')
    expect(eyebrow).toMatch(/color:\s*var\(--(?:text-)?muted\)/)
    expect(eyebrow).toMatch(/text-transform:\s*none/)
    expect(eyebrow).toMatch(/letter-spacing:\s*0/)
    expect(eyebrow).not.toMatch(/text-transform:\s*uppercase/)
    expect(eyebrow).not.toMatch(/display:\s*none|visibility:\s*hidden|opacity:\s*0(?:\.0+)?\s*;/)
    expect(eyebrow, 'no generated dash content may return').not.toMatch(/content\s*:/)
  })
})
