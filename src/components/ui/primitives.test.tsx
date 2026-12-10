import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Badge, Button, EmptyState, ErrorState, StatTile } from './primitives'

describe('Button', () => {
  it('renders an accessible label and handles clicks', () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Join event</Button>)
    const button = screen.getByRole('button', { name: 'Join event' })
    button.click()
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('blocks interaction when disabled or loading', () => {
    const onClick = vi.fn()
    const { rerender } = render(<Button onClick={onClick} disabled>Join event</Button>)
    expect(screen.getByRole('button')).toBeDisabled()
    rerender(<Button onClick={onClick} loading>Join event</Button>)
    expect(screen.getByRole('button')).toBeDisabled()
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('Badge', () => {
  it('renders its text and optional dot', () => {
    render(<Badge tone="volt" dot>Live</Badge>)
    expect(screen.getByText('Live')).toBeInTheDocument()
  })
})

describe('EmptyState', () => {
  it('shows title, description and action', () => {
    render(<EmptyState title="No teams yet" description="Create one to get started." action={<button>Create</button>} />)
    expect(screen.getByText('No teams yet')).toBeInTheDocument()
    expect(screen.getByText('Create one to get started.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create' })).toBeInTheDocument()
  })
})

describe('ErrorState', () => {
  it('shows the error message and retry action', () => {
    const onRetry = vi.fn()
    render(<ErrorState message="Could not load events." onRetry={onRetry} />)
    expect(screen.getByText('Could not load events.')).toBeInTheDocument()
    screen.getByRole('button', { name: 'Try again' }).click()
    expect(onRetry).toHaveBeenCalledOnce()
  })
})

describe('StatTile', () => {
  it('renders the label and value', () => {
    render(<StatTile label="Win rate" value="67%" />)
    expect(screen.getByText('Win rate')).toBeInTheDocument()
    expect(screen.getByText('67%')).toBeInTheDocument()
  })
})
