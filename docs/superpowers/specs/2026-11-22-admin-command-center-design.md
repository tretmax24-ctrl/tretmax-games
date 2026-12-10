# Crystal Ops — Admin command center design

Date: 2026-11-22
Status: approved by standing owner instruction (“don’t ask again — do as you will and complete”)

## Intent

The current `/admin/*` area is functionally complete but visually reads like a settings screen: two rows of flat stat tiles, one small area chart, and loose stacks of cards. The owner asked for an admin dashboard that feels like a real operations product — denser, more credible graphics, and genuinely useful analytical charts.

This redesign turns the admin area into **Crystal Ops**, an esports operations command center that belongs to the same Crystal Broadcast world as the public site: obsidian glass, ice and champagne instrumentation, hairline borders, and restrained transform-only motion.

## Goals

- Make `/admin/overview` feel like an operations cockpit at a glance: what is happening, where attention is needed, and what the numbers are doing over time.
- Add multiple coordinated, readable analytical views: trend series, category mix, conversion funnel, workload/SLA signals, and queue triage.
- Keep every existing admin workflow, mutation, route, and data seam intact.
- Derive every number from data the app already queries. No invented headline metrics.
- Improve the visual and information design of the other admin screens without changing what their controls do.

## Non-goals

- No new route, product, or separate analytics application.
- No new runtime dependency. Recharts 2, React Query, lucide-react, and existing Tailwind tokens are enough.
- No Supabase schema, row, seed, migration, fixture, repository-interface, or RLS change.
- No payments, wallets, ledgers, transaction tables, player-facing standings publication, or admin workflow change.
- No in-app motion opt-in. OS `prefers-reduced-motion` remains the only fallback.

## Anti-goals (what would make this fail)

- A cosmetic palette swap over the same low-density layout.
- A grid of identical rounded cards with one generic big number each.
- Charts that decorate rather than explain: unlabeled series, fake ranges, or numbers disconnected from repository data.
- Animating layout properties or using `transition-all`; all continuous/keyframe motion must stay on `transform` and `opacity`.
- Breaking the existing tests, routes, mock-mode default, or audit/moderation semantics.

## Constraints

- Mock mode stays the default; Supabase stays opt-in and untouched.
- Existing routes stay: `/admin`, `/admin/overview`, `/admin/tournaments`, `/admin/registrations`, `/admin/results`, `/admin/disputes`, `/admin/audit`.
- Existing `queryKeys`, `repository` methods, fixtures, and `AdminMetrics`/`AdminTrendPoint` types stay as they are.
- All commits are local. No push and no PR.
- Web Interface Guidelines apply: visible focus, labelled controls, `aria-hidden` decorative icons, accessible chart summaries, empty/loading states, tabular numerals, reduced motion.
- Visual baselines are platform-specific `-win32.png` and must be regenerated in mock mode after the redesign.

## Approaches considered

1. **Reskin the current page.** Fastest and lowest risk, but keeps the same weak hierarchy and one-token analytics. It does not answer the request.
2. **Build a separate analytics surface/new route.** More room for charts, but splits operations from the queues where action happens, adds route/state complexity, and conflicts with the “preserve routes” constraint.
3. **Rebuild the admin area in place as a command center.** Chosen. Keep the six existing tabs and all mutations, but replace the shell and Overview composition, add derived analytics selectors, and bring the remaining screens into the same visual system.

## Chosen design

### Layout

Desktop uses a 12-column canvas with a fixed 224 px left rail plus a top command bar. The rail holds the six existing navigation links (same labels and absolute `/admin/<tab>` hrefs); the command bar holds the page title, mode badge, refreshed-at signal, and the existing “Back to player view” action. On mobile the rail becomes the existing horizontally scrollable tab strip, preserving semantics and link names.

ASCII sketch of Overview:

```
+------+------------------------------------------------------------------+
| RAIL | COMMAND BAR   Operations overview        [mode] [player view]    |
|      +------------------------------------------------------------------+
| Ovr  | KPI STRIP   4 compact metrics with real trend context where it exists |
| Trn  +------------------------------------------------------------------+
| Reg  | ACTIVITY PULSE (large)              | STATUS MIX (donut)         |
| Res  | registrations / submissions /       | live / registering / ...   |
| Dis  | disputes over 7 days, series toggles|                            |
| Aud  +------------------------+------------------------+----------------+
|      | GAME DISTRIBUTION  | REGISTRATION FUNNEL | REVIEW LOAD / SLA     |
|      +--------------------+----------------------+----------------------+
|      | PRIORITY QUEUE (pending results + open disputes, actionable)     |
|      +------------------------------------------------------------------+
|      | ACTIVITY STREAM (audit timeline with actor/action summary)      |
+------+------------------------------------------------------------------+
```

Panels use varied spans and weights intentionally; not every block is the same card. Champagne hairlines mark the active rail item, the top of the pulse panel, and section dividers. Ice and violet carry data series, champagne carries primary actions and positive states, coral carries risk. `--obsidian`, `--deep`, `--ice`, `--champagne`, `--platinum`, and `--violet` remain the core palette.

### Type

Keep `Space Grotesk` for headings and numerals, `Inter` for UI text. Metrics use `tabular-nums`. Section headings are sentence case. Avoid a tracked-out label above every panel; only the command-bar context and true status labels use small caps.

### The memorable element

The activity pulse is the hero: a wide, layered Recharts area/line composition with a champagne top hairline, restrained grid, custom tooltip, and a compact stat band (total, peak day, daily average) computed from the same series. Everything around it stays quieter.

### Data and derived analytics

Add a pure selector module (`src/lib/adminAnalytics.ts`) that derives, from existing query data:

- KPI values from `AdminMetrics`, with trend context only where `AdminTrendPoint` actually provides a history.
- Tournament status distribution and game distribution from `getTournaments()`.
- Registration funnel stages from tournament registration/check-in counts and result submissions.
- Review load and SLA signals from pending submissions, open disputes, and `avgReviewMinutes`.
- Priority queue items from pending submissions plus open/in-review disputes.
- Activity summaries from audit entries.

No new repository method, fixture field, or type is required. Loading and empty states remain explicit for every panel.

### Other screens

- **Tournaments:** keep create/status mutations; add status chips, clearer capacity bars, compact filters, and an event-health strip derived from the current list.
- **Registrations:** keep check-in action; add a check-in progress summary, a searchable participant table, and clearer pending/checked-in states.
- **Result review:** keep approve/reject flow; add a compact workload header, status tabs with counts, and a two-column review queue with evidence detail.
- **Disputes:** keep review/resolve/dismiss/reopen flow; add status counters, reason distribution, and a severity/status summary above the queue.
- **Activity log:** keep the timeline; add actor/action filters and a compact event-type distribution.

All filters on these screens are local UI state unless already URL-synced; no mutation behavior changes.

### Motion and accessibility

- One orchestrated page-load reveal for the rail and top-level panels using transform/opacity only; Recharts animation disabled under reduced motion.
- No `transition-all`, `transition: all`, `background-position`, or animated `top`/`left`/`width`/`height`.
- Chart wrappers expose an accessible name and a short text summary; legends/toggles are buttons with `aria-pressed`; decorative icons are `aria-hidden`.
- Tables have captions or `aria-label`, sortable/filterable controls have labels, focus rings remain visible on every interactive element.

## Resolved definition gaps

These are the controller's calls, made because the owner opted out of further questions. They are binding on the plan.

1. **KPI strip:** the four metrics are registered players, active tournaments, pending results, and open disputes. Their supporting lines are plain-language definitions, not fake deltas. The other four `AdminMetrics` fields live in the review-load panel and command-bar context. Trend context appears only in the activity pulse, where real series exist.
2. **Registration funnel:** catalogue-level player flow — unique registered player IDs across tournaments → unique checked-in player IDs → result submissions → approved submissions. No event-count funnel.
3. **Review load and SLA:** show pending results, open disputes, average review minutes, and dispute resolution rate exactly as supplied by `AdminMetrics`. No invented aging or compliance score.
4. **Priority queue:** pending result submissions plus disputes with status `open` or `in-review`. Order disputes first, then by timestamp descending. Each row shows kind, title, status, timestamp, and a link to the owning admin screen.
5. **Command bar:** the ember `modeNote` badge is the mode badge; the violet “Command center” badge stays as context above the title. “Refreshed at” is the `dataUpdatedAt` timestamp of the admin metrics query, formatted with `formatDateTime`; before data arrives it reads “Waiting for data”.
6. **Disputes:** there is no severity field in `Dispute`, so the summary uses status buckets — open → “Needs triage”, in-review → “In review”, resolved/dismissed → “Closed”. Reason distribution counts raw `reason` strings, sorted by count descending.
7. **Tournaments:** event-health strip shows total events, live events, events at 80%+ capacity, and total registrations — all derived from the current list without date-dependent logic. Compact filters are status and game only, in local state.
8. **Results:** workload header shows pending count, average review minutes, and resolution rate. The review queue splits into evidence/details on the left and review note plus approve/reject on the right at desktop widths, stacking on mobile.
9. **Registrations:** the participant search matches handle, player ID, or city; the field sits in the participant panel header and is labelled “Search participants”.
10. **Visual baselines:** yes — add `/admin/overview` to `e2e/visual.spec.ts` and generate new `-win32.png` baselines in mock mode.
11. **Mobile:** the command bar sits below the horizontal tab strip; panels stack in a single column in the same order as the desktop grid, with the pulse first and the priority queue above the activity stream.

## Builder choices left open

- Exact panel ordering inside the non-hero parts of the Overview grid may be adjusted for responsive flow as long as the pulse remains first and the priority queue stays above the activity stream.
- Chart tooltip markup and gradient ids are implementation details.
- Whether to factor screens into the listed files is fixed by the plan; internal component decomposition inside each screen file remains the implementer's call.
