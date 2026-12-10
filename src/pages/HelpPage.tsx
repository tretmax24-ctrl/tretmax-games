import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Mail } from 'lucide-react'
import { isSupabaseMode } from '@/data'
import { PageHeader, Panel, StatusChip } from '@/components/ui/primitives'

const OWNER_RECOVERY_SNIPPET =
  `To restore an owner session for local testing, set localStorage['tretmax:auth:v1'] to {"playerId":"p_you","email":"you@example.com","role":"owner","handle":"Operator"} and reload.`
const LOCAL_ADMIN_ACCESS_ANSWER =
  'The Admin dashboard is at /admin/overview. Local workspace admin access requires an admin/owner session role or a staff assignment, but signing out resets the session role to player. ' +
  `${OWNER_RECOVERY_SNIPPET} Supabase roles are server-assigned; there is no in-app promotion.`
const SUPABASE_ADMIN_ACCESS_ANSWER =
  'The Admin dashboard is at /admin/overview. Supabase roles are server-assigned; there is no in-app promotion.'
const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-canvas'
const quickLinkClass =
  `inline-flex items-center rounded-r4 border border-line bg-elevated px-3 py-2 text-xs font-semibold text-text transition-opacity hover:opacity-90 ${FOCUS_RING}`

export interface HelpEntry {
  question: string
  answer: string
}

export interface HelpTopic {
  title: string
  entries: HelpEntry[]
}

export const helpTopics: HelpTopic[] = [
  {
    title: 'Getting started',
    entries: [
      {
        question: 'What can I do before signing in?',
        answer:
          'Anyone can browse games, tournaments and this help centre. Sign in to register, check in, manage a team or edit your profile.',
      },
      {
        question: 'Where are rooms, join links and team chat?',
        answer:
          'Room IDs, join windows and copyable join links appear on a tournament overview once an organiser publishes them; watch the tournament brief for official room details. Lobby passwords are held by the organiser — use the official channel. Captain-to-member chat is not available yet, so coordinate through an external channel.',
      },
    ],
  },
  {
    title: 'Teams',
    entries: [
      {
        question: 'How do I join or create a team?',
        answer:
          'Create a team at /teams. A captain can invite players by handle, and the invited player accepts the invitation to join the roster.',
      },
      {
        question: 'What can a captain manage?',
        answer: 'The captain can remove members and transfer captaincy from the team roster.',
      },
    ],
  },
  {
    title: 'Tournaments & check-in',
    entries: [
      {
        question: 'Where do I register and check in?',
        answer:
          'Registration and check-in happen on the tournament detail page. Register for the event, then use Check in now when check-in opens.',
      },
      {
        question: 'Can an admin confirm my check-in?',
        answer:
          'A check-in confirmation appears once your check-in is recorded. An admin override also exists for cases where a participant needs help checking in.',
      },
    ],
  },
  {
    title: 'Results & disputes',
    entries: [
      {
        question: 'When does a submitted result count?',
        answer:
          'Results need referee approval before they are final. Evidence is text-only in this release, so add the relevant details in the evidence note.',
      },
      {
        question: 'How are disputes resolved?',
        answer:
          'Staff review disputes and record resolution notes on the outcome. Evidence is text-only in this release.',
      },
    ],
  },
  {
    title: 'Account & profile',
    entries: [
      {
        question: 'How do I change my profile picture?',
        answer:
          'Profile pictures are cropped locally in your browser before they are saved. They stay on the device and are not uploaded.',
      },
      {
        question: 'Where do I manage my account and data?',
        answer:
          'Account settings at /settings covers profile privacy, a text-reference verification request, and data export or delete. In the local workspace no password is stored; in Supabase mode you can change credentials and sign out other devices. Deletion is a soft delete that anonymises the player row while retaining the auth user.',
      },
      {
        question: 'Where do I see my alerts?',
        answer: 'Open the bell menu in the header, or the Notifications page, to read and clear your alerts.',
      },
    ],
  },
  {
    title: 'Operations access',
    entries: [
      {
        question: 'How do I get access to the Admin dashboard?',
        answer: LOCAL_ADMIN_ACCESS_ANSWER,
      },
    ],
  },
]

export function HelpPage() {
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  const topics = isSupabaseMode
    ? helpTopics.map((topic) => topic.title === 'Operations access'
      ? {
          ...topic,
          entries: topic.entries.map((entry) => ({ ...entry, answer: SUPABASE_ADMIN_ACCESS_ANSWER })),
        }
      : topic)
    : helpTopics
  const visibleTopics = topics
    .map((topic) => ({
      ...topic,
      entries: topic.entries.filter((entry) =>
        `${entry.question} ${entry.answer}`.toLowerCase().includes(needle),
      ),
    }))
    .filter((topic) => topic.entries.length > 0)

  return (
    <div data-help-centre>
      <section className="border-b border-line bg-surface" aria-labelledby="help-title">
        <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
          <PageHeader
            title={<span id="help-title">Help centre</span>}
            description="Answers to the questions players ask most, from team access to results and check-in."
            badge={<StatusChip tone="accent" dot>Public guide</StatusChip>}
            action={
              <div className="w-full sm:w-72">
                <label htmlFor="help-search" className="mb-2 block text-xs font-medium text-muted">
                  Search help answers
                </label>
                <input
                  id="help-search"
                  type="search"
                  className={`field rounded-r4 border-line bg-elevated text-text ${FOCUS_RING}`}
                  placeholder="Question or answer text"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
            }
          />
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8" aria-label="Help topics">
        {visibleTopics.length === 0 && (
          <Panel className="rounded-r5 border-line bg-panel p-8 text-center shadow-panel" role="status">
            <p className="font-display text-base font-semibold text-text">No matching answers</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">Try another search term, or contact support below.</p>
          </Panel>
        )}
        <Panel className="rounded-r5 border-line bg-panel p-5 shadow-panel" data-help-quick-links>
          <h2 className="font-display text-base font-semibold text-text">Quick links</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to="/help#help-topic-tournaments-check-in" className={quickLinkClass}>Tournament check-in help</Link>
            <Link to="/wallet" className={quickLinkClass}>Wallet</Link>
            <Link to="/admin/overview" className={quickLinkClass}>Admin dashboard</Link>
          </div>
          <p className="mt-4 text-[11px] text-muted" data-help-last-updated>Last updated November 2026</p>
        </Panel>
        <div className="space-y-6">
          {visibleTopics.map((topic) => (
            <section key={topic.title} aria-labelledby={`help-topic-${topic.title.replace(/\W+/g, '-').toLowerCase()}`} data-help-topic={topic.title}>
              <div className="mb-3 flex items-baseline justify-between gap-4 border-b border-line pb-2">
                <h2 id={`help-topic-${topic.title.replace(/\W+/g, '-').toLowerCase()}`} className="font-display text-lg font-semibold text-text">
                  {topic.title}
                </h2>
                <span className="numeric text-xs text-muted">
                  {String(topic.entries.length).padStart(2, '0')}
                </span>
              </div>
              <Panel className="rounded-r5 border-line bg-panel shadow-panel">
                <ul className="divide-y divide-line">
                  {topic.entries.map((entry) => (
                    <li key={entry.question}>
                      <details data-faq-entry className="group">
                        <summary className={`flex cursor-pointer list-none items-center justify-between gap-4 rounded-r4 px-5 py-4 text-sm font-semibold text-text [&::-webkit-details-marker]:hidden ${FOCUS_RING}`}>
                          <span>{entry.question}</span>
                          <span aria-hidden="true" className="numeric shrink-0 text-accent group-open:hidden">+</span>
                          <span aria-hidden="true" className="numeric hidden shrink-0 text-accent group-open:inline">−</span>
                        </summary>
                        <p className="max-w-2xl border-t border-line px-5 py-4 text-sm leading-relaxed text-muted">{entry.answer}</p>
                      </details>
                    </li>
                  ))}
                </ul>
              </Panel>
            </section>
          ))}
        </div>

        <Panel
          className="mt-8 flex flex-col gap-4 rounded-r5 border-line bg-panel p-5 shadow-panel sm:flex-row sm:items-center sm:justify-between"
          data-support-panel
        >
          <div>
            <h2 className="font-display text-base font-semibold text-text">Contact support</h2>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">
              Email us with your handle, the tournament name and a short description of the problem. There is no in-app ticket system in this release, so replies come by email.
            </p>
          </div>
          <a
            href="mailto:support@tretmax.games"
            className={`inline-flex shrink-0 items-center gap-2 rounded-r4 border border-accent bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90 ${FOCUS_RING}`}
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            Email support
          </a>
        </Panel>
      </section>
    </div>
  )
}
