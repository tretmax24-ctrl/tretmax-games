# TRETMAX GAMES

A premium esports platform for players, teams and tournament organisers — starting in Uganda, built to scale internationally.

This repository currently contains the **local-demo vertical slice**: a fully wired player-facing experience backed by a swappable repository layer, with a recommended path to Supabase in Phase 2.

## What works today

- Responsive landing/discovery experience with animated "Chromatic Arena" design system
- Demo authentication with protected player areas
- Player dashboard, profile editing, achievements and tournament history
- Seven supported games with dedicated game pages, rules, formats and per-game leaderboards
- Tournament discovery with search and filters (game, format, status, entry type)
- Tournament detail with registration, check-in, bracket and standings views
- Global/per-game leaderboards with transparent rank-point math and chart visuals
- Teams listing and team creation
- Notifications centre with read/unread state and realtime-style updates
- Local-demo admin command center: operations overview, tournament creation/status control, participant check-ins, result review, dispute triage and an activity log
- Persistent application state via `localStorage` (registrations, check-ins, profile edits, teams, notifications, admin decisions)
- Locally vendored third-party motion assets in `public/motion` (see `public/motion/CREDITS.md`)

## Stack

React 18 · TypeScript · Vite · Tailwind CSS · Framer Motion · TanStack Query · Zustand · Recharts · React Router · Lottie

## Quick start

```bash
npm install
npm run dev
```

Open http://localhost:5173. Use **any valid email** and a **password of 6+ characters** on the Sign in screen. To explore the admin demo, use **Explore demo command center** on that screen, or switch roles from the user menu after signing in.

```bash
npm run build      # typecheck + production build
npm run preview    # serve the production build
npm test           # unit + component + axe-core accessibility tests
npm run e2e        # Playwright responsive + axe a11y + visual snapshots at 3 viewports
npm run analyze    # build with an interactive bundle report in dist/stats.html
```

Screens are route-level code-split; the Lottie player uses the light SVG build and is loaded on demand. Playwright runs against real Chromium at 390px, 768px and 1440px (install browsers with `npx playwright install chromium`). The E2E suite covers responsive layout, runs axe-core with colour-contrast enabled (the jsdom suite cannot evaluate contrast), and compares full-page screenshots against committed baselines. Regenerate baselines deliberately with `npx playwright test e2e/visual.spec.ts --update-snapshots` — screenshots are platform-specific (`*-win32.png` here), so re-baseline when changing OS or Chromium version.

## Important: demo boundaries

- All data is **sample data**, clearly labelled in the UI. It is not real player data.
- Authentication is local-only. There is no server trust and no real RBAC yet.
- Wallet/payments are **not active**. No deposits, withdrawals or payouts occur.
- The admin command center is a **local demo**: the role switch is UI-only, there is no real authorization, no server-side audit log, and no evidence storage. Supabase integration remains planned.

See [docs/known-unfinished.md](docs/known-unfinished.md) for the explicit list.

## Documentation

- [Setup & environment](docs/setup.md)
- [Architecture](docs/architecture.md)
- [Deployment](docs/deployment.md)
- [Known unfinished work](docs/known-unfinished.md)
