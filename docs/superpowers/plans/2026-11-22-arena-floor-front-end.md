# Arena Floor Front End Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current dark-gradient dashboard look with the approved Arena Floor identity, add official cover art for all seven games, and clear the Web Interface Guidelines gaps without changing product behavior or Supabase data.

**Architecture:** A shared token layer in `src/index.css`/`tailwind.config.js` drives the shell, cards, pages and motion. A local `gameArt` manifest keyed by existing game IDs supplies official artwork to four display surfaces; all other data flows and repository calls stay unchanged. Work proceeds from tokens to assets, then rendering, then page-level semantics, then baselines.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind CSS, React Query, Framer Motion, Lucide, Playwright, Vitest, axe-core. No new runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-11-22-official-game-art-design.md`

## Global Constraints

- Mock mode remains the default; Supabase mode stays opt-in and untouched.
- Do not change Supabase schema, rows, seed files, migrations or repository interfaces.
- Do not add payments, wallets, ledgers, supervisor rows or admin workflow changes.
- No new runtime dependencies.
- Motion is **on by default** with no in-app opt-in or approval step. `prefers-reduced-motion` remains the accessibility fallback.
- Animate `transform` and `opacity` only. Never use `transition: all` or animate `background-position`/`top`.
- Decorative icons and images use `aria-hidden="true"` / `alt=""`; meaningful controls use semantic `<button>`/`<a>` and visible `:focus-visible` states.
- E2E and visual baselines run in mock mode: `VITE_DATA_SOURCE=mock`.
- Official art is third-party copyrighted material; `public/games/CREDITS.md` must carry source URLs and a rights note.

## Review Focus

- Long titles and large prize/currency values must truncate cleanly — `TournamentCard`, standings and leaderboard rows get `min-w-0` + `truncate` + tabular numerals.
- Empty or loading data must show real `EmptyState`/`CardSkeleton`, never a blank grid — home hero, games, tournaments and landing sections.
- Motion must run by default but stop under OS reduced-motion — `RevealOnce`, `HoloCard` and `Ticker`.
- Missing or slow artwork must fall back to the existing gradient/icon — `GameCard`, `GamesPage`, `TournamentCard`, `TournamentsPage`.
- Keyboard and screen-reader users must get labels, focus rings and no decorative noise — forms, backdrop control, icon buttons and focus-visible CSS.

---

## File Structure

### Created

- `e2e/design.spec.ts` — computed-style and motion/accessibility browser assertions.
- `src/data/gameArt.ts` — typed game-ID → local art/source map.
- `src/test/gameArt.test.ts` — manifest and asset-file checks.
- `src/test/gameArtRender.test.tsx` — art rendering and fallback checks.
- `src/test/homeHero.test.tsx` — real-data selection and empty-state checks.
- `src/lib/heroTournament.ts` — pure hero tournament selection rule.
- `public/games/*.webp` — seven official artwork files.
- `public/games/CREDITS.md` — source attribution and rights note.
- `src/components/home/LiveTournamentCard.tsx` — home hero card using repository data.

### Modified

- `src/index.css`, `tailwind.config.js`, `index.html` — tokens, global a11y/touch rules, theme color.
- `src/components/layout/AppShell.tsx`, `src/components/motion/Motion.tsx`, `src/components/ui/primitives.tsx`.
- `src/components/cards/GameCard.tsx`, `src/components/cards/TournamentCard.tsx`.
- `src/pages/LandingPage.tsx`, `GamesPage.tsx`, `TournamentsPage.tsx`, `LeaderboardsPage.tsx`, `AuthPage.tsx`, `DashboardPage.tsx`, `ProfilePage.tsx`, `TeamsPage.tsx`, `NotificationsPage.tsx`, `admin/AdminPage.tsx`.
- `src/test/setup.ts` if matchMedia helpers are needed for motion tests.
- `e2e/visual.spec.ts-snapshots/*.png` — regenerated baselines.

---

### Task 1: Arena Floor tokens and global CSS

**Files:**
- Create: `e2e/design.spec.ts`
- Modify: `src/index.css`, `tailwind.config.js`, `index.html`

**Interfaces:**
- Consumes: nothing.
- Produces: CSS custom properties `--pitch`, `--court`, `--sideline`, `--gold`, `--crowd`, `--chalk`; Tailwind colors `pitch`, `court`, `sideline`, `gold`, `crowd`, `chalk`.

- [ ] **Step 1: Write the failing browser test**

```ts
// e2e/design.spec.ts
import { expect, test } from '@playwright/test'

test('Arena Floor tokens render on the home page', async ({ page }) => {
  await page.goto('/')
  const s = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement)
    const body = getComputedStyle(document.body)
    const h1 = document.querySelector('h1')!
    return {
      colorScheme: root.colorScheme,
      bg: body.backgroundColor,
      font: getComputedStyle(h1).fontFamily,
      gold: root.getPropertyValue('--gold').trim(),
      pitch: root.getPropertyValue('--pitch').trim(),
    }
  })
  expect(s.colorScheme).toContain('dark')
  expect(s.bg).toBe('rgb(7, 18, 15)')
  expect(s.font).toContain('Space Grotesk')
  expect(s.gold).toBe('#F3BA05')
  expect(s.pitch).toBe('#07120F')
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `$env:VITE_DATA_SOURCE='mock'; npx playwright test e2e/design.spec.ts --grep "Arena Floor tokens"`
Expected: FAIL on color-scheme/background/token values.

- [ ] **Step 3: Replace token layer and global rules**

In `src/index.css`: define the six tokens with the exact spec hex values; set `html { color-scheme: dark }`, `body { background: var(--pitch); touch-action: manipulation; -webkit-tap-highlight-color: transparent }`; add pointer-fine `overscroll-behavior: none`; replace `.aurora-mesh` decoration with sparse court lines; change `.skip-link` to animate `transform`; replace `transition-all` with explicit properties; use `:focus-visible` for fields; add safe-area insets on the shell. In `tailwind.config.js`, map the six colors. In `index.html`, set `<meta name="theme-color" content="#07120F">`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `$env:VITE_DATA_SOURCE='mock'; npx playwright test e2e/design.spec.ts --grep "Arena Floor tokens"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add e2e/design.spec.ts src/index.css tailwind.config.js index.html
git commit -m "feat: add Arena Floor design tokens"
```

---

### Task 2: Official artwork files and manifest

**Files:**
- Create: `public/games/codm.webp`, `pubgm.webp`, `freefire.webp`, `fc-mobile.webp`, `efootball.webp`, `8ball.webp`, `chess.webp`, `public/games/CREDITS.md`, `src/data/gameArt.ts`, `src/test/gameArt.test.ts`

**Interfaces:**
- Consumes: `GameId` from `@/types`.
- Produces: `gameArt: Record<GameId, { src: string; sourceUrl: string; sourceName: string }>`.

- [ ] **Step 1: Write the failing test**

```ts
// src/test/gameArt.test.ts
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { gameArt } from '@/data/gameArt'
import { games } from '@/data/fixtures/games'

describe('official game art', () => {
  for (const game of games) {
    it(`${game.id} has a local WebP and a source URL`, () => {
      const art = gameArt[game.id]
      expect(art.src).toContain(`/games/${game.id}.webp`)
      expect(art.sourceUrl).toMatch(/^https:\/\//)
      expect(art.sourceName.length).toBeGreaterThan(0)
      expect(existsSync(resolve(process.cwd(), 'public/games', `${game.id}.webp`))).toBe(true)
    })
  }
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run src/test/gameArt.test.ts`
Expected: FAIL — `src/data/gameArt.ts` not found.

- [ ] **Step 3: Add assets, credits and manifest**

Download current official key art from the publisher/brand pages cited in the spec (Activision, PUBG Mobile brand assets / Level Infinite, Garena Free Fire, EA SPORTS, Konami eFootball, Miniclip, Chess.com brand resources), convert to WebP at the filenames above, and write `CREDITS.md` with one row per game including source name, URL and rights note. Implement `gameArt` using `import.meta.env.BASE_URL` and the exact source URLs used.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/test/gameArt.test.ts`
Expected: PASS — 7 tests.

- [ ] **Step 5: Commit**

```bash
git add public/games src/data/gameArt.ts src/test/gameArt.test.ts
git commit -m "feat: add official game artwork manifest"
```

---

### Task 3: Game art rendering and fallback

**Files:**
- Modify: `src/components/cards/GameCard.tsx`, `src/pages/GamesPage.tsx`
- Test: `src/test/gameArtRender.test.tsx`

**Interfaces:**
- Consumes: `gameArt` from Task 2.
- Produces: no new public interface.

- [ ] **Step 1: Write failing render tests**

```tsx
// src/test/gameArtRender.test.tsx
// Render GameCard for 'codm' inside QueryClientProvider + MemoryRouter.
// Assert:
// - container.querySelector('img') has src containing '/games/codm.webp'
// - alt === '', width and height are set, loading === 'lazy'
// - the gradient art block is still present as the bottom layer
// Then mock gameArt with an empty object and assert no <img> renders.
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run src/test/gameArtRender.test.tsx`
Expected: FAIL — no image element.

- [ ] **Step 3: Render art under existing overlays**

In `GameCard.tsx`, add an `<img>` as the bottom layer of the art block with explicit dimensions, `alt=""`, `object-cover`, and `loading="lazy"`. In `GamesPage.tsx` detail hero, add the image behind the existing wash/scrim with high priority. Keep gradient, icon and text layers above it.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run src/test/gameArtRender.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/cards/GameCard.tsx src/pages/GamesPage.tsx src/test/gameArtRender.test.tsx
git commit -m "feat: render official game art"
```

---

### Task 4: Tournament art rendering and long-text safety

**Files:**
- Modify: `src/components/cards/TournamentCard.tsx`, `src/pages/TournamentsPage.tsx`
- Test: `src/test/gameArtRender.test.tsx` (extend)

**Interfaces:**
- Consumes: `gameArt` from Task 2 and `Tournament.gameId`.
- Produces: no new public interface.

- [ ] **Step 1: Write failing tests**

```tsx
// Extend src/test/gameArtRender.test.tsx:
// Render TournamentCard for a tournament with gameId 'pubgm'.
// Assert <img src> contains '/games/pubgm.webp', alt === '', dimensions set.
// Render with a very long title and prizePool and assert classes
// 'min-w-0' and 'truncate' (or 'line-clamp-2') are present on the text nodes.
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run src/test/gameArtRender.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement banner art and truncation**

In `TournamentCard.tsx` and `TournamentsPage.tsx` hero, layer linked game art under the current gradient/pattern/scrim. Add `min-w-0` to flex children and `truncate`/`line-clamp-2` to title and prize/currency nodes. Mark decorative `CalendarDays`, `MapPin`, `Users` icons `aria-hidden`.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run src/test/gameArtRender.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/cards/TournamentCard.tsx src/pages/TournamentsPage.tsx src/test/gameArtRender.test.tsx
git commit -m "feat: layer game art on tournament surfaces"
```

---

### Task 5: Home hero with real tournament data

**Files:**
- Create: `src/lib/heroTournament.ts`, `src/components/home/LiveTournamentCard.tsx`, `src/test/homeHero.test.tsx`
- Modify: `src/pages/LandingPage.tsx`

**Interfaces:**
- Consumes: `repository.getTournaments()` and `queryKeys.tournaments()`.
- Produces: `selectHeroTournament(tournaments: Tournament[]): Tournament | undefined`.

- [ ] **Step 1: Write failing selection and render tests**

```ts
describe('selectHeroTournament', () => {
  it('prefers a featured registration tournament with the nearest startDate', () => { /* literals */ })
  it('falls back to the nearest upcoming tournament', () => { /* literals */ })
  it('returns undefined when no tournaments exist', () => { expect(selectHeroTournament([])).toBeUndefined() })
})

// Render <LiveTournamentCard /> with mocked repository returning one real
// tournament; assert its title and 'currentParticipants/maxParticipants' appear.
// Mock empty data; assert EmptyState text 'No tournaments are open right now'
// and a link to /tournaments appear.
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run src/test/homeHero.test.tsx`
Expected: FAIL — `src/lib/heroTournament.ts` not found.

- [ ] **Step 3: Implement selector and hero card**

Implement `selectHeroTournament` exactly per the spec rule. Build `LiveTournamentCard` with `useQuery(queryKeys.tournaments(), repository.getTournaments)`, `CardSkeleton` while loading, real `EmptyState` when empty, and no invented numbers. Replace the current hero orbs in `LandingPage.tsx` with this component; keep ticker, stats, “How it works” and final CTA.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run src/test/homeHero.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/heroTournament.ts src/components/home/LiveTournamentCard.tsx src/test/homeHero.test.tsx src/pages/LandingPage.tsx
git commit -m "feat: drive home hero from real tournaments"
```

---

### Task 6: Motion always on, reduced-motion safe

**Files:**
- Modify: `src/components/motion/Motion.tsx`, `src/components/layout/AppShell.tsx`
- Test: `src/test/motion.test.tsx` (create), `e2e/design.spec.ts` (extend)

**Interfaces:**
- Consumes: `prefersReducedMotion()` from `Motion.tsx`.
- Produces: `RevealOnce` component with one orchestrated load reveal.

- [ ] **Step 1: Write failing tests**

```tsx
// src/test/motion.test.tsx
// With matchMedia matches:false, assert RevealOnce applies the transition class.
// With matches:true, assert no transition class is applied.
// Assert HoloCard does not register whileHover and Ticker does not animate
// when reduced motion is active.
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run src/test/motion.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement motion changes**

Add `RevealOnce` in `Motion.tsx`: one page-load reveal used by the shell/hero, enabled by default with no in-app toggle. Gate `HoloCard` springs and `Ticker` infinite animation on `prefersReducedMotion()`; under reduced motion render a static ticker strip. Remove per-section `Reveal` usage from cards. Animate only `transform`/`opacity`.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run src/test/motion.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/motion/Motion.tsx src/components/layout/AppShell.tsx src/test/motion.test.tsx e2e/design.spec.ts
git commit -m "feat: default-on motion with reduced-motion fallback"
```

---

### Task 7: Shared primitives and shell accessibility

**Files:**
- Modify: `src/components/layout/AppShell.tsx`, `src/components/ui/primitives.tsx`, `src/index.css`
- Test: `e2e/accessibility.spec.ts` (existing), `e2e/design.spec.ts` (extend)

**Interfaces:**
- Consumes: Arena Floor tokens.
- Produces: no new interface.

- [ ] **Step 1: Write failing browser assertions**

```ts
// e2e/design.spec.ts: open mobile menu, assert notification backdrop is a
// button with aria-label, popover has overscroll-behavior: contain, and
// focused primary nav link shows a gold outline.
```

- [ ] **Step 2: Run it to verify it fails**

Run: `$env:VITE_DATA_SOURCE='mock'; npx playwright test e2e/design.spec.ts --grep "shell accessibility"`
Expected: FAIL.

- [ ] **Step 3: Fix shell and primitives**

Mark decorative `Info`/LivePulse/empty/error/stat icons `aria-hidden`. Replace click-only backdrop `<div>` with a labelled `<button>`. Add `overscroll-behavior: contain` and safe-area insets. Replace remaining `transition-all` in `Progress`/`StatTile` with explicit properties. Add `text-balance`, tabular numerals, `min-w-0` and truncation where flagged.

- [ ] **Step 4: Run it to verify it passes**

Run: `$env:VITE_DATA_SOURCE='mock'; npx playwright test e2e/design.spec.ts e2e/accessibility.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/layout/AppShell.tsx src/components/ui/primitives.tsx src/index.css e2e/design.spec.ts
git commit -m "fix: shell and primitive accessibility"
```

---

### Task 8: Forms, URL state and content handling

**Files:**
- Modify: `src/pages/AuthPage.tsx`, `GamesPage.tsx`, `TournamentsPage.tsx`, `LandingPage.tsx`
- Test: `e2e/design.spec.ts`, `src/test/formSemantics.test.tsx` (create)

**Interfaces:**
- Consumes: existing router and repository.
- Produces: query-param names `scope`, `search`, `game`, `format`, `status`, `entry`, `tab`.

- [ ] **Step 1: Write failing tests**

```tsx
// src/test/formSemantics.test.tsx: render AuthPage; assert each input has
// name, autocomplete, spellCheck false where applicable, label, and inline
// error with aria-live.
// e2e/design.spec.ts: change tournament search and assert URL contains
// '?search='; change games scope and assert '?scope='.
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/test/formSemantics.test.tsx` and
`$env:VITE_DATA_SOURCE='mock'; npx playwright test e2e/design.spec.ts --grep "URL state"`
Expected: FAIL.

- [ ] **Step 3: Implement semantics and URL sync**

Fix heading order in `AuthPage`; add `name`, `autocomplete`, `spellCheck={false}`, labels, inline errors, `aria-live` and loading state. Move Games `scope` and Tournaments `search/game/format/status/entry/tab` into query params. Add `EmptyState` to empty grids. Replace `...` with `…`, word numbers with numerals, add `text-balance`/tabular numerals, and convert “Full table →” to a proper link/tab control.

- [ ] **Step 4: Run them to verify they pass**

Run: `npx vitest run src/test/formSemantics.test.tsx` and
`$env:VITE_DATA_SOURCE='mock'; npx playwright test e2e/design.spec.ts --grep "URL state"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/pages/AuthPage.tsx src/pages/GamesPage.tsx src/pages/TournamentsPage.tsx src/pages/LandingPage.tsx src/test/formSemantics.test.tsx e2e/design.spec.ts
git commit -m "fix: form semantics, URL filters and empty states"
```

---

### Task 9: Restyle remaining pages and regenerate baselines

**Files:**
- Modify: `src/pages/LeaderboardsPage.tsx`, `DashboardPage.tsx`, `ProfilePage.tsx`, `TeamsPage.tsx`, `NotificationsPage.tsx`, `admin/AdminPage.tsx`, `e2e/visual.spec.ts-snapshots/*.png`
- Test: `e2e/visual.spec.ts`, full suite

**Interfaces:**
- Consumes: Arena Floor tokens and shell from earlier tasks.
- Produces: no new interface.

- [ ] **Step 1: Establish visual failure point**

Run: `$env:VITE_DATA_SOURCE='mock'; npx playwright test e2e/visual.spec.ts`
Expected: FAIL on all 15 baselines because the identity changed.

- [ ] **Step 2: Restyle remaining surfaces**

Apply the Arena Floor tokens, court lines, typography and dense-table treatment to the remaining pages. Keep behavior, routes and admin flows unchanged. Add tabular numerals and truncation to standings/tables.

- [ ] **Step 3: Regenerate baselines deliberately**

Run: `$env:VITE_DATA_SOURCE='mock'; npx playwright test e2e/visual.spec.ts --update-snapshots`
Expected: 15 passed, PNGs updated.

- [ ] **Step 4: Full verification**

Run: `npm test`, `npm run typecheck`, `npm run build`, `$env:VITE_DATA_SOURCE='mock'; npx playwright test`, `npm audit --omit=dev`.
Expected: all green; audit 0 vulnerabilities.

- [ ] **Step 5: Commit**

```bash
git add src/pages e2e/visual.spec.ts-snapshots
git commit -m "feat: complete Arena Floor redesign and refresh baselines"
```
