import { describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { ArenaLights, CrystalScan, HoloCard, Ticker, CrystalLiveCard } from '@/components/motion/Motion'
import { tournaments } from '@/data/fixtures/tournaments'

type ChangeListener = (event: MediaQueryListEvent) => void

/**
 * jsdom has no real media-query engine, so capture the change listeners the
 * hook subscribes to and drive them by hand.
 */
function mockMotionQuery(initial: boolean) {
  let matches = initial
  const listeners = new Set<ChangeListener>()
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: (_type: string, listener: ChangeListener) => {
          listeners.add(listener)
        },
        removeEventListener: (_type: string, listener: ChangeListener) => {
          listeners.delete(listener)
        },
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  )
  return {
    setMatches(next: boolean) {
      matches = next
      listeners.forEach((listener) => listener({ matches: next } as MediaQueryListEvent))
    },
  }
}

describe('Crystal Broadcast motion', () => {
  it('renders exactly three decorative arena orbs with distinct values', () => {
    const { container } = render(<ArenaLights />)
    const orbs = Array.from(container.querySelectorAll('span[data-crystal-orb]'))

    expect(orbs).toHaveLength(3)
    expect(orbs.map((orb) => orb.getAttribute('data-crystal-orb'))).toEqual(['ice', 'violet', 'champagne'])
    for (const orb of orbs) {
      expect(orb).toHaveAttribute('aria-hidden', 'true')
    }
  })

  it('renders one decorative crystal scan element', () => {
    const { container } = render(<CrystalScan />)
    const scans = Array.from(container.querySelectorAll('[data-crystal-scan]'))

    expect(scans).toHaveLength(1)
    expect(scans[0]).toHaveAttribute('aria-hidden', 'true')
  })

  it('runs the ticker by default and stops it under reduced motion', async () => {
    const query = mockMotionQuery(false)
    const { container } = render(
      <Ticker>
        <span>item</span>
      </Ticker>,
    )

    expect(container.querySelector('[data-motion="on"]')).not.toBeNull()

    query.setMatches(true)

    await waitFor(() => expect(container.querySelector('[data-motion="off"]')).not.toBeNull())
  })

  it('runs the holo card by default and stops its springs under reduced motion', async () => {
    const query = mockMotionQuery(false)
    const { container } = render(<HoloCard><div>card</div></HoloCard>)

    expect(container.querySelector('[data-motion="on"]')).not.toBeNull()

    query.setMatches(true)

    await waitFor(() => expect(container.querySelector('[data-motion="off"]')).not.toBeNull())
  })

  it('animates the live card fill without throwing on easing', async () => {
    mockMotionQuery(false)
    const errors: unknown[] = []
    const onError = (error: unknown) => errors.push(error)
    window.addEventListener('error', onError)
    try {
      const { container } = render(<CrystalLiveCard tournament={tournaments[0]} />)
      await waitFor(() => expect(container.querySelector('.origin-left')).not.toBeNull())
      expect(errors).toHaveLength(0)
    } finally {
      window.removeEventListener('error', onError)
    }
  })
})
