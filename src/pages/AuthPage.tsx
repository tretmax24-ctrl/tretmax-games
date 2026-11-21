import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Check, Gamepad2, LockKeyhole, Mail, Shield, ShieldCheck, Sparkles, UserRound } from 'lucide-react'
import { isSupabaseMode } from '@/data'
import { useAuth } from '@/store/useAuth'
import { Button } from '@/components/ui/primitives'
import { PageTransition } from '@/components/motion/Motion'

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
  const signUp = useAuth((state) => state.signUp)
  const signInAsDemoAdmin = useAuth((state) => state.signInAsDemoAdmin)
  const destination = (location.state as { from?: string } | null)?.from ?? '/dashboard'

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

  return (
    <PageTransition>
      <section className="relative mx-auto grid min-h-[calc(100vh-8rem)] max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-8">
        {/* Left — pitch */}
        <div className="hidden lg:block">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-volt/30 bg-volt/10 px-3 py-1.5 text-xs font-semibold text-volt">
              <Sparkles className="h-3.5 w-3.5" />
              Your competitive identity
            </div>
            <h2 className="font-display text-5xl font-bold leading-tight tracking-tight text-white">
              One profile.
              <br />
              <span className="gradient-text">Every arena.</span>
            </h2>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-white/50">
              Link your game IDs, track your stats, enter tournaments and build a legacy that carries across every title you play.
            </p>
            <div className="mt-10 space-y-4">
              {[
                { icon: Gamepad2, title: 'Game-specific identities', text: 'One handle, all your player IDs in one place.' },
                { icon: ShieldCheck, title: 'Transparent rankings', text: 'Rank points earned through real competition.' },
                { icon: Sparkles, title: 'Achievements that last', text: 'Collect milestones across the whole platform.' },
              ].map((item) => (
                <div key={item.title} className="flex items-start gap-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/5 text-volt"><item.icon className="h-4 w-4" /></span>
                  <div>
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    <p className="mt-0.5 text-xs text-white/45">{item.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right — form */}
        <div className="glass-gradient gradient-border-soft holo relative mx-auto w-full max-w-md overflow-hidden p-7 shadow-panel sm:p-9">
          <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-violet/20 blur-[80px]" />
          <div className="absolute -bottom-20 -left-16 h-48 w-48 rounded-full bg-volt/10 blur-[80px]" />
          <div className="relative">
            <div className="mb-7 flex rounded-xl border border-white/10 bg-white/5 p-1">
              {(['signin', 'signup'] as const).map((option) => (
                <button
                  key={option}
                  onClick={() => { setMode(option); setError('') }}
                  className={`flex-1 rounded-lg py-2.5 text-xs font-semibold transition ${mode === option ? 'bg-[var(--aurora)] text-ink-950' : 'text-white/50 hover:text-white'}`}
                >
                  {option === 'signin' ? 'Sign in' : 'Create account'}
                </button>
              ))}
            </div>

            <h1 className="font-display text-2xl font-bold text-white">
              {mode === 'signin' ? 'Welcome back' : 'Join the arena'}
            </h1>
            <p className="mt-1.5 text-xs text-white/45">
              {mode === 'signin' ? 'Sign in to pick up where you left off.' : 'Create your free competitive profile.'}
            </p>

            <form onSubmit={submit} className="mt-7 space-y-4">
              {mode === 'signup' && (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-white/60">Player handle</span>
                  <div className="relative">
                    <UserRound className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
                    <input className="field pl-10" placeholder="e.g. KampalaKid" value={handle} onChange={(event) => setHandle(event.target.value)} />
                  </div>
                </label>
              )}
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-white/60">Email address</span>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
                  <input type="email" className="field pl-10" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} />
                </div>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-white/60">Password</span>
                <div className="relative">
                  <LockKeyhole className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
                  <input type="password" className="field pl-10" placeholder="At least 6 characters" value={password} onChange={(event) => setPassword(event.target.value)} />
                </div>
              </label>

              {error && <p className="rounded-lg border border-ember/30 bg-ember/10 px-3 py-2 text-xs text-ember">{error}</p>}
              {notice && <p className="rounded-lg border border-aqua/30 bg-aqua/10 px-3 py-2 text-xs text-aqua">{notice}</p>}

              <Button type="submit" size="lg" className="w-full">
                {mode === 'signin' ? 'Sign in' : 'Create account'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            <div className="mt-6 rounded-xl border border-aqua/20 bg-aqua/[0.06] p-4">
              {isSupabaseMode ? (
                <>
                  <p className="flex items-center gap-2 text-xs font-semibold text-aqua"><Shield className="h-3.5 w-3.5" /> Supabase demo account</p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-white/45">
                    Sign in with <span className="font-mono text-white/70">demo@tretmax.local</span> / <span className="font-mono text-white/70">DemoPass123!</span> to explore the seeded sample data. Admin access comes from the server, not this page.
                  </p>
                </>
              ) : (
                <>
                  <p className="flex items-center gap-2 text-xs font-semibold text-aqua"><Check className="h-3.5 w-3.5" /> Demo authentication</p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-white/45">
                    Any valid email and 6+ character password works. No data is sent anywhere — the session is stored locally in your browser.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      void signInAsDemoAdmin()
                        .then(() => navigate('/admin/overview'))
                        .catch((caught: unknown) => {
                          setError(caught instanceof Error ? caught.message : 'Could not open the demo command center.')
                        })
                    }}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-violet/30 bg-violet/10 px-3 py-2 text-[11px] font-semibold text-violet transition hover:bg-violet/20"
                  >
                    <Shield className="h-3.5 w-3.5" /> Explore demo command center
                  </button>
                </>
              )}
            </div>

            <p className="mt-5 text-center text-[11px] leading-relaxed text-white/35">
              By continuing you agree to the platform's fair-play and community terms.
            </p>
            <Link to="/" className="mt-3 block text-center text-xs text-white/50 hover:text-volt">← Back to home</Link>
          </div>
        </div>
      </section>
    </PageTransition>
  )
}
