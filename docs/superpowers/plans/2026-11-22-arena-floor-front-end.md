# Crystal Broadcast Front-End Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the rejected flat green/grid UI with a premium Crystal Broadcast interface: frosted glass, champagne-metal edges, official local game art, and always-on transform/opacity motion.

**Architecture:** A token layer in `src/index.css` and `tailwind.config.js` defines obsidian/glass/ice/champagne surfaces. A local `gameArt` manifest and small art components feed cards and page heroes. Framer Motion plus CSS keyframes provide continuous movement, while OS reduced-motion stops it without hiding content. Product routes, repository interfaces, mock default and Supabase data remain untouched.

**Tech Stack:** React 18, TypeScript, Vite, Tailwind CSS 3, Framer Motion 11, Vitest + Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-22-official-game-art-design.md`

## Global Constraints

- Mock mode remains the default; Supabase mode stays opt-in and untouched.
- Do not change Supabase schema, rows, seed files, migrations, or repository interfaces.
- Do not add payments, wallets, ledgers, supervisor rows, or admin workflow changes.
- No new runtime dependencies.
- Motion is on by default with no in-app opt-in or approval step. `prefers-reduced-motion` remains the accessibility fallback.
- Continuous keyframe/JS animation uses `transform` and `opacity` only. Never use `transition: all`, or animate `background-position`, `top`, `left`, `width`, or `height`.
- Decorative icons and images use `aria-hidden="true"` / `alt=""`; meaningful controls use semantic `<button>`/`<a>` and visible `:focus-visible` states.
- Official art stays local in `public/games/`; `public/games/CREDITS.md` records source URLs and rights.
- E2E and visual baselines run in mock mode: `VITE_DATA_SOURCE=mock`; platform baselines are `-win32`.
- All commits are local. No push and no PR.

## Review Focus

- Long tournament/game names must not clip cards — Task 3 tests `line-clamp-2` and `min-w-0` wrappers.
- Missing or mis-keyed art must not blank a card — Task 2 tests all seven files and manifest keys; Task 3 tests gradient fallback remains behind art.
- Reduced motion must stop Framer Motion, not just CSS — Task 4 tests `Ticker`/`HoloCard` data attributes and reduced-motion branch.
- Filter controls must be labelled, keyboard-operable and shareable — Task 5 tests URL helper parsing/serialization and pressed states.
- Premium motion must not animate layout or background position — Task 1 tests the CSS contract.

---

### Task 1: Crystal Broadcast token layer and global motion contract

**Files:**
- Modify: `src/index.css`
- Modify: `tailwind.config.js`
- Modify: `index.html`
- Test: `src/test/design-tokens.test.ts`

**Interfaces:**
- Consumes: spec palette and motion rules.
- Produces: CSS custom properties `--obsidian`, `--deep`, `--glass`, `--ice`, `--champagne`, `--platinum`; Tailwind colors `ice`, `champagne`, `coral`; theme-color `#05080d`.

- [x] **Step 1: Write the failing token-contract test**

Create `src/test/design-tokens.test.ts` with `node:fs` reads of `src/index.css`, `tailwind.config.js`, and `index.html`. Assert:
  - CSS contains `:root` and exact declarations `--obsidian: #05080d;`, `--deep: #0a1018;`, `--glass: rgba(255, 255, 255, 0.075);`, `--ice: #7ee7ff;`, `--champagne: #d9c6a5;`, `--platinum: #eef4ff;`.
  - CSS does not match `/transition:\s*all/`, `/transition-all/`, or `/background-position/`.
  - CSS contains `@keyframes crystal-drift`, `@keyframes crystal-sheen`, `@keyframes scan-sweep`, and a `@media (prefers-reduced-motion: reduce)` block.
  - Tailwind config contains `ice: '#7ee7ff'`, `champagne: '#d9c6a5'`, and `coral: '#ff6b6b'`, and does not contain `backgroundPosition`, `shimmer`, or `auroraShift`.
  - `index.html` contains `content="#05080d"`.

- [x] **Step 2: Run it to verify it fails**

Run `npm test -- src/test/design-tokens.test.ts`. Expected: FAIL because the files still use the old volt/green palette and shimmer background-position keyframes.

- [x] **Step 3: Implement the Crystal Broadcast token layer**

In `src/index.css`, define the six exact tokens plus legacy aliases used by components (`--ink-950` → obsidian, `--volt` → champagne, `--aqua` → ice, `--ember` → coral, `--text` → platinum). Rebuild gradient tokens with ice/violet/champagne. Restyle `.aurora-mesh` into a glass broadcast backdrop: keep `overflow: clip`, use three blurred orb layers animated by `crystal-drift` (transform only). Restyle `.glass`, `.glass-gradient`, `.surface`, `.interactive`, `.holo`, `.eyebrow`, `.gradient-rule`, `.chip`, `.live-ring`, `.skeleton`, `.scanlines`, `.divider-gradient`, `.numeric`, focus ring, selection, scrollbar, and skip-link. `.btn` and `.field` must use explicit transitions only. `.btn-aurora` gets a `::after` sheen animated by `crystal-sheen` using transform. `.crystal-scan::after` uses `scan-sweep` with transform. `.skeleton::after` replaces background-position shimmer with transform. Keep the existing minimum-contrast utility ramp and reduced-motion block; ensure `prefers-reduced-motion` leaves content visible.

In `tailwind.config.js`, replace color/shadow/background/keyframe/animation definitions with Crystal Broadcast values; remove `shimmer`, `auroraShift`, and any background-position keyframes; add `crift`, `csheen`, and `scan` animations if needed.

In `index.html`, set `theme-color` to `#05080d`.

- [x] **Step 4: Run tests to verify they pass**

Run `npm test -- src/test/design-tokens.test.ts`, then `npm test`, `npm run typecheck`, `npm run build`. Expected: all green, no warnings.

- [x] **Step 5: Commit**

```bash
git add src/index.css tailwind.config.js index.html src/test/design-tokens.test.ts
git commit -m "feat: build Crystal Broadcast token layer"
```

---

### Task 2: Official local artwork manifest and credits

**Files:**
- Create: `src/data/gameArt.ts`
- Create: `src/test/gameArt.test.ts`
- Create: `public/games/CREDITS.md`
- Include existing files: `public/games/codm.jpg`, `pubgm.jpg`, `freefire.jpg`, `fc-mobile.jpg`, `efootball.jpg`, `8ball.jpg`, `chess.jpg`

**Interfaces:**
- Consumes: `GameId` from `@/types`.
- Produces: `gameArt: Record<GameId, { src: string; sourceUrl: string; sourceName: string; packageName: string }>` and `getGameArt(id: string | undefined): GameArt | undefined`.

- [x] **Step 1: Write the failing manifest test**

Create `src/test/gameArt.test.ts`. Use `node:fs` and `node:path`. For each of the seven `GameId` values, assert:
  - `gameArt[id].src` equals the exact `/games/<id>.jpg` path (`fc-mobile.jpg`, `8ball.jpg` included).
  - `existsSync(path.join(process.cwd(), 'public', gameArt[id].src.slice(1)))` is true.
  - `sourceUrl` starts with `https://play.google.com/store/apps/details?id=` and includes the correct package name.
  - `sourceName` is a non-empty publisher/game label.
  - `CREDITS.md` includes all seven source URLs.

- [x] **Step 2: Run it to verify it fails**

Run `npm test -- src/test/gameArt.test.ts`. Expected: FAIL on missing module.

- [x] **Step 3: Implement manifest and credits**

Create `src/data/gameArt.ts` with exact object keys and values. Use package IDs: `com.activision.callofduty.shooter`, `com.tencent.ig`, `com.dts.freefireth`, `com.ea.gp.fifamobile`, `jp.konami.pesam`, `com.miniclip.eightballpool`, `com.chess`. Create `public/games/CREDITS.md` listing each file, official Google Play listing URL, direct `play-lh.googleusercontent.com` source URL, and a note that artwork remains the property of its respective publisher and is used here as official identification/editorial reference.

- [x] **Step 4: Run tests to verify they pass**

Run `npm test -- src/test/gameArt.test.ts`, then `npm test`, `npm run typecheck`, `npm run build`. Expected: all green.

- [x] **Step 5: Commit**

```bash
git add public/games src/data/gameArt.ts src/test/gameArt.test.ts
git commit -m "feat: bundle official game artwork"
```

---

### Task 3: Art backdrops in cards and detail heroes

**Files:**
- Create: `src/components/art/GameArt.tsx`
- Create: `src/test/gameArtRender.test.tsx`
- Modify: `src/components/cards/GameCard.tsx`
- Modify: `src/components/cards/TournamentCard.tsx`
- Modify: `src/pages/GamesPage.tsx`
- Modify: `src/pages/TournamentsPage.tsx`

**Interfaces:**
- Consumes: `gameArt`, `getGameArt` from Task 2; `Game`, `Tournament`, `GameId` from `@/types`.
- Produces: `GameArtBackdrop({ gameId, className?, eager? })` and `GameArtStrip({ className? })`; both render decorative images with `alt=""` and `aria-hidden="true"`.

- [x] **Step 1: Write the failing render tests**

Create `src/test/gameArtRender.test.tsx` and assert:
  - `GameArtBackdrop` with `gameId="codm"` renders `img[src="/games/codm.jpg"][alt=""]` with `aria-hidden="true"` and keeps a gradient fallback element with an inline `background` style.
  - `GameArtStrip` renders seven images using all seven `/games/*.jpg` paths.
  - `GameCard` for the CODM fixture renders its official art image, `alt=""`, and the short-name badge.
  - `TournamentCard` for a fixture renders the art image for `tournament.gameId`, and its title/description elements have `line-clamp-2`; metadata wrapper has `min-w-0`.
  - `GameDetailPage` and `TournamentDetailPage` heroes render the correct art image for their game IDs. Wrap navigational components in `MemoryRouter`; wrap query-driven pages in `QueryClientProvider` with a fresh `QueryClient` and `retry: false`.

- [x] **Step 2: Run it to verify it fails**

Run `npm test -- src/test/gameArtRender.test.tsx`. Expected: FAIL because `GameArt` module does not exist and cards still show icons/gradients.

- [x] **Step 3: Implement art components and integrate**

Create `GameArt.tsx`: `GameArtBackdrop` layers a gradient fallback, the decorative `<img>` (`object-cover`, `loading={eager ? 'eager' : 'lazy'}`), and a dark glass scrim; `getGameArt` drives src and a sensible gradient fallback for unknown IDs. `GameArtStrip` maps the seven fixture games into small art tiles with labels.

Update `GameCard` and `TournamentCard` to use `GameArtBackdrop` in their visual headers, keeping all existing text and links. Add `min-w-0`, `line-clamp-2`, and `tabular-nums`/`numeric` where values are shown. Update `GamesPage` list hero to include `GameArtStrip`; `GameDetailPage` hero to use `GameArtBackdrop` with `eager`. Update `TournamentsPage` list hero to include `GameArtStrip`; detail hero to use `GameArtBackdrop` with `eager`. Keep official art behind readable scrims.

- [x] **Step 4: Run tests to verify they pass**

Run `npm test -- src/test/gameArtRender.test.tsx`, then `npm test`, `npm run typecheck`, `npm run build`. Expected: all green.

- [x] **Step 5: Commit**

```bash
git add src/components/art src/test/gameArtRender.test.tsx src/components/cards src/pages/GamesPage.tsx src/pages/TournamentsPage.tsx
git commit -m "feat: show official art across game surfaces"
```

---

### Task 4: Crystal Broadcast landing hero and always-on motion

**Files:**
- Create: `src/test/crystalMotion.test.tsx`
- Modify: `src/components/motion/Motion.tsx`
- Modify: `src/pages/LandingPage.tsx`
- Modify: `e2e/design.spec.ts`

**Interfaces:**
- Consumes: `GameArtStrip` from Task 3; repository/query data from `@/data`; Crystal Broadcast tokens from Task 1.
- Produces: `ArenaLights()`, `CrystalScan()`, and `CrystalLiveCard({ tournament, game })` from `Motion.tsx`; `Ticker` and `HoloCard` expose `data-motion="on|off"`.

- [x] **Step 1: Write the failing motion tests**

Create `src/test/crystalMotion.test.tsx`:
  - `ArenaLights` renders exactly three spans with `data-crystal-orb` and `aria-hidden="true"`; each has a distinct `data-crystal-orb` value (`ice`, `violet`, `champagne`).
  - `CrystalScan` renders one decorative element with `data-crystal-scan` and `aria-hidden="true"`.
  - `Ticker` renders `data-motion="on"` when `matchMedia` returns `matches: false`, and `data-motion="off"` when it returns `matches: true` for `prefers-reduced-motion: reduce`.
  - `HoloCard` renders `data-motion="on"` by default and `data-motion="off"` under reduced motion.

Append to `e2e/design.spec.ts`:
  - On `/`, `[data-crystal-orb]` has count 3 and `getComputedStyle(el).animationName` is not `none`.
  - `[data-crystal-scan]` exists and its computed `animationName` is not `none`.
  - `[data-motion="on"]` exists on the ticker; with `page.emulateMedia({ reducedMotion: 'reduce' })`, `[data-motion="off"]` exists and orb animationName is `none`.
  - The hero live card contains the title of the first featured fixture tournament (`Volt Kraken Clash`) and not the old hardcoded standings labels.

- [x] **Step 2: Run the tests to verify they fail**

Run `npm test -- src/test/crystalMotion.test.tsx` and `VITE_DATA_SOURCE=mock npx playwright test e2e/design.spec.ts`. Expected: FAIL because the new exports/components do not exist and the hero still uses hardcoded copy.

- [x] **Step 3: Implement motion components and rebuild the hero**

In `Motion.tsx`, add a small `useMotionPreference()` hook that reads `window.matchMedia('(prefers-reduced-motion: reduce)')` and subscribes to changes. Add `ArenaLights` and `CrystalScan` decorative exports. Update `Ticker` to use framer-motion `x` transform only when motion is on; when off, render a static wrapped list. Update `HoloCard` to skip springs/hover lift when motion is off. Add `data-motion` attributes.

In `LandingPage.tsx`, query all tournaments via `queryKeys.tournaments({})`, derive `featured`, `live`, and active counts from real repository data, and replace the circular hero visual with `ArenaLights`, `CrystalScan`, a glass `CrystalLiveCard` driven by `featured[0] ?? live[0]`, and `GameArtStrip`. Replace invented stat values with derived values: games count, active tournament count, summed game player count, live event count. Keep ticker, CTA links, all existing sections, and loading/empty states. Use champagne/ice/gradient-text styling and keep `Reveal` staggering.

- [x] **Step 4: Run tests to verify they pass**

Run `npm test -- src/test/crystalMotion.test.tsx`, `npm test`, `VITE_DATA_SOURCE=mock npx playwright test e2e/design.spec.ts`, `npm run typecheck`, and `npm run build`. Expected: all green.

- [x] **Step 5: Commit**

```bash
git add src/test/crystalMotion.test.tsx src/components/motion/Motion.tsx src/pages/LandingPage.tsx e2e/design.spec.ts
git commit -m "feat: build Crystal Broadcast hero and motion"
```

---

### Task 5: Shell polish, accessibility and shareable filter state

**Files:**
- Create: `src/lib/filters.ts`
- Create: `src/test/filters.test.ts`
- Modify: `src/components/layout/AppShell.tsx`
- Modify: `src/components/ui/primitives.tsx`
- Modify: `src/pages/GamesPage.tsx`
- Modify: `src/pages/TournamentsPage.tsx`
- Modify: `e2e/design.spec.ts`

**Interfaces:**
- Consumes: `CompetitionScope`, `TournamentFilters`, `TournamentStatus`, `DetailTab` types from `@/types` / local detail type.
- Produces: `parseGamesScope(value: string | null): CompetitionScope | 'all'`, `gamesScopeToParam(scope: CompetitionScope | 'all'): string | null`, `parseTournamentFilters(params: URLSearchParams): TournamentFilters & { tab: string | null }`, `tournamentFiltersToParams(filters): URLSearchParams`.

- [x] **Step 1: Write the failing filter tests**

Create `src/test/filters.test.ts` and assert:
  - `parseGamesScope(null)` and `parseGamesScope('team')` return expected values; unknown values return `'all'`.
  - `gamesScopeToParam('all')` is `null`; `gamesScopeToParam('solo')` is `'solo'`.
  - `parseTournamentFilters` reads `search`, `game`, `format`, `status`, `entry`, and `tab`; invalid status/entry/format values are ignored; `tab` is preserved.
  - `tournamentFiltersToParams` omits empty/default values and preserves `game`/`tab`.
  - Round-trip: parse then serialize returns equivalent params.

Append to `e2e/design.spec.ts`:
  - On `/games`, clicking `Team play` sets `?scope=team`; reloading keeps the button pressed via `aria-pressed="true"`.
  - On `/tournaments`, typing into the labelled search field and selecting a game updates `?search=...` and `?game=...`; the result count and filtered cards update.
  - Filter buttons expose `aria-pressed`; the search input has an accessible name; tabs have `role="tablist"`/`role="tab"` and `aria-selected`.

- [x] **Step 2: Run the tests to verify they fail**

Run `npm test -- src/test/filters.test.ts` and `VITE_DATA_SOURCE=mock npx playwright test e2e/design.spec.ts`. Expected: FAIL on missing helpers and URL/a11y assertions.

- [x] **Step 3: Implement filters, shell and a11y polish**

Create `src/lib/filters.ts` with the four exported helpers. Update `GamesPage` and `TournamentsPage` to use `useSearchParams` plus helpers instead of isolated `useState` for filter values; detail tabs use `?tab=`. Add `aria-pressed` to filter buttons, `label htmlFor`/`id` or `aria-label` to search, `role="tablist"`/`role="tab"`/`aria-selected`/`aria-controls` and a labelled `role="tabpanel"` in tournament detail. Add `EmptyState` when a filtered game list is empty. Add `aria-hidden="true"` to purely decorative icons in cards, buttons and shell where the adjacent text already names the control. In `primitives.tsx`, add `numeric` to numeric displays and explicit focus-visible styling; remove any remaining `transition-all`. In `AppShell.tsx`, keep absolute `/admin/overview` links, retain `overflow: clip` from CSS, add champagne hairlines and safe-area padding, and ensure the skip link remains keyboard reachable. Preserve all behavior and data seams.

- [x] **Step 4: Run tests to verify they pass**

Run `npm test -- src/test/filters.test.ts`, `npm test`, `VITE_DATA_SOURCE=mock npx playwright test e2e/design.spec.ts`, `npm run typecheck`, and `npm run build`. Expected: all green.

- [x] **Step 5: Commit**

```bash
git add src/lib/filters.ts src/test/filters.test.ts src/components/layout/AppShell.tsx src/components/ui/primitives.tsx src/pages/GamesPage.tsx src/pages/TournamentsPage.tsx e2e/design.spec.ts
git commit -m "feat: polish shell and shareable filters"
```

---

### Task 6: Visual baselines and full verification

**Files:**
- Update: `e2e/visual.spec.ts-snapshots/*-win32.png`
- No source changes expected.

**Interfaces:**
- Consumes: all prior tasks.
- Produces: refreshed platform-specific baselines and a verification record in the commit message/report.

- [x] **Step 1: Regenerate baselines**

Run `VITE_DATA_SOURCE=mock npx playwright test e2e/visual.spec.ts --update-snapshots`. Expected: 15 screenshots updated for `*-win32.png`.

- [x] **Step 2: Verify the regenerated baselines**

Run `VITE_DATA_SOURCE=mock npx playwright test e2e/visual.spec.ts`. Expected: all baseline tests pass with zero pixel diffs.

- [x] **Step 3: Run full verification**

Run in order: `npm test`, `npm run typecheck`, `npm run build`, `VITE_DATA_SOURCE=mock npx playwright test`, `npm audit --omit=dev`. Expected: 52+ tests pass, typecheck/build clean, full Playwright green with no new high/critical vulnerabilities. Smoke-check `/`, `/games`, `/games/codm`, `/tournaments`, `/tournaments/t_kraken`, and `/admin/overview` in browser; confirm official art, moving lights, correct focus rings, no Supabase changes.

- [x] **Step 4: Commit**

```bash
git add e2e/visual.spec.ts-snapshots
git commit -m "test: refresh Crystal Broadcast visual baselines"
```

Final review uses `superpowers:finishing-a-development-branch`; no push or PR.
