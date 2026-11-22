import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// Slow CI or parallel verification can outpace Testing Library's 1s default.
configure({ asyncUtilTimeout: 5_000 })

// With Vitest globals disabled, Testing Library cannot auto-register cleanup.
afterEach(() => cleanup())

// jsdom does not implement matchMedia. The app treats it as optional, but we
// provide a stub so components can exercise the reduced-motion branch too.
if (!window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })
}
