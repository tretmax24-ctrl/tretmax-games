import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = (relativePath: string) => readFileSync(path.join(repoRoot, relativePath), 'utf8')

describe('self-hosted asset provenance', () => {
  it('ships non-empty self-hosted font files', () => {
    for (const relativePath of ['public/fonts/InterVariable.woff2', 'public/fonts/Oxanium[wght].ttf']) {
      expect(statSync(path.join(repoRoot, relativePath)).size).toBeGreaterThan(0)
    }
  })

  it('ships the SIL Open Font License for both fonts', () => {
    const interLicense = read('public/fonts/OFL-Inter.txt')
    const oxaniumLicense = read('public/fonts/OFL-Oxanium.txt')
    expect(interLicense).toContain('SIL OPEN FONT LICENSE')
    expect(interLicense).toContain('Inter')
    expect(oxaniumLicense).toContain('SIL OPEN FONT LICENSE')
    expect(oxaniumLicense).toContain('Oxanium')
    expect(read('public/fonts/LICENSES.md')).toContain('SIL Open Font License')
  })

  it('does not load fonts or animation CSS from a CDN', () => {
    const html = read('index.html')
    expect(html).not.toContain('fonts.googleapis.com')
    expect(html).not.toContain('fonts.gstatic.com')
    expect(html).not.toContain('/motion/animate.min.css')
  })

  it('removes unclear-license Lottie assets and dependencies', () => {
    for (const relativePath of ['package.json', 'index.html', 'public/motion/CREDITS.md']) {
      expect(read(relativePath), relativePath).not.toMatch(/lottiefiles\.com|lottie-web|LottieAsset|confetti\.json|trophy\.json/i)
    }
  })

  it('ships a documented CC0 check drawing with reduced-motion support', () => {
    const svg = read('public/motion/check-draw.svg')
    expect(svg).toContain('prefers-reduced-motion')
    expect(svg).toContain('CC0')
  })
})
