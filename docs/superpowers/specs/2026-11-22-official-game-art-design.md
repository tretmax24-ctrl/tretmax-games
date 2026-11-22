# Arena Floor front-end redesign and official game art

Date: 2026-11-22

## Intent

The app reads as a generic dark-gradient dashboard: near-black glass panels, an acid-green accent, identical rounded cards and small fade-up animations everywhere. Replace that with a specific visual identity for a Ugandan competitive mobile-esports platform, and replace the seven gradient/icon game covers with official publisher artwork.

The subject is competitive play: players finding tournaments, registering, checking in and following standings. The audience is young players, team captains and tournament operators. The primary job is to move from “what is happening?” to “I’m in” without friction. The design should feel like an arena floor — physical, local, loud in one place and disciplined everywhere else — not like a template.

## Goals

- Establish the **Arena Floor** identity across the shared shell and all pages: deep pitch green, gold boundary lines, crowd violet, chalk text.
- Bundle official cover art for all seven games and use it wherever a game is represented.
- Make the home hero a real tournament/scoreboard moment from repository data, not invented numbers or decorative orbs.
- Keep the current home sections — ticker, stats, “How it works”, final CTA — and restyle them; do not remove existing links or copy.
- Replace the repeated glass-card kit with a layout that uses court lines, tables and asymmetric grids to carry information.
- Keep every existing behavior, route, data source and permission exactly as it is.
- Meet the bundled Web Interface Guidelines: semantics, labels, focus states, reduced motion, explicit image dimensions, tabular numbers, readable empty/error states.
- Regenerate the committed visual baselines for the new look.

## Non-goals

- No Supabase schema, rows, seed files or data changes.
- No new image-URL columns in `Game` or `Tournament` types.
- No wallet/payment, supervisor/watcher or admin workflow changes.
- No new runtime dependencies. Use the existing React, Tailwind, Lucide, Framer Motion and Google Fonts setup.
- No hotlinking to publisher CDNs.
- No new product copy beyond what is needed for the redesigned navigation, hero states and empty/error messages.

## Anti-goals

- No near-black background with a single acid-green or vermilion accent — that is the current generic look being replaced.
- No all-caps eyebrow above every heading, no `A · B · C` meta strings, no `→` appended to buttons, no numbered markers on unordered content.
- No identical rounded cards with the same border radius and soft shadow at every hierarchy level.
- No fade-and-slide-up on every section and no hover transition on every card.
- No unreadable text over artwork.

## Constraints

- Figma is not connected; the connected image-search integration has no credits. Official sources were found via publisher/brand pages and web search.
- Official game art is third-party copyrighted material. Acceptable for this local/demo build, but `CREDITS.md` must state that public deployment needs permission or licensing review.
- Chess has no single generic official cover for the fixture named simply `Chess`. Use Chess.com official brand/app art as the closest defensible source, over a dark backdrop if square.
- Mock mode remains default; Supabase mode stays opt-in and untouched.
- Visual baselines are platform-specific (`-win32`) and need deliberate regeneration with `--update-snapshots`.
- Reduced-motion behavior and WCAG AA contrast must stay green in the existing axe/E2E suites.

## Resolved builder questions

- **Home hero card is real data.** Use `repository.getTournaments()` through React Query (`queryKeys.tournaments()`), not static illustrative numbers. Selection rule: prefer featured tournaments with status `registration` or `in-progress`, sorted by nearest `startDate`; otherwise fall back to the nearest upcoming tournament. Show the real title, game label, `currentParticipants/maxParticipants` and `checkedInPlayerIds.length` only when `checkInRequired`. Show `CardSkeleton` while loading and a real `EmptyState` with a link to `/tournaments` when none exist. No seed rows are added.
- **Artwork surfaces are explicit.** Use full official art only in `GameCard`, the `GamesPage` detail hero, `TournamentCard`, and the `TournamentsPage` detail hero. Leaderboard filters, dashboard activity, team rows and admin tables keep the existing icon/gradient chips; no full art there. This bounds image payloads and keeps dense tables quiet.
- **Home keeps all current sections.** The ticker, stats, “How it works” and final CTA remain, restyled to the Arena Floor tokens. Only the hero composition changes from orbs to the real tournament card; no links or copy are removed.

## Approaches

### Visual direction

1. **Broadcast Desk** — navy ink, signal orange and aqua; hero is a live scoreboard. Strong, but orange-on-navy still reads like a common sports-dashboard default.
2. **Arena Floor** — chosen by the user in the visual companion. Deep pitch green, gold court lines and crowd violet; heavy display type and a real tournament hero. Specific to competitive mobile gaming in Uganda.
3. **Bracket Sheet** — warm paper, black rules and electric blue; bracket as hero. Distinctive and calm, but too editorial for the live, game-day energy the product needs.

### Artwork delivery

1. **Bundle official art locally** — chosen. Stable offline, works in both data modes, no DB changes, deterministic baselines. Tradeoff: copyrighted files live in the repo and need credits.
2. **Hotlink official URLs** — rejected. Links rot, vary by region and make screenshots unstable.
3. **Official logos over custom backdrops** — rejected as primary; not the requested cover art. Current gradients remain only as fallback.

## Design

### Token system

**Color**

| Token | Hex | Role |
|---|---|---|
| Pitch | `#07120F` | Page background |
| Court | `#0E2019` | Panels and raised surfaces |
| Sideline | `#8FA894` | Muted text and secondary rules |
| Gold | `#F3BA05` | Primary action, active state, boundary lines |
| Crowd | `#7C4DFF` | Featured events and accents |
| Chalk | `#EAF4E8` | Primary text |

Gold carries one job: movement and action. Crowd violet appears only on featured/active items. Sideline grey carries quiet structure. No extra accent colors.

**Type**

- Display and interface headings: **Space Grotesk**, weights 700/500, tight tracking `-0.04em`, line-height ~1.02.
- Body, tables and data: **Inter**, weights 400/500/600, line-height 1.5.
- Numbers in tables and stats use `tabular-nums`.
- Headings use `text-wrap: balance`; no all-caps eyebrows; labels are sentence case.
- One headline can be large and memorable; the rest of the type scale stays quiet.

**Layout**

- Shell: sticky compact header, left-aligned content, max width ~1200px, a thin gold sideline on the left edge of main content. No aurora mesh or noise.
- Home: asymmetric hero (1.4fr headline / .8fr live card), then a games strip using official art, then a tournament table with bracket progress.
- Games: cover-art tiles in a staggered grid, not eight identical cards. Each tile shows title, genre, and a clear action.
- Tournaments: list is a table-like feed with status and progress; detail page uses a bracket spine as the main visual.
- Admin: same tokens and typography, denser tables and status chips. Behavior unchanged.

**Motion**

- One orchestrated page-load reveal: headline, live card and first game tile arrive together once. No per-section fade-up.
- Interaction motion only when it answers an action: menu open, tab switch, modal confirm, tournament registration/confetti.
- All motion honors `prefers-reduced-motion`; animate `transform`/`opacity` only; no `transition: all`.

**Principles**

- The arena is the memorable element; every other surface is quiet.
- Lines carry meaning: gold marks action and active state, thin sideline grey separates information.
- Real content first: game names, formats, match counts and deadlines are the visual material.
- Official art is treated as a stage for the title, not as decoration behind tiny text.

**Wireframes**

Home:

```text
┌──────────────────────────────────────────────┐
│ TRETMAX/GAMES   Games  Tournaments  Leaderboards │
├──────────────────────────────────────────────┤
│ ┌─────────────────────────┬────────────────┐ │
│ │ Season 3 is live        │ LIVE NOW       │ │
│ │ Seven games. One        │ CODM Qualifier │ │
│ │ Ugandan arena.          │ 32/48 checked  │ │
│ │ [Enter a tournament]    │ ██████░░ 66%   │ │
│ └─────────────────────────┴────────────────┘ │
│ GAMES ON THE FLOOR                            │
│ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐  │
│ │ official art tile  │ │ official art tile  │ │
│ └────────┘ └────────┘ └────────┘ └────────┘  │
│ NEXT UP           FORMAT     DEADLINE   SLOT │
│ [real tournament] BR          [real date] 12 │
│ [real tournament] Single      [real date]  8 │
│ TICKER · monthly rev · how it works · CTA     │
└──────────────────────────────────────────────┘
```

The hero card values are placeholders in this sketch only; runtime values come from the repository selection rule above.

Game detail:

```text
┌──────────────────────────────────────────────┐
│ ← Games                          Share       │
│ ┌──────────────────────────────────────────┐ │
│ │ [official game art, dark scrim]          │ │
│ │ Call of Duty: Mobile                     │ │
│ │ Battle Royale / FPS · iOS, Android       │ │
│ └──────────────────────────────────────────┘ │
│ Open tournaments                             │
│ CODM Qualifier 4      Checked in 32/48  →    │
│ Rules   Custom rooms only · No peripherals   │
└──────────────────────────────────────────────┘
```

### Self-critique against generic defaults

- Near-black/acid-green default: replaced with pitch green/gold/violet and a fixed role for each color.
- Cream/serif/terracotta default: not used; subject is night competitive play.
- Broadsheet hairline default: court lines are fewer, thicker and semantic (gold for action, grey for separation).
- SaaS-card kit: replaced with asymmetric hero, art tiles and table-like feeds; surfaces are not all the same radius or shadow.
- Template chrome: no tracked-out all-caps eyebrows, no middle-dot meta chains, no appended arrows, no numbered markers on unordered content.
- Scattered motion: reduced to one load reveal plus action-driven motion.

### Official artwork

- Add `public/games/` with `codm.webp`, `pubgm.webp`, `freefire.webp`, `fc-mobile.webp`, `efootball.webp`, `8ball.webp`, `chess.webp`.
- Add `public/games/CREDITS.md` with source name, source URL and rights note per game.
- Add `src/data/gameArt.ts`: typed map from game ID to local `src`, `sourceUrl` and `sourceName`. Use `import.meta.env.BASE_URL` for the path.
- Source order: GameCard art block, GamesPage hero, TournamentCard banner, TournamentsPage hero. Gradient/pattern/icon remains as fallback.
- `<img>` gets explicit dimensions, `alt=""`, `loading="lazy"` below the fold and high priority above the fold.

### Files likely touched

- `src/index.css` and `tailwind.config.js` for tokens, surfaces, focus and motion cleanup.
- `src/components/layout/AppShell.tsx` for header, footer and court-line shell.
- `src/components/motion/Motion.tsx` for reduced-motion-safe reveal.
- `src/components/cards/GameCard.tsx`, `src/components/cards/TournamentCard.tsx`.
- `src/pages/LandingPage.tsx`, `GamesPage.tsx`, `TournamentsPage.tsx`, `LeaderboardsPage.tsx`, `AuthPage.tsx`, `DashboardPage.tsx`, `ProfilePage.tsx`, `TeamsPage.tsx`, `NotificationsPage.tsx`, `admin/AdminPage.tsx`.
- New `src/data/gameArt.ts`, `public/games/*`, `public/games/CREDITS.md`.
- Visual baselines under `e2e/visual.spec.ts-snapshots/`.

### Web Interface Guidelines remediation

The current UI audit found these concrete gaps. The redesign must clear them, not just restyle around them:

- `index.css:43` add `color-scheme: dark`; add pointer-fine `overscroll-behavior: none`; `:47` add `touch-action: manipulation` and an intentional tap-highlight color.
- `index.css:96` replace `.skip-link` `top` transition with `transform`; `:265` replace `transition-all` on `.btn` with explicit properties; `:278` stop animating `background-position`; `:294` use `:focus-visible` for `.field`.
- `AppShell.tsx:82,129,226` mark decorative icons `aria-hidden`; replace click-only backdrop `<div>` with `<button>`; `:147` add `overscroll-behavior: contain`; `:527` add safe-area insets.
- `GameCard.tsx:30`, `TournamentCard.tsx:58`, `LandingPage.tsx:108`, `AuthPage.tsx:120,127,138`, `primitives.tsx:223,237,295` mark decorative Lucide icons `aria-hidden`.
- `TournamentCard.tsx:42,51`, `LandingPage.tsx:128`, `TournamentsPage.tsx:532` add `min-w-0` plus `truncate`/`line-clamp-*` for long text.
- `LandingPage.tsx:48`, `TournamentsPage.tsx:237`, `primitives.tsx:174,199` add `text-balance`/`text-pretty`; `LandingPage.tsx:84`, `TournamentsPage.tsx:497` add tabular numerals.
- Empty states: `LandingPage.tsx:215,247`, `GamesPage.tsx:66`, `TournamentsPage.tsx:146` need real `EmptyState` components.
- URL state: `GamesPage.tsx:18` scope filter and `TournamentsPage.tsx:39,167` tournament filters/detail tab move to query params.
- `AuthPage.tsx:57` fix heading order; `:113,121,128` add `name`, `autocomplete`, `spellCheck={false}` and `…` placeholders; `:132` inline field errors with focus-first; `:132,133` add `aria-live="polite"`; `:135` show loading state.
- `TournamentsPage.tsx:88-90,129` add input `name`/`autocomplete="off"`, `…` ellipses, `aria-live` for async status, and a real button/link for “Full table”.
- `Motion.tsx:107,169` make `HoloCard` and `Ticker` honor `prefers-reduced-motion`; add pause/stop for the long ticker or remove the infinite loop.
- `primitives.tsx:127,317` replace `transition-all` with explicit properties.

### Verification

- `npm test`, `npm run typecheck`, `npm run build`.
- `npm run e2e` in mock mode; axe, responsive and visual suites must pass.
- Regenerate the 15 visual baselines with `npx playwright test e2e/visual.spec.ts --update-snapshots` after confirming the new look.
- Browser smoke in mock and Supabase modes; confirm no Supabase rows/schema changed and no console errors.
- Manual pass against Web Interface Guidelines: labels, icon buttons, focus states, semantic controls, image dimensions, loading states, `prefers-reduced-motion`, `Intl.*` formatting and no `transition: all`.

## Left to the builder

- Pick the exact official image per title from the publisher/brand pages, favoring current key art.
- Decide crop/focal point and compression per image while keeping names and badges readable.
- Decide whether Chess needs `contain` on a dark backdrop.
- Sequence the component refactors so the shared shell lands first and page-specific work follows.
