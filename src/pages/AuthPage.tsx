import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ClipboardList, LockKeyhole, Mail, ShieldCheck, UserRound } from 'lucide-react'
import { isSupabaseMode } from '@/data'
import { useAuth } from '@/store/useAuth'
import { Button, Panel, StatusChip } from '@/components/ui/primitives'
import { PageTransition, Reveal } from '@/components/motion/Motion'

/** Only a single-slash absolute path may be used as a post-auth destination. */
function safeDestination(from: unknown): string {
  if (typeof from !== 'string' || !/^\/(?![\/\\])/.test(from)) return '/dashboard'
  return from
}

export function AuthPage() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [handle, setHandle] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const signIn = useAuth((state) => state.signIn)
  const signInWithGoogle = useAuth((state) => state.signInWithGoogle)
  const signUp = useAuth((state) => state.signUp)
  const destination = safeDestination((location.state as { from?: string } | null)?.from)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Enter a valid email address.')
    if (password.length < 6) return setError('Password must be at least 6 characters.')
    if (mode === 'signup' && handle.trim().length < 3) return setError('Choose a handle of at least 3 characters.')

    try {
      if (mode === 'signup') {
        const result = await signUp(email, password, handle.trim())
        if (result === 'confirm-email') {
          setNotice('Account created. Check your email to confirm your address, then sign in.')
          return
        }
      } else {
        await signIn(email, password)
      }
      navigate(destination)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to sign in. Please try again.')
    }
  }

  const startGoogleSignIn = async () => {
    setError('')
    setNotice('')
    try {
      await signInWithGoogle()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to sign in with Google. Please try again.')
    }
  }

  return (
    <PageTransition>
      <section className="mx-auto grid min-h-[calc(100vh-8rem)] max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-8">
        <Reveal className="min-w-0">
          <StatusChip>Competition workspace</StatusChip>
          <h2 className="mt-5 font-display text-4xl font-semibold leading-tight tracking-tight text-text">
            One profile for every event.
          </h2>
          <p className="mt-5 max-w-md text-sm leading-relaxed text-muted">
            Use your account to register, check in, submit results and keep one verified record across every title.
          </p>
          <div className="mt-10 space-y-3">
            {[
              {
                icon: ClipboardList,
                title: 'Registration and check-in',
                text: 'Your event state stays attached to your player profile.',
              },
              {
                icon: ShieldCheck,
                title: 'Verified results',
                text: 'Submitted scores enter the standings after review.',
              },
            ].map((item) => (
              <Panel key={item.title} tight className="flex items-start gap-4 rounded-r4 bg-surface">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-r4 border border-line bg-surface-raised text-muted">
                  <item.icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-text">{item.title}</span>
                  <span className="mt-0.5 block text-xs text-muted">{item.text}</span>
                </span>
              </Panel>
            ))}
          </div>
        </Reveal>

        <Panel data-auth-card className="mx-auto w-full max-w-md rounded-r5 border-line bg-panel p-7 sm:p-9">
          <div data-auth-mode-tabs className="mb-7 grid grid-cols-2 rounded-r4 border border-line bg-surface p-1">
            {(['signin', 'signup'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => { setMode(option); setError(''); setNotice('') }}
                aria-pressed={mode === option}
                className={`rounded-r4 px-3 py-2 text-sm font-semibold transition focus-visible:ring-2 focus-visible:ring-accent ${mode === option ? 'bg-surface-raised text-text' : 'text-muted hover:text-text'}`}
              >
                {option === 'signin' ? 'Sign in' : 'Create account'}
              </button>
            ))}
          </div>

          <h1 className="font-display text-2xl font-semibold text-text">
            {mode === 'signin' ? 'Sign in to your workspace' : 'Create your player profile'}
          </h1>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">
            {mode === 'signin' ? 'Use your registered credentials to continue.' : 'Create a free profile to enter competitions.'}
          </p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            {mode === 'signup' && (
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-text">Player handle</span>
                <div className="relative">
                  <UserRound className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                  <input className="field rounded-r4 border-line bg-surface pl-10" placeholder="e.g. KampalaKid" value={handle} onChange={(event) => setHandle(event.target.value)} />
                </div>
              </label>
            )}
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-text">Email address</span>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input type="email" className="field rounded-r4 border-line bg-surface pl-10" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} />
              </div>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-text">Password</span>
              <div className="relative">
                <LockKeyhole className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input type="password" className="field rounded-r4 border-line bg-surface pl-10" placeholder="At least 6 characters" value={password} onChange={(event) => setPassword(event.target.value)} />
              </div>
            </label>

            <div aria-live="polite" className="space-y-2">
              {error && <p className="rounded-r4 border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>}
              {notice && <p className="rounded-r4 border border-info/40 bg-info/10 px-3 py-2 text-xs text-info">{notice}</p>}
            </div>

            <Button
              type="submit"
              variant="secondary"
              size="lg"
              className="w-full rounded-r4 focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
            >
              {mode === 'signin' ? 'Sign in' : 'Create account'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>

          <div className="mt-5">
            <Button
              type="button"
              variant="primary"
              data-auth-method="google"
              className="w-full rounded-r4 bg-accent text-text focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
              disabled={!isSupabaseMode}
              aria-describedby={isSupabaseMode ? undefined : 'google-signin-help'}
              onClick={() => { void startGoogleSignIn() }}
            >
              Sign in with Google
            </Button>
            {!isSupabaseMode && (
              <p id="google-signin-help" className="mt-2 text-[11px] leading-relaxed text-muted">
                Google sign-in requires Supabase mode.{' '}
                <Link to="/help" className="text-text underline underline-offset-4 hover:underline">Learn more</Link>
              </p>
            )}
          </div>

          <div className="mt-6 rounded-r4 border border-line bg-surface p-4">
            <p className="text-xs font-semibold text-text">
              {isSupabaseMode ? 'Server-backed workspace' : 'Local workspace'}
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              {isSupabaseMode
                ? 'Use your registered account. Operations access is assigned by an administrator on the server.'
                : 'This browser stores your session and competition records. Use any valid email and a password of at least 6 characters. Signing out resets operations access to player access.'}
            </p>
          </div>

          <Link to="/" className="mt-5 flex items-center justify-center gap-1.5 text-center text-xs text-muted hover:text-text">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to home
          </Link>
        </Panel>
      </section>
    </PageTransition>
  )
}
