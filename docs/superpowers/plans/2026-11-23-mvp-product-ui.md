# MVP Product + Motion UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Post-completion change:** The persisted in-app pause control (`MotionControls`) was removed at the user's request. OS `prefers-reduced-motion` is now the only motion off switch; the historical Task 4 steps below describe the original implementation.

**Goal:** Turn Tretmax Games into a credible local-first/Supabase-ready MVP with a competition-control visual system and purposeful, accessible motion.

**Architecture:** Keep the existing `Repository`, auth adapter, RLS/RBAC and route structure. Replace demo framing with explicit local-workspace mode, self-host typography, introduce a token-driven design/motion layer, then rebuild the public and private screens around real repository data. Preserve tested hooks and accessibility contracts.

**Tech Stack:** React 18, TypeScript, Vite, Tailwind CSS 3, Framer Motion 11, Lucide React, TanStack Query, Zustand, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-23-mvp-product-ui.md`

## Global Constraints

- Do not add runtime dependencies. Remove `lottie-web` after deleting its only call site.
- Do not change Supabase schema, migrations, RLS policies, auth flows, or env variable names other than documented defaults.
- No emoji or Unicode icon chrome. Lucide SVG icons only.
- No glass, blur, gradient washes, conic rings, scan sweeps, cursor glow, fake live indicators, invented statistics, hardcoded season/year/version, or autoplaying decorative animation.
- Every animation must be one-shot or interaction-triggered, ≤320 ms, transform/opacity/path-length only, and must render its final state under `prefers-reduced-motion`.
- Preserve `data-motion`, `data-crystal-live-card`, `data-admin-rail`, `data-admin-panel`, `data-admin-screen`, `data-role-label`, tab ARIA, chart `aria-label^="Chart:"`, keyboard navigation, focus rings, and all tested names/roles/hrefs unless the corresponding test is deliberately updated in the same task.
- All screenshots are platform-specific `*-win32.png`; regenerate baselines after intentional visual changes.
- Local commits only; no push, PR, merge into a remote, or deployment. Fast-forward `C:\Users\USER\Documents\Default Project` only after final verification.

## Review Focus

| Risk | Owning task and guard |
| --- | --- |
| Production silently falls back from `supabase` to local workspace | Task 1: `src/test/modeConfiguration.test.ts` asserts fail-fast config behavior; E2E config remains local workspace only. |
| One-click admin bypass or seeded credentials survive in product UI | Task 1: `src/test/demoSurfaceRemoval.test.ts` greps source for banned strings and absent bypass exports. |
| Hardcoded season/year/version/live/catalogue stats are shown as real | Task 1 + Task 5: source guards plus `src/test/derivedStats.test.tsx` using repository queries. |
| Reduced-motion users lose content or receive path/scale animation | Task 4: `src/test/motionSystem.test.tsx` asserts final frame and `data-motion="off"`. |
| Unlicensed or CDN assets remain | Task 2: `src/test/assetProvenance.test.ts` checks local files, license notices, and absence of CDN/LottieFiles links. |

---

### Task 1: Local-first mode and demo-surface removal

**Files:**
- Modify: `.env.example`, `src/data/index.ts`, `src/lib/supabase.ts`, `src/store/useAuth.ts`, `src/lib/access.ts`, `src/components/layout/AppShell.tsx`, `src/app/RequireAuth.tsx`, `src/app/RequireAdmin.tsx`, `src/pages/AuthPage.tsx`, `src/pages/admin/AdminPage.tsx`, `src/pages/ProfilePage.tsx`
- Modify tests: `src/test/data-seam.test.ts`, `src/test/roleVisibility.test.tsx`, `e2e/design.spec.ts`, `e2e/visual.spec.ts`
- Create tests: `src/test/modeConfiguration.test.ts`, `src/test/demoSurfaceRemoval.test.ts`
- Modify docs: `README.md`, `docs/setup.md`, `docs/deployment.md`, `docs/known-unfinished.md`

**Interfaces:**
- Consumes: existing `isSupabaseMode`, `Repository`, `AuthRole`, `RoleCategory`.
- Produces: `isLocalWorkspace` boolean from `src/data/index.ts`; `useAuth` without `signInAsDemoAdmin`, `switchRole`, `setDemoRole`, or `demoRole`; local operator session injected by tests via `localStorage['tretmax:auth:v1']`.

- [ ] **Step 1: Write failing mode/config tests**

Create `src/test/modeConfiguration.test.ts`:
- Import source text of `src/data/index.ts`, `src/lib/supabase.ts`, `.env.example`.
- Assert `isSupabaseMode` requires both `VITE_DATA_SOURCE === 'supabase'` and configuration.
- Assert incomplete Supabase config throws or exposes a `configurationError` exported for the app to render; it must not return `mockRepository`.
- Assert `.env.example` documents `VITE_DATA_SOURCE=local` (or `mock` as legacy) and no `VITE_ENV=local-demo` value remains.

Run `npx vitest run src/test/modeConfiguration.test.ts`; expected FAIL.

- [ ] **Step 2: Implement fail-fast mode selection**

In `src/data/index.ts` export `isLocalWorkspace` and `configurationError`. When `VITE_DATA_SOURCE=supabase`, missing URL/key sets `configurationError` and selects no repository until the app renders the error. When not requested, use local repository. Keep `isSupabaseMode` as a boolean alias for existing call sites.

In `src/lib/supabase.ts` remove the silent fallback warning path; export a `supabaseConfig` object with `complete` and `missing` fields.

Update `.env.example` to remove `VITE_ENV=local-demo` and describe the offline workspace.

- [ ] **Step 3: Write failing demo-surface tests**

Create `src/test/demoSurfaceRemoval.test.ts` reading source text:
- Forbid `DemoBanner`, `aria-label="Demo notice"`, `Preview role`, `Demo command center`, `Demo sign-in`, `demo admin`, `tretmax.demo`, `Season 3`, `Demo build`, `demo works offline`, `Sample data`, `for demonstration`, `v0.1`, and `© 2026` in `src/**` and `index.html`.
- Assert `useAuth` source does not export `signInAsDemoAdmin`, `switchRole`, `setDemoRole`, or contain `demoRole`.

Run `npx vitest run src/test/demoSurfaceRemoval.test.ts`; expected FAIL.

- [ ] **Step 4: Remove demo identity from store and shell**

Refactor `useAuth.ts`:
- Rename persisted key comment/state to local workspace; keep key value for persistence compatibility.
- Delete `signInAsDemoAdmin`, `switchRole`, `setDemoRole`, `demoRole`, and `ROLE_CATEGORIES`.
- Keep `signIn`, `signUp`, `signOut`, `updateHandle`, `initialize`. Local workspace sign-in persists `{ playerId, email, role, handle }`.

Refactor `src/lib/access.ts` to derive staff/admin context from `role` and repository assignments instead of `demoRole`. Update `RequireAuth`, `RequireAdmin`, `AuthPage`, `AppShell`, `AdminPage`, `ProfilePage` copy and controls. Remove `DemoBanner`, role preview select, demo admin button, seeded credentials, hardcoded season/year/version, and demonstration notices. Use `new Date().getFullYear()` where a year is genuinely needed.

- [ ] **Step 5: Make tests provision operator sessions without UI bypass**

Update `e2e/design.spec.ts`, `e2e/visual.spec.ts` and any admin unit tests that clicked “Enable demo admin role” to inject `localStorage['tretmax:auth:v1']` with `{ playerId: currentPlayerId, email: 'operator@tretmax.local', role: 'admin', handle: 'Operator' }` before navigation. Update `src/test/data-seam.test.ts` and `src/test/roleVisibility.test.tsx` to assert no bypass controls exist.

- [ ] **Step 6: Update docs and verify**

Update README/setup/deployment/known-unfinished to describe Supabase mode and local workspace, remove demo/credential language, correct migration count, and remove the stale “realtime-style updates” claim. Run:
`npx vitest run src/test/modeConfiguration.test.ts src/test/demoSurfaceRemoval.test.ts src/test/data-seam.test.ts src/test/roleVisibility.test.tsx`
Expected PASS. Run `npm run typecheck`. Commit: `refactor: replace demo mode with local workspace`.

---

### Task 2: Self-hosted fonts and license-safe motion assets

**Files:**
- Create: `public/fonts/InterVariable.woff2`, `public/fonts/Oxanium[wght].ttf`, `public/fonts/OFL-Inter.txt`, `public/fonts/OFL-Oxanium.txt`, `public/fonts/LICENSES.md`, `public/motion/check-draw.svg`, `src/test/assetProvenance.test.ts`
- Delete: `public/motion/animate.min.css`, `public/motion/trophy.json`, `public/motion/confetti.json`, `src/components/motion/LottieAsset.tsx`
- Modify: `index.html`, `package.json`, `package-lock.json`, `public/motion/CREDITS.md`, `src/pages/TournamentsPage.tsx`

**Interfaces:**
- Consumes: none.
- Produces: `@font-face` families `Inter` and `Oxanium`; `/motion/check-draw.svg`; no `lottie-web` import.

- [ ] **Step 1: Write failing provenance test**

Create `src/test/assetProvenance.test.ts` using Node `fs`:
- Assert both font files exist and are > 0 bytes.
- Assert both license files contain `SIL OPEN FONT LICENSE` and the correct copyright lines.
- Assert `index.html` contains no `fonts.googleapis.com`, `fonts.gstatic.com`, or `/motion/animate.min.css`.
- Assert repository source contains no `lottiefiles.com`, `lottie-web`, `LottieAsset`, `confetti.json`, or `trophy.json`.
- Assert `public/motion/check-draw.svg` contains `prefers-reduced-motion` and a CC0 notice.

Run `npx vitest run src/test/assetProvenance.test.ts`; expected FAIL.

- [ ] **Step 2: Download and verify assets**

Download with `Invoke-WebRequest`:
- `https://raw.githubusercontent.com/rsms/inter/master/docs/font-files/InterVariable.woff2` → `public/fonts/InterVariable.woff2`
- `https://raw.githubusercontent.com/google/fonts/main/ofl/oxanium/Oxanium%5Bwght%5D.ttf` → `public/fonts/Oxanium[wght].ttf`
- `https://raw.githubusercontent.com/rsms/inter/master/LICENSE.txt` → `public/fonts/OFL-Inter.txt`
- `https://raw.githubusercontent.com/google/fonts/main/ofl/oxanium/OFL.txt` → `public/fonts/OFL-Oxanium.txt`
- Fetch `https://freeicon.dev/icons/check-draw/`; download the SVG export if a stable URL is present. If not, author an equivalent CC0-attributed SVG locally with a 1.7 stroke, inline reduced-motion rule, and provenance comment.

Write `public/fonts/LICENSES.md` summarizing OFL 1.1 terms and reserved names.

- [ ] **Step 3: Replace CDN and Lottie usage**

In `index.html` delete font `<link>` tags and the `animate.min.css` link; update description/title to remove amplification marketing language. Define `@font-face` in `src/index.css` using `/fonts/...` with `font-display: swap`.

Delete `LottieAsset.tsx`, `animate.min.css`, `trophy.json`, `confetti.json`. In `TournamentsPage.tsx` replace the success confetti with `<SuccessSignal />` from Task 4 (import may be added in Task 4; until then use a temporary local inline SVG). Update `public/motion/CREDITS.md` to list only the CC0 check SVG and code-authored motion.

Run `npm uninstall lottie-web` and commit lockfile changes.

- [ ] **Step 4: Verify**

Run `npx vitest run src/test/assetProvenance.test.ts`, `npm run typecheck`, `npm run build`.
Expected PASS. Commit: `build: self-host fonts and remove unclear-license motion assets`.

---

### Task 3: Competition-control design system

**Files:**
- Modify: `src/index.css`, `tailwind.config.js`, `src/components/ui/primitives.tsx`
- Create: `src/test/competitionDesignTokens.test.ts`
- Modify tests: `src/test/design-tokens.test.ts`, `src/test/pageChrome.test.ts`

**Interfaces:**
- Consumes: self-hosted `Inter`/`Oxanium`, existing Tailwind aliases.
- Produces: CSS classes `panel`, `panel-tight`, `data-row`, `status-chip`, `eyebrow`, `numeric`, `rules`, `progress-track`, `bracket-rail`, `motion-surface`; Tailwind aliases for `font-display`, `font-ui`, `text-ink`, `bg-canvas`.

- [ ] **Step 1: Write failing token tests**

Extend `src/test/competitionDesignTokens.test.ts`:
- Assert `src/index.css` defines `--display`, `--font-ui`, `--canvas`, `--surface`, `--raised`, `--line`, `--accent`, status tokens, and `@font-face` for both local fonts.
- Assert it contains each new class selector and a `@media (prefers-reduced-motion: reduce)` block with `animation: none` and `transition: none`.
- Assert `tailwind.config.js` maps `fontFamily.display` to Oxanium and `fontFamily.sans` to Inter.

Run `npx vitest run src/test/competitionDesignTokens.test.ts`; expected FAIL.

- [ ] **Step 2: Implement tokens and classes**

Rewrite `:root` in `src/index.css` while keeping all legacy aliases. Add `@font-face`, grid/rule backgrounds as flat borders only, status chip variants, data-table rules, progress tracks, bracket rails, focus states, and reduced-motion overrides. Keep existing `.glass`, `.surface`, `.holo` aliases working.

Update `tailwind.config.js` colors/font families to the new names without deleting legacy keys.

Extend `primitives.tsx` with `Panel`, `DataRow`, `Metric`, `StatusChip`, `ProgressBar`, `EmptyState` styling updates. Preserve existing exported component names and props.

- [ ] **Step 3: Verify**

Run `npx vitest run src/test/design-tokens.test.ts src/test/pageChrome.test.ts src/test/competitionDesignTokens.test.ts`, `npm run typecheck`. Commit: `style: add competition-control design system`.

---

### Task 4: Purposeful motion system

**Files:**
- Rewrite: `src/components/motion/Motion.tsx`
- Create: `src/components/motion/SuccessSignal.tsx`, `src/components/motion/BracketFlow.tsx`, `src/components/motion/MotionControls.tsx`, `src/test/motionSystem.test.tsx`
- Modify: `src/app/App.tsx`, `src/components/layout/AppShell.tsx`, `e2e/design.spec.ts`, `e2e/visual.spec.ts`

**Interfaces:**
- Consumes: design tokens from Task 3, local check SVG from Task 2, `Repository` data from screens.
- Produces: `AnimatedNumber({ value, suffix?, decimals? })`, `ProgressTrack({ value, max, label, tone? })`, `SuccessSignal({ label? })`, `BracketFlow({ matches })`, `MotionControls`, and existing `PageTransition`, `Reveal`, `Stagger`, `StaggerItem`, `CrystalLiveCard`.

**Steps:**

- [ ] **Step 1: Write failing motion tests**

In `src/test/motionSystem.test.tsx`:
- Render `PageTransition` with `matchMedia` reduced-motion `false` and assert `data-motion="on"` plus a non-zero transition style.
- Switch `matchMedia` to `true` and assert `data-motion="off"`, `transition: none`, and final opacity/transform.
- Render `AnimatedNumber value={128}` under reduced motion and assert text `128` immediately.
- Render `SuccessSignal` under reduced motion and assert the SVG is present with no running CSS animation.
- Assert `MotionControls` exposes a labelled button that persists `tretmax:motion` in `localStorage`.

Run `npx vitest run src/test/motionSystem.test.tsx`; expected FAIL.

- [ ] **Step 2: Implement motion primitives**

Rewrite `Motion.tsx`:
- Keep `useMotionPreference`, `prefersReducedMotion`, `PageTransition`, `Reveal`, `Stagger`, `StaggerItem`, `CrystalLiveCard`, `HoloCard`, `LivePulse`, `CountUp`, `Ticker`, `ArenaLights`, `CrystalScan` exports for compatibility.
- `CountUp` delegates to `AnimatedNumber`; `LivePulse` is a static labelled status dot; `ArenaLights`/`CrystalScan` remain no-ops.
- All entrance hooks use 160–240 ms transform/opacity; no ambient loops.
- Implement `ProgressTrack` with width transition and numeric label.
- Implement `BracketFlow` with SVG `motion.path` `pathLength` draw, static under reduced motion.
- Implement `SuccessSignal` using the local CC0 SVG markup or `<image href="/motion/check-draw.svg">`, one-shot only.
- Implement `MotionControls` with persisted pause state; `App.tsx` uses it to wrap `MotionConfig` reducedMotion behavior and `AppShell` renders the control.

- [ ] **Step 3: Keep E2E contracts**

Update `e2e/design.spec.ts` first two tests to continue asserting `[data-crystal-orb]`/`[data-crystal-scan]` count 0, `[data-motion]` on/off, and repository-derived live card content. Add one test for the pause control label and persistence. Update `e2e/visual.spec.ts` determinism setup to disable motion via reduced-motion emulation and the persisted pause flag.

- [ ] **Step 4: Verify**

Run `npx vitest run src/test/motionSystem.test.tsx src/test/crystalMotion.test.tsx`, then `cmd /c "set VITE_DATA_SOURCE=local && npx playwright test e2e/design.spec.ts --config=playwright.debug.config.ts --reporter=line"`.
Expected PASS. Commit: `feat: add purposeful accessible motion system`.

---

### Task 5: Rebuild public MVP screens

**Files:**
- Modify: `src/pages/LandingPage.tsx`, `src/pages/GamesPage.tsx`, `src/pages/TournamentsPage.tsx`, `src/pages/LeaderboardsPage.tsx`, `src/pages/AuthPage.tsx`, `src/components/cards/GameCard.tsx`, `src/components/cards/TournamentCard.tsx`, `src/components/matches/MatchCard.tsx`
- Create tests: `src/test/derivedStats.test.tsx`, `src/test/tournamentIA.test.tsx`

**Interfaces:**
- Consumes: Task 3 primitives, Task 4 motion, `repository.getGames/getTournaments/getPlayers/getLeaderboards`.
- Produces: no new repository methods; game and event stats computed in-page from query results.

**Steps:**

- [ ] **Step 1: Write failing derived-data and IA tests**

`src/test/derivedStats.test.tsx`:
- Mock repository with two games, three tournaments (one live, one registering, one completed) and four players.
- Render `GamesPage`; assert a game card shows `1 live event` derived from records, not a fixture constant.
- Render `LandingPage`; assert hero KPI counts equal repository-derived live/registration counts.
- Assert no fixture strings like `activeTournaments` or `totalPlayers` appear in rendered text.

`src/test/tournamentIA.test.tsx`:
- Render `TournamentDetailPage` with a tournament and assert tab roles/names `Overview`, `Stages`, `Matches`, `Participants`, `Rules`.
- Assert status chip text includes `Check-in open` / `Live` / `Result pending` / `Final` as applicable and that status is not conveyed by color alone.
- Assert bracket tab renders `BracketFlow` with labelled round headers.

Run both tests; expected FAIL.

- [ ] **Step 2: Rebuild landing and discovery**

Landing: replace marketing pathway and final CTA with an operations overview: competition status rail, derived KPIs, next fixture from repository, compact featured events, game index, and rules/standings entry points. Use `AnimatedNumber`, `ProgressTrack`, `StatusChip`, `Panel`.

Games/Tournaments: dense card grids with game mark, title, dates, status chip, participants + unit, format, organizer, and explicit filters. Remove fixture-derived stat fields; pass computed counts from queries.

- [ ] **Step 3: Rebuild detail and leaderboards**

Tournament detail: tabs `Overview / Stages / Matches / Participants / Rules`; two-column facts rail; timezone-aware schedule; stage list with format and slot counts; bracket with sticky round headers and `BracketFlow`; result/dispute chips. Keep all existing URL filter behavior and `data-*` hooks.

Leaderboards: remove `Season 3`; add derived competition label from repository data or omit; rank rows with `AnimatedNumber` points, tier badges, and movement arrows only when real prior-rank data exists (otherwise no arrows).

Auth: remove seeded credentials and “demo” copy; present a plain sign-in/sign-up workspace form with validation messages.

- [ ] **Step 4: Verify and rebaseline**

Run `npx vitest run src/test/derivedStats.test.tsx src/test/tournamentIA.test.tsx`, `npm test`, `npm run typecheck`, `npm run build`, then regenerate visual baselines with isolated config. Commit: `feat: rebuild public MVP screens`.

---

### Task 6: Rebuild private and admin screens

**Files:**
- Modify: `src/pages/DashboardPage.tsx`, `src/pages/ProfilePage.tsx`, `src/pages/TeamsPage.tsx`, `src/pages/NotificationsPage.tsx`, `src/pages/admin/*.tsx`, `src/components/layout/AdminRail.tsx`
- Create/modify tests: `src/test/adminOperationsScreens.test.tsx`, `src/test/adminModules.test.tsx`, `src/test/roleVisibility.test.tsx`, `src/test/protectedFlows.test.tsx`

**Interfaces:**
- Consumes: Task 3/4 primitives and motion; existing `Repository` admin methods.
- Produces: unchanged `data-admin-rail`, `data-admin-panel`, `data-admin-screen`, rail labels/count, and chart `aria-label^="Chart:"`.

**Steps:**

- [ ] **Step 1: Write failing private-surface tests**

Add assertions that:
- Dashboard KPIs are derived from query data and display `AnimatedNumber`.
- Admin screens contain no `DemoNote`, “sample evidence”, “no server RBAC”, “Demo Admin”, or “read-only demo” text; read-only finance/content screens say “Read-only in this release”.
- Admin rail labels and count remain exactly as existing tests expect, and all rail links are visible on mobile.
- Protected routes still redirect unauthenticated users and keep focus/keyboard behavior.

Run the four test files; expected FAIL.

- [ ] **Step 2: Refine dashboard/profile/teams/notifications**

Dashboard: operations queue with real matches, check-ins, result submissions, and notification counts; progress tracks and one-shot success signals. Profile: remove role-preview/privacy-demo copy; show account identity, verification status from data, and editable fields that already have repository support. Teams/Notifications: dense tables and explicit empty states.

- [ ] **Step 3: Refine admin workspace**

Apply the competition-control layout to all admin screens: compact metrics, aligned tables, status chips, review drawers, and read-only notes only where truly read-only. Keep every existing mutation and authorization check unchanged. Preserve rail count and labels.

- [ ] **Step 4: Verify**

Run the four targeted test files, `npm test`, `npm run typecheck`, `npm run build`. Commit: `feat: rebuild operations and admin MVP screens`.

---

### Task 7: Final verification, docs and served checkout

**Files:**
- Modify: `README.md`, `docs/known-unfinished.md`, `docs/setup.md`, `docs/deployment.md`, `.superpowers/sdd/.../progress.md`
- Regenerate: `e2e/visual.spec.ts-snapshots/*.png`

**Steps:**

- [ ] **Step 1: Final documentation pass**

Update README with the new visual/motion system, local workspace vs Supabase mode, self-hosted fonts/licenses, and exact verification commands. Update known-unfinished to reflect what is still genuinely out of scope (payments, push, storage, evidence upload, Supabase E2E). Remove stale demo language everywhere.

- [ ] **Step 2: Full verification**

Run, in order:
1. `npm test`
2. `npm run typecheck`
3. `npm run build`
4. `npm audit --omit=dev`
5. `git diff --check`
6. `cmd /c "set VITE_DATA_SOURCE=local && npx playwright test --config=playwright.debug.config.ts --reporter=line"` (isolated port workaround)
7. Regenerate visual baselines, then rerun the full Playwright suite.

Expected: unit tests all pass, typecheck/build clean, audit 0 vulnerabilities, diff check clean, Playwright all pass with current baselines. Report lint as unavailable (no `lint` script).

- [ ] **Step 3: Commit and fast-forward**

Commit documentation/baseline updates. Verify the served checkout is clean, then `git merge --ff-only <final-commit>` in `C:\Users\USER\Documents\Default Project`. Verify its HEAD and clean status. No push/PR/deployment.

- [ ] **Step 4: Self-review**

Compare final implementation against the spec Review Focus table; record evidence in the SDD ledger and report exact verification output.
