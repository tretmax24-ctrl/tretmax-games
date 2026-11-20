import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import axe from 'axe-core'
import { Badge, Button, EmptyState, ErrorState, StatTile } from '@/components/ui/primitives'
import { AuthPage } from '@/pages/AuthPage'

/**
 * jsdom has no layout engine, so colour-contrast cannot be computed here.
 * Every other WCAG A/AA rule axe can evaluate in jsdom stays enabled.
 */
async function expectNoViolations(container: HTMLElement) {
  const results = await axe.run(container, {
    rules: { 'color-contrast': { enabled: false } },
  })
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([])
}

describe('accessibility', () => {
  it('shared primitives have no axe violations', async () => {
    const { container } = render(
      <main>
        <Badge tone="volt" dot>Live</Badge>
        <Button onClick={() => {}}>Join event</Button>
        <StatTile label="Win rate" value="67%" />
        <EmptyState title="No teams yet" description="Create one to get started." />
        <ErrorState message="Could not load events." />
      </main>,
    )
    await expectNoViolations(container)
  })

  it('auth screen has no axe violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <AuthPage />
      </MemoryRouter>,
    )
    await expectNoViolations(container)
  })
})
