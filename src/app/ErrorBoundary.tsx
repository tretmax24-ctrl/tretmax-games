import { Component, type ErrorInfo, type ReactNode } from 'react'

interface ErrorBoundaryProps {
  children: ReactNode
  /* Optional seam for tests: jsdom cannot stub window.location.reload. */
  onRetry?: () => void
}

interface ErrorBoundaryState {
  error: Error | null
}

/* Contains render and lazy-chunk failures so a bad screen cannot blank the
   whole app. The fallback mirrors the configuration-error card in App.tsx. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application error boundary caught a render error', error, info)
  }

  private handleRetry = () => {
    this.setState({ error: null })
    if (this.props.onRetry) this.props.onRetry()
    else window.location.reload()
  }

  render() {
    const { error } = this.state
    if (error) {
      return (
        <main className="mx-auto flex min-h-screen max-w-xl items-center px-6" role="alert">
          <div className="surface w-full p-8">
            <h1 className="font-display text-2xl font-semibold text-text">Something went wrong</h1>
            {error.message && (
              <p className="mt-3 text-sm leading-relaxed text-muted">{error.message}</p>
            )}
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Reload to try loading the app again.
            </p>
            <button type="button" className="btn btn-aurora mt-6" onClick={this.handleRetry}>
              Try again
            </button>
          </div>
        </main>
      )
    }
    return this.props.children
  }
}
