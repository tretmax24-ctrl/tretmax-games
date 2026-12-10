# Premium UI/UX Refinement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current decorative “Crystal Broadcast” skin with a restrained, production-grade esports design system across every existing screen while preserving all business logic and access controls.

**Architecture:** Token-first refactor. Redefine the central CSS/Tailwind tokens and shared classes so existing call sites immediately lose glass, glow, rainbow gradients, and oversized radii. Then standardize the shared primitives and motion wrappers, remove emoji/decorative markup from key screens, update the two contract tests and the hero E2E assertions, and regenerate visual baselines. No data, auth, RBAC, repository, schema, or route logic changes.

**Tech Stack:** React 18, TypeScript, Vite 6, Tailwind 3, Lucide React, Framer Motion, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-23-premium-ui-refinement-design.md`

## Global Constraints

- No new runtime dependencies.
- No changes to Supabase auth, RLS, repository contracts, database schema, env vars, role permissions, or route guards.
- Preserve all accessible names, roles, `data-*` hooks, hrefs, tab semantics, and fixture-derived copy asserted by tests unless the assertion is deliberately updated in the same task.
- Preserve the muted-text contrast floor in `src/index.css`.
- Motion remains on by default with a real `prefers-reduced-motion` fallback; ambient decorative motion is removed.
- Mock mode remains the default; E2E runs in mock mode.
- No payments, payouts, push, PR, or deployment changes.

## Review Focus

- Emoji or decorative Unicode remains in UI chrome → Task 3 removes both notification icon maps and arrow glyphs.
- Glass, blur, glow, rainbow gradients, or oversized radii survive through shared classes → Task 1 redefines every shared class and Tailwind alias.
- Reduced-motion contract breaks when orb/scan tests are removed → Task 2 moves `data-motion` to `PageTransition` and updates the unit/E2E assertions.
- Visual baselines silently drift → Task 5 regenerates all 18 baselines after the UI work and runs the full E2E suite.
- Auth/RBAC/admin selectors break during cosmetic edits → Tasks 3–4 preserve DOM hooks and run the existing admin/RBAC tests.

---

### Task 1: Establish the restrained token system

**Files:**
- Modify: `src/index.css`, `tailwind.config.js`, `index.html`
- Test: `src/test/design-tokens.test.ts`

**Interfaces:**
- Produces: CSS tokens `--canvas`, `--surface`, `--surface-raised`, `--border`, `--text`, `--muted`, `--accent`, `--accent-strong`, `--accent-ink`, `--success`, `--warning`, `--danger`, `--info`; Tailwind alias colors that map old names to the restrained palette.

- [ ] **Step 1: Write the failing token test**

Replace `src/test/design-tokens.test.ts` with assertions that:
  - `:root` defines the 13 new tokens with the exact values from the design spec.
  - CSS does not contain `backdrop-filter`, `blur(`, `conic-gradient`, `crystal-drift`, `crystal-sheen`, `scan-sweep`, `.holo::after`, or `.glass-gradient::before`.
  - CSS keeps `@media (prefers-reduced-motion: reduce)` and still forbids `transition: all` / `transition-all` / `background-position`.
  - Tailwind maps `champagne` to `#d8c3a0`, `ice` to `#7bafd4`, `coral` to `#f0777b`, and no longer defines `aurora`, `sunset`, `glow`, `glow-violet`, `glow-aqua`, or `glow-ember`.
  - `index.html` theme color is `#070a0f`.

- [ ] **Step 2: Run the token test and confirm it fails**

Run: `npx vitest run src/test/design-tokens.test.ts`
Expected: FAIL because the old Crystal Broadcast tokens are still present.

- [ ] **Step 3: Rewrite `src/index.css`**

Keep the Tailwind directives, the WCAG contrast override block, and the reduced-motion block. Replace the old token ramp with the new palette. Keep legacy aliases (`--obsidian`, `--deep`, `--glass`, `--ice`, `--champagne`, `--platinum`, `--ink-*`, `--volt`, `--aqua`, `--ember`, `--violet`, `--magenta`) but point them at the new neutral/accent/semantic values so unmigrated call sites cannot reintroduce rainbow colors. Redefine `.glass`, `.glass-gradient`, `.menu-panel`, `.surface`, `.interactive`, `.holo`, `.eyebrow`, `.gradient-text`, `.gradient-rule`, `.divider-gradient`, `.btn`, `.btn-aurora`, `.btn-ghost`, `.field`, `.chip`, `.live-ring`, `.skeleton`, `.scanlines`, `.crystal-scan`, `.aurora-mesh`, `.clip-angle`, and `.numeric` as flat, border-driven, accessible surfaces. Remove all decorative keyframes and pseudo-element effects.

- [ ] **Step 4: Update `tailwind.config.js` and `index.html`**

Map colors and shadows to the new palette; remove decorative `backgroundImage`, `float`, `crift`, `csheen`, `scan`, and glow shadows; set `<meta name="theme-color" content="#070a0f">`.

- [ ] **Step 5: Run the token test and confirm it passes**

Run: `npx vitest run src/test/design-tokens.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

`git add src/index.css tailwind.config.js index.html src/test/design-tokens.test.ts && git commit -m "refactor: establish restrained esports design tokens"`

---

### Task 2: Standardize shared primitives and motion wrappers

**Files:**
- Modify: `src/components/ui/primitives.tsx`, `src/components/motion/Motion.tsx`
- Test: `src/test/crystalMotion.test.tsx`, `src/components/ui/primitives.test.tsx`

**Interfaces:**
- Consumes: new CSS tokens/classes from Task 1.
- Produces: `Button` variants `primary|secondary|ghost|danger`; existing variant strings remain accepted aliases. `Badge` tones `neutral|accent|success|warning|danger|info`; old tone strings remain accepted aliases. `HoloCard` is a non-motion surface wrapper. `PageTransition` exposes `data-motion="on|off"`.

- [ ] **Step 1: Replace the motion test with the new contract**

Update `src/test/crystalMotion.test.tsx` to assert:
  - `ArenaLights` and `CrystalScan` render no elements with `[data-crystal-orb]` / `[data-crystal-scan]` (or are removed from the module).
  - `HoloCard` renders its children in a plain `div` and does not write `--mx`/`--my`.
  - `PageTransition` renders `[data-motion="on"]` by default and `[data-motion="off"]` after `matchMedia` reports reduced motion.
  - `CrystalLiveCard` still renders its progress fill without throwing.

- [ ] **Step 2: Run the motion test and confirm it fails**

Run: `npx vitest run src/test/crystalMotion.test.tsx`
Expected: FAIL for the removed decoration/moved motion hook.

- [ ] **Step 3: Refactor `Motion.tsx`**

Remove Framer Motion spring/tilt/ticker/orb/scan implementations; keep `useMotionPreference`, `Reveal`, `Stagger`, `StaggerItem`, `PageTransition`, `CrystalLiveCard`, `HoloCard`, and `LivePulse`. `PageTransition` uses the existing CSS transition and exposes `data-motion`. `HoloCard` is a plain wrapper with a stable class. `LivePulse` becomes a static semantic dot with no ping animation. `CrystalLiveCard` uses flat accent progress, not gradient glow.

- [ ] **Step 4: Refactor `primitives.tsx`**

Remove `GradientOrb`, `HoverGlow`, inline gradients, and the holo/interactive surface stack. Keep all exported names used by tests/call sites as compatibility wrappers where needed. Implement the new Button/Badge variant sets with old names as aliases. `StatTile` becomes a flat bordered tile with tabular numeric value and no icon glow or bottom gradient bar. `PageHeader`/`SectionHeading` render sentence-case labels instead of uppercase tracked eyebrows and no decorative orb. `EmptyState`/`ErrorState` are flat, centered, and keep their existing copy/actions.

- [ ] **Step 5: Run focused tests**

Run: `npx vitest run src/test/crystalMotion.test.tsx src/components/ui/primitives.test.tsx src/test/a11y.test.tsx`
Expected: PASS.

- [ ] **Step 6: Commit**

`git add src/components/ui/primitives.tsx src/components/motion/Motion.tsx src/test/crystalMotion.test.tsx src/components/ui/primitives.test.tsx && git commit -m "refactor: standardize UI primitives and motion"`

---

### Task 3: Remove emoji and decorative chrome from shell, notifications, and cards

**Files:**
- Modify: `src/components/layout/AppShell.tsx`, `src/pages/NotificationsPage.tsx`, `src/components/cards/GameCard.tsx`, `src/components/cards/TournamentCard.tsx`, `src/components/matches/MatchCard.tsx`

**Interfaces:**
- Consumes: Lucide React icons and Task 1/2 primitives.
- Preserves: header/menu ARIA, notification dialog, role preview, game art paths and decorative image semantics, `data-match-id`, match status labels.

- [ ] **Step 1: Add a failing unit test for emoji-free chrome**

Add `src/test/emojiFreeUi.test.ts` that reads the five files above and asserts they contain no emoji code points from the notification map (`🏆 ✅ 🎯 ⏰ 🌳 📊 👥 📣`) and no literal arrow glyphs `→` or `←` in JSX text. Run it and confirm FAIL.

- [ ] **Step 2: Replace notification emoji maps with shared Lucide icon maps**

Use `Trophy`, `CircleCheck`, `Target`, `Clock3`, `Users`, `ChartNoAxesColumn`, and `Megaphone` with consistent `h-4 w-4` and `strokeWidth={1.75}`. Remove duplicate maps.

- [ ] **Step 3: Replace decorative arrow glyphs and clean cards**

Use Lucide arrow icons only where navigation direction is meaningful, or remove them where the label already says “View”. Replace oversized heading classes with the shared scale. Ensure cards use flat surfaces, real game images, and plain status badges.

- [ ] **Step 4: Run focused tests**

Run: `npx vitest run src/test/emojiFreeUi.test.ts src/test/gameArtRender.test.tsx src/test/roleVisibility.test.tsx src/test/matchesScreen.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

`git add ... && git commit -m "refactor: replace emoji and decorative card chrome"`

---

### Task 4: Refine page-level hierarchy and copy

**Files:**
- Modify: `src/pages/LandingPage.tsx`, `GamesPage.tsx`, `TournamentsPage.tsx`, `LeaderboardsPage.tsx`, `AuthPage.tsx`, `DashboardPage.tsx`, `ProfilePage.tsx`, `TeamsPage.tsx`, `NotificationsPage.tsx`, `NotFoundPage.tsx`, `src/pages/admin/AdminPage.tsx`, `src/components/admin/AdminPrimitives.tsx`, `src/components/admin/AnalyticsPanels.tsx`

**Interfaces:**
- Consumes: Task 1 tokens, Task 2 primitives, Task 3 icons.
- Preserves: all labels/selectors listed in the verification audit, route semantics, tab ARIA, admin rail labels/count, chart aria labels, fixture-derived copy.

- [ ] **Step 1: Rewrite the landing page around real product information**

Remove `ArenaLights`, `CrystalScan`, `Ticker`, `CountUp`, the fake platform statistics, the watermark number, and all gradient-text fragment headings. Keep one `h1`, the repository-driven hero live card selector, featured tournaments derived from fixtures, real game artwork, and concise product copy about tournaments, brackets, teams, and verification. Reduce the hero to a clear title, one paragraph, one primary action, and one operational panel.

- [ ] **Step 2: Tighten public and authenticated pages**

Replace `text-5xl`/`sm:text-5xl`/`text-7xl` headings with the shared `text-4xl` maximum. Replace inline gradient headings with plain text. Keep the existing filter controls, search labels, tab semantics, tables, and page-specific data exactly as-is. Replace decorative “Browse all →” style labels with plain “Browse all” or a Lucide arrow where direction matters.

- [ ] **Step 3: Tighten admin surfaces**

Remove gradient-text headings and fake “refreshed” activity ambience where it is not real data; keep `[data-admin-refreshed-at]`, KPI hooks, chart labels, and rail links. Make metric tiles flat and tabular. Keep all operational copy and disabled-money notices.

- [ ] **Step 4: Run focused tests**

Run: `npx vitest run src/test/roleVisibility.test.tsx src/test/adminCommandCenter.test.tsx src/test/adminModules.test.tsx src/test/adminOperationsScreens.test.tsx src/components/ui/primitives.test.tsx src/test/a11y.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

`git add ... && git commit -m "refactor: refine page hierarchy and copy"`

---

### Task 5: Update E2E contracts and regenerate visual baselines

**Files:**
- Modify: `e2e/design.spec.ts`
- Regenerate: `e2e/visual.spec.ts-snapshots/*.png`

**Interfaces:**
- Consumes: Task 2 `data-motion` hook and the removed decoration hooks.

- [ ] **Step 1: Replace the hero decoration E2E tests**

Change the first two tests in `e2e/design.spec.ts` to assert that `[data-crystal-orb]` and `[data-crystal-scan]` have count 0, that the hero live card still shows repository data, and that `[data-motion]` switches from `on` to `off` under reduced motion. Keep every later test unchanged.

- [ ] **Step 2: Run non-visual E2E checks**

Run: `cmd /c "set VITE_DATA_SOURCE=mock && npx playwright test e2e/design.spec.ts e2e/responsive.spec.ts e2e/accessibility.spec.ts"`
Expected: PASS except visual baselines are not exercised.

- [ ] **Step 3: Regenerate visual baselines**

Run: `cmd /c "set VITE_DATA_SOURCE=mock && npx playwright test e2e/visual.spec.ts --update-snapshots"`
Expected: 18 baselines updated on win32.

- [ ] **Step 4: Run the full mock E2E suite**

Run: `cmd /c "set VITE_DATA_SOURCE=mock && npx playwright test"`
Expected: all tests PASS.

- [ ] **Step 5: Commit**

`git add e2e/design.spec.ts e2e/visual.spec.ts-snapshots && git commit -m "test: rebaseline premium UI"`

---

### Task 6: Final verification and documentation

**Files:**
- Modify: `README.md`, `docs/known-unfinished.md`, design/plan docs if needed.

- [ ] **Step 1: Run the full verification set**

Run all of: `npm test`, `npm run typecheck`, `npm run build`, `npm audit --omit=dev`, `git diff --check`.

- [ ] **Step 2: Update documentation**

Record the new visual system, removed decorative patterns, and the rebaseline command. Note any remaining limitation honestly.

- [ ] **Step 3: Commit**

`git add ... && git commit -m "docs: record premium UI refinement"`
