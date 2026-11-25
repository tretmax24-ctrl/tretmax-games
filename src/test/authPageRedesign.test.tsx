import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthPage } from '@/pages/AuthPage'
import { useAuth } from '@/store/useAuth'

const { mode } = vi.hoisted(() => ({ mode: { isSupabaseMode: false } }))

vi.mock('@/data', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/data')>()
  return {
    ...actual,
    get isSupabaseMode() {
      return mode.isSupabaseMode
    },
  }
})

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const authSource = readFileSync(path.join(repoRoot, 'src/pages/AuthPage.tsx'), 'utf8')

function renderAuth() {
  return render(
    <MemoryRouter>
      <AuthPage />
    </MemoryRouter>,
  )
}

function card() {
  return document.querySelector('[data-auth-card]') as HTMLElement
}

function authForm() {
  return document.querySelector('form') as HTMLFormElement
}

beforeEach(() => {
  mode.isSupabaseMode = false
  localStorage.clear()
  useAuth.setState({ playerId: null, email: null, role: 'player', handle: null, authError: null })
})

describe('auth page redesign', () => {
  it('keeps the responsive two-column layout and constrains the card to a token surface', () => {
    const { container } = renderAuth()

    const layout = container.querySelector('section') as HTMLElement
    expect(layout).toHaveClass('mx-auto', 'grid', 'max-w-7xl', 'lg:grid-cols-2')

    const panel = card()
    expect(panel).not.toBeNull()
    expect(panel).toHaveClass('mx-auto', 'w-full', 'max-w-md')
    expect(panel).toHaveClass('bg-panel', 'border-line', 'rounded-r5')
    expect(panel.className).not.toMatch(/blur|glass|gradient|obsidian/i)
    expect(container.innerHTML).not.toMatch(/obsidian|glass|blur|gradient/i)
  })

  it('uses the typographic scale and muted supporting copy without an all-caps eyebrow', () => {
    renderAuth()

    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading).toHaveClass('font-display', 'text-2xl', 'text-text')
    expect(heading).toHaveTextContent('Sign in to your workspace')

    const supporting = screen.getByText('Use your registered credentials to continue.')
    expect(supporting).toHaveClass('text-muted', 'max-w-md')

    const hero = screen.getByRole('heading', { level: 2 })
    expect(hero).toHaveClass('font-display', 'text-4xl', 'text-text')
    expect(screen.getByText(/Use your account to register/)).toHaveClass('text-muted', 'max-w-md')

    expect(authSource).not.toMatch(/eyebrow|uppercase/i)
  })

  it('restyles inputs and buttons with r4 and keeps the email action secondary', () => {
    renderAuth()

    for (const placeholder of ['you@example.com', 'At least 6 characters']) {
      const input = screen.getByPlaceholderText(placeholder)
      expect(input).toHaveClass('rounded-r4', 'border-line')
    }

    const submit = within(authForm()).getByRole('button', { name: 'Sign in' })
    expect(submit).toHaveClass('rounded-r4', 'bg-surface-raised', 'border-line')
    expect(submit.className).not.toMatch(/bg-accent|btn-aurora/)

    const google = screen.getByRole('button', { name: 'Sign in with Google' })
    expect(google).toHaveClass('rounded-r4', 'bg-accent')
  })

  it('keeps primary/secondary naming when switching to sign up in Supabase mode', () => {
    mode.isSupabaseMode = true
    renderAuth()

    const google = screen.getByRole('button', { name: 'Sign in with Google' })
    expect(google).toBeEnabled()
    expect(google).toHaveAttribute('data-auth-method', 'google')
    expect(google).toHaveClass('bg-accent')

    const submit = within(authForm()).getByRole('button', { name: 'Sign in' })
    expect(submit.className).not.toMatch(/bg-accent|btn-aurora/)

    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(within(authForm()).getByRole('button', { name: 'Create account' })).toHaveClass('rounded-r4')
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toHaveClass('bg-accent')
  })

  it('keeps the mode tabs neutral so the only accent action is Google', () => {
    renderAuth()

    const tabs = document.querySelector('[data-auth-mode-tabs]') as HTMLElement
    expect(tabs).not.toBeNull()
    const active = within(tabs).getByRole('button', { name: 'Sign in' })
    const inactive = within(tabs).getByRole('button', { name: 'Create account' })

    expect(active).toHaveAttribute('aria-pressed', 'true')
    expect(inactive).toHaveAttribute('aria-pressed', 'false')
    expect(tabs.className).not.toMatch(/bg-accent|btn-aurora/)
    expect(active.className).not.toMatch(/bg-accent|btn-aurora/)
    expect(inactive.className).not.toMatch(/bg-accent|btn-aurora/)
    expect(active).toHaveClass('text-text', 'rounded-r4')
    expect(inactive).toHaveClass('text-muted', 'rounded-r4')
  })

  it('keeps every control in the card focusable with a token focus ring', () => {
    renderAuth()

    const focusables = card().querySelectorAll('button:not([disabled]), input:not([disabled]), a[href]')
    expect(focusables.length).toBeGreaterThan(0)
    for (const element of focusables) {
      const focusable = element as HTMLElement
      expect(focusable.tabIndex, `${element.textContent || element.getAttribute('placeholder')} must be focusable`).toBeGreaterThanOrEqual(0)
    }

    for (const button of card().querySelectorAll('button')) {
      expect(button).toHaveClass('focus-visible:ring-2', 'focus-visible:ring-accent')
    }
  })

  it('disables Google sign-in in local mode and preserves the help copy and error tokens', () => {
    renderAuth()

    const google = screen.getByRole('button', { name: 'Sign in with Google' })
    expect(google).toBeDisabled()
    expect(google).toHaveAttribute('data-auth-method', 'google')
    expect(google).toHaveAttribute('aria-describedby', 'google-signin-help')
    expect(screen.getByText(/Google sign-in requires Supabase mode/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /learn more/i })).toHaveAttribute('href', '/help')

    const submit = within(authForm()).getByRole('button', { name: 'Sign in' })
    expect(submit).toBeEnabled()
    expect(submit.className).not.toMatch(/bg-accent|btn-aurora/)

    expect(authSource).toContain('border-danger/40')
    expect(authSource).toContain('bg-danger/10')
  })

  it('contains no legacy obsidian, glass, blur or gradient literals', () => {
    expect(authSource).not.toMatch(/obsidian|glass|backdrop-blur|blur-|bg-gradient|gradient-/i)
    expect(authSource).toMatch(/rounded-r5/)
    expect(authSource).toMatch(/rounded-r4/)
    expect(authSource).toMatch(/max-w-md/)
  })
})
