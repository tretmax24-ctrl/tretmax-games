# TRETMAX GAMES

A premium esports platform for players, teams and tournament organisers — starting in Uganda, built to scale internationally.

This repository contains the local-demo vertical slice. It runs entirely in the browser by default (**mock mode**) and can optionally use a real Supabase backend (**Supabase mode**) without changing any UI code. Both modes share the same `Repository` contract.

## What works today

- Responsive landing/discovery experience with a restrained esports design system
- Demo authentication with protected player areas
- Player dashboard, profile editing, achievements and tournament history
- Seven supported games with dedicated game pages, rules, formats and per-game leaderboards
- Tournament discovery with search and filters (game, format, status, entry type)
- Tournament detail with registration, check-in, bracket and standings views
- Single-elimination brackets generated from registrations, with check-in → result submission → referee review → completed lifecycle reflected on the public bracket; unverified scores, evidence and notes stay out of public reads
- Global/per-game leaderboards with transparent rank-point math and chart visuals
- Teams listing and team creation
- Notifications centre with read/unread state and realtime-style updates
- Seven role categories with permission-based access; mock mode includes a role preview for walking through each view
- Crystal Ops admin command center: overview, tournaments, players, matches, finance, content, staff, settings, plus the legacy result/dispute/audit tools; derived analytics, bracket generation, referee review and activity log
- **Opt-in Supabase backend**: real tables, Row Level Security, auth-linked roles, server-enforced tournament rules, and counters derived from real rows
- Persistent application state via `localStorage` in mock mode (registrations, check-ins, profile edits, teams, notifications, admin decisions)
- Locally vendored third-party motion assets in `public/motion` (see `public/motion/CREDITS.md`)

## Stack

React 18 · TypeScript · Vite · Tailwind CSS · Framer Motion · TanStack Query · Zustand · Recharts · React Router · Lottie · Supabase (optional)

## Visual system

The interface uses a restrained esports system: neutral dark surfaces (`#070A0F` canvas, `#0D131C` surface), one champagne accent, semantic success/warning/danger/info colors, Inter for UI and Space Grotesk for display and numeric text, 4/6/8/12 px radii, hairline borders, and 120–180 ms opacity/transform transitions. Decorative emoji, gradient washes, glass panels, blur orbs, conic rings, scan sweeps, cursor holo effects, fake live indicators and invented platform statistics have been removed from product chrome. Lucide SVG icons carry navigation and status semantics, and reduced-motion preferences are honored.

## Quick start

```bash
npm install
npm run dev
```

Open http://localhost:5173. In mock mode, use **any valid email** and a **password of 6+ characters** on the Sign in screen. To explore the admin demo, use **Explore demo command center** on that screen, or switch roles from the user menu after signing in.

```bash
npm run build      # typecheck + production build
npm run preview    # serve the production build
npm test           # unit + component + integration + axe-core accessibility tests
npm run e2e        # Playwright responsive + axe a11y + visual snapshots at 3 viewports
npm run analyze    # build with an interactive bundle report in dist/stats.html
```

Screens are route-level code-split; the Lottie player uses the light SVG build and is loaded on demand. Playwright runs against real Chromium at 390px, 768px and 1440px (install browsers with `npx playwright install chromium`). The E2E suite covers responsive layout, runs axe-core with colour-contrast enabled (the jsdom suite cannot evaluate contrast), and compares full-page screenshots against committed baselines. Regenerate baselines deliberately with `cmd /c "set VITE_DATA_SOURCE=mock && npx playwright test e2e/visual.spec.ts --update-snapshots"` on Windows — screenshots are platform-specific (`*-win32.png` here), so re-baseline when changing OS or Chromium version. E2E runs in mock mode.

## Supabase mode

Mock mode is the default. To use the seeded Supabase dev project, copy `.env.example` to `.env` and set:

```dotenv
VITE_DATA_SOURCE=supabase
VITE_SUPABASE_URL=https://cnlspaphnxtrnzaroqnx.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key from the dev project>
```

Then sign in with the seeded demo account `demo@tretmax.local` / `DemoPass123!`. Its admin role lives in `public.user_roles` on the server; the local "Explore demo command center" bypass is hidden in this mode.

If `VITE_DATA_SOURCE=supabase` is set but either Supabase value is missing, the app logs a warning and falls back to `mockRepository`. Only the **publishable** key is used in the browser. Never put a service-role key, payment secret or any privileged credential in a `VITE_` variable.

See [docs/setup.md](docs/setup.md) for migrations, credentials and environment details.

## Important: demo boundaries

- All displayed content is **sample data**, clearly labelled in the UI. It is not real player data.
- **Mock mode:** authentication and all state are local to your browser. Permissions are simulated from the demo role preview; there is no server trust.
- **Supabase mode:** rows and permissions are real and enforced by Postgres/RLS, but the seeded content is still sample data. Roles come from `user_roles` and scoped staff assignments, never from client state or `user_metadata`.
- The Owner role is server-assigned only; no UI path grants it. The demo role preview is disabled in Supabase mode.
- Finance and content modules are read-only/configuration views; publishing and money movement remain deferred.
- Wallet/payments are **not active**. No deposits, withdrawals or payouts occur, and no money tables exist.
- Tournament entry fees and prize pools are descriptive configuration only — they are never charged.

The free-entry application is feature-complete and waiting for money integration; the seam and
release gate are documented in [docs/money-integration-handoff.md](docs/money-integration-handoff.md).
See [docs/known-unfinished.md](docs/known-unfinished.md) for the explicit list of deferred work.

## Documentation

- [Setup & environment](docs/setup.md)
- [Architecture](docs/architecture.md)
- [Deployment](docs/deployment.md)
- [Known unfinished work](docs/known-unfinished.md)
- [Money integration handoff](docs/money-integration-handoff.md)
- [Supabase integration design](docs/superpowers/specs/2026-11-21-supabase-integration-design.md)
