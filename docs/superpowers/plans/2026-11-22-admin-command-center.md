# Crystal Ops Admin Command Center Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the existing `/admin/*` area into a dense, credible operations command center with derived analytics, richer charts, and polished workflows, without changing data seams or routes.

**Architecture:** Keep `AdminPage` as the route shell, extract each admin screen into a focused file under `src/pages/admin/`, add shared admin primitives and pure analytics selectors, and compose Recharts panels from data the app already queries. The existing mock/Supabase repository interface, fixtures, types, mutations, and routes remain untouched.

**Tech Stack:** React 18, TypeScript, React Query 5, Recharts 2, lucide-react, Tailwind 3 with existing Crystal Broadcast tokens, Vitest + Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-22-admin-command-center-design.md`

## Global Constraints

- Mock mode remains the default; Supabase remains opt-in and untouched.
- Do not change Supabase schema, rows, seed files, migrations, RLS, repository interface, fixtures, or player/admin workflow semantics.
- No new runtime dependencies.
- Preserve routes: `/admin`, `/admin/overview`, `/admin/tournaments`, `/admin/registrations`, `/admin/results`, `/admin/disputes`, `/admin/audit`.
- Preserve all existing navigation link labels and hrefs; `admin-routing.test.tsx` must keep passing.
- Continuous/keyframe animation uses `transform` and `opacity` only. Never use `transition: all`, `transition-all`, `background-position`, or animate `top`, `left`, `width`, `height`.
- OS `prefers-reduced-motion` is the only motion fallback. Recharts series animation must be off when it is set.
- Decorative icons use `aria-hidden="true"`; controls keep accessible names and visible `:focus-visible` states.
- All commits are local. No push and no PR.
- E2E and visual commands use `VITE_DATA_SOURCE=mock`; visual snapshots are platform-specific `-win32.png`.

## Review Focus

- **Incomplete query data while React Query is loading:** selectors must never throw and panels must show loading/empty states, not fabricated zeros presented as facts. Pin in Task 1 `deriveAdminAnalytics` tests and Task 2 `adminCommandCenter.test.tsx`.
- **Reduced motion:** chart series and page reveals must settle static under `prefers-reduced-motion: reduce`. Pin in Task 2 unit test and `e2e/design.spec.ts`.
- **Admin guard in E2E:** `/admin/overview` must be reachable in mock mode by seeding the demo-admin localStorage session. Pin in Task 2 E2E.
- **Mobile rail:** the navigation must remain usable and retain all six labelled links when the rail collapses. Pin in Task 2 E2E at the mobile project.
- **Workflow regression after the file split:** existing create/status/check-in/review/dispute mutations and empty states must still work. Pin in Tasks 3 and 4 component tests and the full suite.

---

### Task 1: Derived analytics selectors

**Files:**
- Create: `src/lib/adminAnalytics.ts`
- Create: `src/test/adminAnalytics.test.ts`

**Interfaces:**
- Consumes: `AdminMetrics`, `AdminTrendPoint`, `AuditEntry`, `Dispute`, `GameId`, `ResultSubmission`, `Tournament`, `TournamentStatus` from `@/types`.
- Produces:
  - `deriveAdminAnalytics(input: AdminAnalyticsInput): AdminAnalytics`
  - `AdminAnalyticsInput = { metrics?: AdminMetrics; trend?: AdminTrendPoint[]; tournaments?: Tournament[]; submissions?: ResultSubmission[]; disputes?: Dispute[]; audit?: AuditEntry[] }`
  - `AdminAnalytics` with fields `kpis: AdminKpi[]`, `trendSummary: TrendSummary`, `statusMix: CountDatum<TournamentStatus>[]`, `gameMix: CountDatum<GameId>[]`, `funnel: FunnelStage[]`, `reviewLoad: ReviewLoad`, `priorityQueue: PriorityItem[]`, `activitySummary: CountDatum[]`.
  - `AdminKpi = { id: 'players' | 'active-tournaments' | 'pending-results' | 'open-disputes'; label: string; value: string; detail: string; tone: 'ice' | 'champagne' | 'violet' | 'coral' }`
  - `TrendSummary = { totalRegistrations: number; totalSubmissions: number; totalDisputes: number; peakDay: string; peakRegistrations: number; averageRegistrations: number }`
  - `CountDatum<K extends string = string> = { key: K; label: string; value: number }`
  - `FunnelStage = { label: string; value: number }`
  - `ReviewLoad = { pendingResults: number; openDisputes: number; avgReviewMinutes: number; resolutionRate: number }`
  - `PriorityItem = { id: string; kind: 'result' | 'dispute'; title: string; detail: string; status: string; href: string; at: string }`

- [x] **Step 1: Write the failing selector tests**

Create `src/test/adminAnalytics.test.ts` with these cases and exact assertions:

```ts
describe('deriveAdminAnalytics', () => {
  it('returns empty, safe results when every input is absent', () => {
    const result = deriveAdminAnalytics({})
    expect(result.kpis.map((kpi) => kpi.value)).toEqual(['0', '0', '0', '0'])
    expect(result.trendSummary).toEqual({
      totalRegistrations: 0, totalSubmissions: 0, totalDisputes: 0,
      peakDay: '—', peakRegistrations: 0, averageRegistrations: 0,
    })
    expect(result.statusMix).toEqual([])
    expect(result.gameMix).toEqual([])
    expect(result.funnel).toEqual([])
    expect(result.priorityQueue).toEqual([])
    expect(result.activitySummary).toEqual([])
    expect(result.reviewLoad).toEqual({
      pendingResults: 0, openDisputes: 0, avgReviewMinutes: 0, resolutionRate: 100,
    })
  })

  it('summarises the real trend series', () => {
    const result = deriveAdminAnalytics({
      trend: [
        { day: 'Mon', registrations: 10, submissions: 2, disputes: 1 },
        { day: 'Tue', registrations: 30, submissions: 4, disputes: 0 },
      ],
    })
    expect(result.trendSummary).toEqual({
      totalRegistrations: 40, totalSubmissions: 6, totalDisputes: 1,
      peakDay: 'Tue', peakRegistrations: 30, averageRegistrations: 20,
    })
  })

  it('counts tournament status and game mix from tournaments only', () => {
    const tournaments = [tournament('a', 'codm', 'live'), tournament('b', 'codm', 'registering'), tournament('c', 'chess', 'live')]
    const result = deriveAdminAnalytics({ tournaments })
    expect(result.statusMix).toEqual([
      { key: 'live', label: 'Live', value: 2 },
      { key: 'registering', label: 'Registering', value: 1 },
    ])
    expect(result.gameMix).toEqual([
      { key: 'codm', label: 'CODM', value: 2 },
      { key: 'chess', label: 'Chess', value: 1 },
    ])
  })

  it('derives the funnel from registrations, check-ins and submissions', () => {
    const tournaments = [tournament('a', 'codm', 'live', { registered: ['p1', 'p2', 'p3'], checkedIn: ['p1', 'p2'] })]
    const submissions = [submission('rs_1', 'approved'), submission('rs_2', 'pending')]
    const result = deriveAdminAnalytics({ tournaments, submissions })
    expect(result.funnel).toEqual([
      { label: 'Registered', value: 3 },
      { label: 'Checked in', value: 2 },
      { label: 'Results submitted', value: 2 },
      { label: 'Approved', value: 1 },
    ])
  })

  it('builds a priority queue from actionable items only', () => {
    const submissions = [submission('rs_1', 'pending', '2026-11-20T17:00:00Z'), submission('rs_2', 'approved', '2026-11-20T16:00:00Z')]
    const disputes = [dispute('d_1', 'open', '2026-11-20T19:00:00Z'), dispute('d_2', 'in-review', '2026-11-20T18:00:00Z'), dispute('d_3', 'resolved', '2026-11-20T15:00:00Z')]
    const result = deriveAdminAnalytics({ submissions, disputes })
    expect(result.priorityQueue.map((item) => item.id)).toEqual(['d_1', 'd_2', 'rs_1'])
    expect(result.priorityQueue.every((item) => item.href.startsWith('/admin/'))).toBe(true)
  })

  it('summarises audit actions by label and prefers metrics when provided', () => {
    const metrics: AdminMetrics = {
      totalPlayers: 52, activeTournaments: 7, pendingResults: 4, openDisputes: 3,
      registrationsToday: 34, checkedInToday: 21, resolutionRate: 25, avgReviewMinutes: 18,
    }
    const audit = [
      auditEntry('au_1', 'Result submitted'),
      auditEntry('au_2', 'Result submitted'),
      auditEntry('au_3', 'Dispute opened'),
    ]
    const result = deriveAdminAnalytics({ metrics, audit })
    expect(result.kpis.map((kpi) => kpi.value)).toEqual(['52', '7', '4', '3'])
    expect(result.reviewLoad).toEqual({ pendingResults: 4, openDisputes: 3, avgReviewMinutes: 18, resolutionRate: 25 })
    expect(result.activitySummary).toEqual([
      { key: 'Result submitted', label: 'Result submitted', value: 2 },
      { key: 'Dispute opened', label: 'Dispute opened', value: 1 },
    ])
  })
})
```

Local fixture factories in the test must produce the smallest valid `Tournament`, `ResultSubmission`, `Dispute`, and `AuditEntry` objects; use `gameById.codm.shortName` and `gameById.chess.shortName` for game labels.

- [x] **Step 2: Run the tests to verify they fail**

Run `npm test -- src/test/adminAnalytics.test.ts`
Expected: FAIL because `src/lib/adminAnalytics.ts` does not exist.

- [x] **Step 3: Implement `deriveAdminAnalytics`**

In `src/lib/adminAnalytics.ts`, implement the exported types and function. Rules: status/game/activity counts include only items present; order status and game counts by descending value then key; order the priority queue by dispute items before result items and then by `at` descending; use `metrics` values when supplied, otherwise derive counts from arrays; never mutate inputs; use `Intl.NumberFormat('en-US')` for KPI values.

- [x] **Step 4: Run the tests to verify they pass**

Run `npm test -- src/test/adminAnalytics.test.ts`
Expected: 6 passed.

- [x] **Step 5: Commit**

```bash
git add src/lib/adminAnalytics.ts src/test/adminAnalytics.test.ts
git commit -m "feat: derive admin analytics from existing data"
```

### Task 2: Command-center shell and analytics Overview

**Files:**
- Create: `src/components/admin/AdminPrimitives.tsx`
- Create: `src/components/admin/AdminRail.tsx`
- Create: `src/components/admin/AnalyticsPanels.tsx`
- Create: `src/pages/admin/OverviewScreen.tsx`
- Modify: `src/pages/admin/AdminPage.tsx`
- Create: `src/test/adminCommandCenter.test.tsx`
- Modify: `e2e/design.spec.ts`

**Interfaces:**
- Consumes: `deriveAdminAnalytics` and all exported types from Task 1; `queryKeys.*` from `@/lib/query`; `repository` from `@/data`; `prefersReducedMotion` from `@/components/motion/Motion`; existing `Badge`, `Button`, `EmptyState`, `PageTransition`.
- Produces:
  - `adminTabs` const — moved unchanged from `AdminPage` and exported from `AdminRail.tsx`.
  - `AdminRail({ className?: string }): JSX.Element` — renders the six existing links with unchanged labels/hrefs.
  - `AdminPanel({ title, subtitle, action, children, className, span }): JSX.Element`
  - `OverviewScreen(): JSX.Element` — named export consumed by `AdminPage`; command bar shows the violet “Command center” context badge, the ember `modeNote` badge, a `[data-admin-refreshed-at]` signal derived from the admin metrics query's `dataUpdatedAt` (“Waiting for data” before load), and the unchanged “Back to player view” link.
  - DOM hooks for tests: `[data-admin-rail]`, `[data-admin-panel="pulse"]`, `[data-admin-panel="status-mix"]`, `[data-admin-panel="game-mix"]`, `[data-admin-panel="funnel"]`, `[data-admin-panel="review-load"]`, `[data-admin-panel="priority-queue"]`, `[data-admin-panel="activity-stream"]`, `[data-admin-kpi]`, `[data-admin-refreshed-at]`.
  - Chart wrappers carry `role="img"` and `aria-label` beginning `Chart:`.

- [x] **Step 1: Write the failing component test**

Create `src/test/adminCommandCenter.test.tsx` with `ResizeObserver` and `matchMedia` stubs (copy the pattern from `src/test/admin-routing.test.tsx`), render `AdminPage` inside `QueryClientProvider` + `MemoryRouter` at `/admin/overview`, and assert:

```ts
it('renders the command rail and all analytics panels', async () => {
  renderAdmin('/admin/overview')
  expect(document.querySelector('[data-admin-rail]')).toBeInTheDocument()
  for (const label of ['Overview', 'Tournaments', 'Registrations', 'Result review', 'Disputes', 'Activity log']) {
    expect(screen.getByRole('link', { name: label })).toHaveAttribute('href', `/admin/${label === 'Result review' ? 'results' : label === 'Activity log' ? 'audit' : label.toLowerCase()}`)
  }
  for (const panel of ['pulse', 'status-mix', 'game-mix', 'funnel', 'review-load', 'priority-queue', 'activity-stream']) {
    await waitFor(() => expect(document.querySelector(`[data-admin-panel="${panel}"]`)).toBeInTheDocument())
  }
})

it('names charts and exposes tabular KPI values', async () => {
  renderAdmin('/admin/overview')
  await waitFor(() => expect(document.querySelectorAll('[role="img"][aria-label^="Chart:"]').length).toBeGreaterThanOrEqual(3))
  await waitFor(() => expect(document.querySelectorAll('[data-admin-kpi]').length).toBe(4))
  expect(document.querySelector('[data-admin-kpi]')?.className).toContain('tabular-nums')
  await waitFor(() => expect(document.querySelector('[data-admin-refreshed-at]')?.textContent).toMatch(/Waiting for data|Updated/)
})

it('disables Recharts animation under reduced motion', async () => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes('prefers-reduced-motion'), media: query,
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(),
    onchange: null, dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia
  renderAdmin('/admin/overview')
  await waitFor(() => expect(document.querySelectorAll('.recharts-area').length).toBeGreaterThan(0))
  // Recharts writes no animated path when isAnimationActive is false.
  expect(document.querySelector('.recharts-area-area')?.getAttribute('d')).toBeTruthy()
})
```

Also append to `e2e/design.spec.ts`:

```ts
test.describe('Crystal Ops command center', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('tretmax:auth:v1', JSON.stringify({
        playerId: 'p_demo', email: 'admin@tretmax.local', role: 'admin', handle: 'DemoAdmin',
      }))
    })
    await page.goto('/admin/overview')
  })

  test('renders the rail and chart panels', async ({ page }) => {
    await expect(page.locator('[data-admin-rail]')).toBeVisible()
    await expect(page.locator('[data-admin-panel="pulse"]')).toBeVisible()
    await expect(page.locator('[role="img"][aria-label^="Chart:"]').first()).toBeVisible()
    await expect(page.getByRole('link', { name: 'Activity log' })).toHaveAttribute('href', '/admin/audit')
  })

  test('keeps every rail link visible on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.locator('[data-admin-rail] a')).toHaveCount(6)
    for (const href of ['overview', 'tournaments', 'registrations', 'results', 'disputes', 'audit']) {
      await expect(page.locator(`[data-admin-rail] a[href="/admin/${href}"]`)).toBeAttached()
    }
  })
})
```

- [x] **Step 2: Run the tests to verify they fail**

Run `npm test -- src/test/adminCommandCenter.test.tsx` and `VITE_DATA_SOURCE=mock npx playwright test e2e/design.spec.ts -g "Crystal Ops"`
Expected: FAIL because the shell and panels do not exist.

- [x] **Step 3: Implement the shell and Overview**

In `AdminPrimitives.tsx`, export `AdminPanel`, `DemoNote`, `ActionMessage`, and `MetricText` (a `span` with `tabular-nums`). In `AdminRail.tsx`, build the rail from the existing `adminTabs` array moved out of `AdminPage` (same labels, icons, and absolute hrefs) and add `data-admin-rail`. In `AnalyticsPanels.tsx`, export `KpiStrip`, `PulseChart`, `StatusMix`, `GameMix`, `FunnelPanel`, `ReviewLoadPanel`, `PriorityQueue`, and `ActivityStream`. Use Recharts `AreaChart`/`Line`/`PieChart`/`BarChart` only, custom tooltip chrome using `var(--deep)` and champagne hairline, `isAnimationActive={!prefersReducedMotion()}`, and transform/opacity-only reveals. In `OverviewScreen.tsx`, query the five existing admin query keys, call `deriveAdminAnalytics`, and render all panels with explicit loading skeletons and empty states. In `AdminPage.tsx`, retain the existing route table and `PageTransition`, replace the inline header/tabs with `AdminRail` plus a command bar, and render `<OverviewScreen />` for the overview route.

- [x] **Step 4: Run the tests to verify they pass**

Run `npm test -- src/test/adminCommandCenter.test.tsx`, `npm test -- src/test/admin-routing.test.tsx`, then `VITE_DATA_SOURCE=mock npx playwright test e2e/design.spec.ts -g "Crystal Ops"`, `npm run typecheck`, `npm run build`.
Expected: all green; no design-spec assertions from earlier tasks lost.

- [x] **Step 5: Commit**

```bash
git add src/components/admin/AdminPrimitives.tsx src/components/admin/AdminRail.tsx src/components/admin/AnalyticsPanels.tsx src/pages/admin/OverviewScreen.tsx src/pages/admin/AdminPage.tsx src/test/adminCommandCenter.test.tsx e2e/design.spec.ts
git commit -m "feat: build Crystal Ops command center"
```

### Task 3: Tournaments and registrations screens

**Files:**
- Create: `src/pages/admin/TournamentsScreen.tsx`
- Create: `src/pages/admin/RegistrationsScreen.tsx`
- Modify: `src/pages/admin/AdminPage.tsx`
- Create: `src/test/adminOperationsScreens.test.tsx`

**Interfaces:**
- Consumes: `AdminPanel`, `DemoNote`, `ActionMessage`, `MetricText` from Task 2; `repository`, `queryKeys`, `gameById`, `formatDateTime`, `formatNumber`.
- Produces: named exports `TournamentsScreen()` and `RegistrationsScreen()`; DOM hooks `[data-admin-screen="tournaments"]`, `[data-admin-screen="registrations"]`, `[data-admin-stat]`, `[data-admin-table]`.

- [x] **Step 1: Write the failing tests**

Create `src/test/adminOperationsScreens.test.tsx` with the same router/query/matchMedia setup as Task 2 and assert:

```ts
it('shows tournament health counters and an accessible status control', async () => {
  renderAdmin('/admin/tournaments')
  expect(document.querySelector('[data-admin-screen="tournaments"]')).toBeInTheDocument()
  await waitFor(() => expect(document.querySelectorAll('[data-admin-stat]').length).toBeGreaterThanOrEqual(3))
  await waitFor(() => expect(document.querySelector('[data-admin-table]')).toBeInTheDocument())
  const status = await screen.findByLabelText('Change status for Volt Kraken Clash')
  expect(status).toBeInTheDocument()
})

it('shows registration progress and named check-in controls', async () => {
  renderAdmin('/admin/registrations')
  expect(document.querySelector('[data-admin-screen="registrations"]')).toBeInTheDocument()
  const select = await screen.findByLabelText('Selected event')
  expect(select).toBeInTheDocument()
  await waitFor(() => expect(document.querySelectorAll('[data-admin-stat]').length).toBeGreaterThanOrEqual(2))
})
```

- [x] **Step 2: Run the tests to verify they fail**

Run `npm test -- src/test/adminOperationsScreens.test.tsx`
Expected: FAIL because the extracted screens and hooks do not exist.

- [x] **Step 3: Extract and polish both screens**

Move the existing `TournamentsScreen` and `RegistrationsScreen` bodies verbatim first, then add: an event-health strip showing total events, live events, events at 80%+ capacity, and total registrations, all from `deriveAdminAnalytics({ tournaments })` without date-dependent logic; status and game filter selects in local state with accessible labels on the tournaments table; and a participant search field labelled “Search participants” that matches handle, player ID, or city. Keep form fields, validation, mutations, `ActionMessage`, `EmptyState`, and every existing `aria-label` unchanged. Add `data-admin-screen`, `data-admin-stat`, and `data-admin-table` hooks. Use `Badge tone` tokens instead of inline status colors and keep the capacity progress as a real percentage.

- [x] **Step 4: Run the tests to verify they pass**

Run `npm test -- src/test/adminOperationsScreens.test.tsx`, `npm test`, `npm run typecheck`, `npm run build`.
Expected: all green.

- [x] **Step 5: Commit**

```bash
git add src/pages/admin/TournamentsScreen.tsx src/pages/admin/RegistrationsScreen.tsx src/pages/admin/AdminPage.tsx src/test/adminOperationsScreens.test.tsx
git commit -m "feat: polish tournament and registration admin screens"
```

### Task 4: Result review, disputes and activity log screens

**Files:**
- Create: `src/pages/admin/ResultsScreen.tsx`
- Create: `src/pages/admin/DisputesScreen.tsx`
- Create: `src/pages/admin/AuditScreen.tsx`
- Modify: `src/pages/admin/AdminPage.tsx`
- Modify: `src/test/adminOperationsScreens.test.tsx`

**Interfaces:**
- Consumes: same primitives as Task 3; `deriveAdminAnalytics` for review/dispute/activity distributions.
- Produces: named exports `ResultsScreen()`, `DisputesScreen()`, `AuditScreen()`; DOM hooks `[data-admin-screen="results"|"disputes"|"audit"]`, `[data-admin-filter]` with `aria-pressed`, `[data-admin-distribution]`.

- [x] **Step 1: Write the failing tests**

Append to `src/test/adminOperationsScreens.test.tsx`:

```ts
it('shows review workload and status filters with pressed state', async () => {
  renderAdmin('/admin/results')
  expect(document.querySelector('[data-admin-screen="results"]')).toBeInTheDocument()
  await waitFor(() => expect(document.querySelectorAll('[data-admin-filter][aria-pressed="true"]').length).toBe(1))
  await waitFor(() => expect(document.querySelector('[data-admin-distribution]')).toBeInTheDocument())
})

it('shows dispute distribution and keeps resolution actions', async () => {
  renderAdmin('/admin/disputes')
  expect(document.querySelector('[data-admin-screen="disputes"]')).toBeInTheDocument()
  await waitFor(() => expect(document.querySelector('[data-admin-distribution]')).toBeInTheDocument())
  expect(await screen.findAllByRole('button', { name: /Resolve|Start review|Dismiss|Reopen case/ })).not.toHaveLength(0)
})

it('filters the activity log by action', async () => {
  renderAdmin('/admin/audit')
  expect(document.querySelector('[data-admin-screen="audit"]')).toBeInTheDocument()
  const filter = await screen.findByLabelText('Filter activity by action')
  fireEvent.change(filter, { target: { value: 'Result submitted' } })
  expect(document.querySelectorAll('[data-admin-distribution]').length).toBeGreaterThan(0)
})
```

Use `fireEvent` from `@testing-library/react`; `@testing-library/user-event` is not a dependency.

- [x] **Step 2: Run the tests to verify they fail**

Run `npm test -- src/test/adminOperationsScreens.test.tsx`
Expected: FAIL because the extracted screens and distribution hooks do not exist.

- [x] **Step 3: Extract and polish the three screens**

Move existing screen bodies verbatim, then add: a Results workload header (pending count, average review minutes, resolution rate) and a two-column review queue with evidence/details on the left and review note plus approve/reject on the right at desktop widths, stacking on mobile; a Disputes summary using status buckets (open → “Needs triage”, in-review → “In review”, resolved/dismissed → “Closed”) plus a distribution counting raw `reason` strings; and an Audit action-count distribution with a labelled “Filter activity by action” select. All three use `deriveAdminAnalytics`. Keep all mutation payloads, validation, empty states, and review-note requirements unchanged. Add the DOM hooks and make filter controls real buttons/selects with accessible names and `aria-pressed` where applicable.

- [x] **Step 4: Run the tests to verify they pass**

Run `npm test -- src/test/adminOperationsScreens.test.tsx`, `npm test`, `npm run typecheck`, `npm run build`.
Expected: all green.

- [x] **Step 5: Commit**

```bash
git add src/pages/admin/ResultsScreen.tsx src/pages/admin/DisputesScreen.tsx src/pages/admin/AuditScreen.tsx src/pages/admin/AdminPage.tsx src/test/adminOperationsScreens.test.tsx
git commit -m "feat: polish review dispute and activity screens"
```

### Task 5: Visual baselines and full verification

**Files:**
- Modify: `e2e/visual.spec.ts`
- Create/regenerate: `e2e/visual.spec.ts-snapshots/admin-overview-*.png` and any changed public baselines
- Modify: `docs/superpowers/plans/2026-11-22-admin-command-center.md` (completion checkboxes)
- Create: `.superpowers/sdd/2026-11-22-admin-command-center/task-5-report.md`

**Interfaces:**
- Consumes: the complete implementation from Tasks 1–4.
- Produces: updated visual baselines and a verification report.

- [x] **Step 1: Add admin routes to visual coverage**

Append `{ path: '/admin/overview', name: 'admin-overview' }` to the `routes` array in `e2e/visual.spec.ts`. Add an optional `auth?: 'demo-admin'` field to the route objects and, in the shared test body, call `page.addInitScript` with the Task 2 demo-admin localStorage payload only when `route.auth === 'demo-admin'`, before `page.goto`. Do not alter the existing five routes' assertions.

- [x] **Step 2: Regenerate baselines**

Run `VITE_DATA_SOURCE=mock npx playwright test e2e/visual.spec.ts --update-snapshots`
Expected: new `admin-overview-*.png` baselines plus any intentional changed public baselines; no failures.

- [x] **Step 3: Verify baselines with no update flag**

Run `VITE_DATA_SOURCE=mock npx playwright test e2e/visual.spec.ts`
Expected: zero pixel diffs.

- [x] **Step 4: Run full verification in order**

Run:
```bash
npm test
npm run typecheck
npm run build
VITE_DATA_SOURCE=mock npx playwright test
npm audit --omit=dev
```
Expected: all green; report exact output summaries including any pre-existing advisories or chunk-size warnings.

- [x] **Step 5: Commit and report**

```bash
git add e2e/visual.spec.ts e2e/visual.spec.ts-snapshots docs/superpowers/plans/2026-11-22-admin-command-center.md .superpowers/sdd/2026-11-22-admin-command-center/task-5-report.md
git commit -m "test: refresh Crystal Ops visual baselines"
```

Report status, exact commands/output, changed files, commit SHA, and any concerns.
