# TRETMAX GAMES

A competition operations platform for players, teams and tournament organisers.

The app runs in one of two explicitly selected modes. **Local workspace** (default) stores sessions and competition records in this browser and needs no network. **Supabase mode** uses the same repository contract with Postgres, RLS and Supabase Auth. Both modes share all screens and permission checks.

## What works today

- Responsive discovery and operations screens with a competition-control visual system
- Protected player areas with local workspace or Supabase authentication
- Player dashboard, profile editing, achievements and tournament history
- Seven games with dedicated pages, formats and per-game leaderboards
- Tournament discovery with search and filters (game, format, status, entry type)
- Tournament detail with registration, check-in, bracket and standings views
- Single-elimination brackets generated from registrations, with check-in → result submission → referee review → completed lifecycle; unverified scores, evidence and notes stay out of public reads
- Global/per-game leaderboards with transparent rank-point math
- Teams listing and team creation
- Notification centre with read/unread state and explicit refresh
- Role-based operations access from account role plus repository staff/team assignments
- Profile pictures cropped in the browser; stored in the local workspace, or on this device in Supabase mode
- Operations console: overview, tournaments, players, matches, finance, content, staff, settings, plus result/dispute/audit tools and a local/server-backed audit trail
- Supabase mode: tables, Row Level Security, auth-linked roles, server-enforced tournament rules, and counters derived from stored rows
- Purposeful, one-shot motion that honours `prefers-reduced-motion`

## Stack

React 18 · TypeScript · Vite · Tailwind CSS · Framer Motion · TanStack Query · Zustand · Recharts · React Router · Supabase (optional)

## Visual and motion system

The interface uses a dense competition-control system: `#070A0F` canvas, `#0D131C` panels, hairline rules, tabular scoreboard numerals, explicit status chips and a single champagne accent. Inter and Oxanium are self-hosted; see `public/fonts/LICENSES.md`. Motion is interaction-driven or a one-shot entrance (≤320 ms, transform/opacity/path length only), never decorative or looping. It stops under `prefers-reduced-motion`, and every animation renders its final state. No emoji are used.

## Quick start

```bash
npm install
npm run dev
```

Open http://localhost:5173. In the local workspace, sign in with any valid email and a password of at least 6 characters. Operations access comes from the account role (`admin`/`owner`) or from repository staff assignments; there is no one-click bypass in the product UI.

```bash
npm run build      # typecheck + production build
npm run preview    # serve the production build
npm test           # unit + component + integration + axe-core accessibility tests
npm run e2e        # Playwright responsive + axe a11y + visual snapshots at 3 viewports
npm run analyze    # build with an interactive bundle report in dist/stats.html
```

Screens are route-level code-split. Playwright runs against real Chromium at 390px, 768px and 1440px (install browsers with `npx playwright install chromium`). The E2E suite covers responsive layout, runs axe-core with colour-contrast enabled, and compares full-page screenshots against committed baselines. Regenerate baselines deliberately with `cmd /c "set VITE_DATA_SOURCE=local && npx playwright test e2e/visual.spec.ts --update-snapshots"` on Windows — screenshots are platform-specific (`*-win32.png` here), so re-baseline when changing OS or Chromium version. E2E runs against the local workspace.

Full verification, in order: `npm test`, `npm run typecheck`, `npm run build`, `npm audit --omit=dev`, `git diff --check`, then `cmd /c "set VITE_DATA_SOURCE=local && npx playwright test --config=playwright.debug.config.ts --reporter=line"` (isolated port 5174, no stale-server reuse). There is no `lint` script in this repository.

## Supabase mode

Copy `.env.example` to `.env` and set:

```dotenv
VITE_DATA_SOURCE=supabase
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key>
```

If `VITE_DATA_SOURCE=supabase` is set but either value is missing, startup fails with a configuration screen; the app never silently uses the local workspace. Only the **publishable** key is used in the browser. Never put a service-role key, payment secret or any privileged credential in a `VITE_` variable.

See [docs/setup.md](docs/setup.md) for migrations and environment details.

## Product boundaries

- Counts, statuses and metrics shown in the UI are computed from repository records or explicit local workspace state.
- The bundled competition catalogue is the seed content for the offline workspace; Supabase mode reads the project's rows.
- Finance and content modules are read-only/configuration views; publishing and money movement are deferred.
- Wallet/payments are **not active**. No deposits, withdrawals or payouts occur, and no money tables exist.
- Tournament entry fees and prize pools are descriptive configuration only — they are never charged.

See [docs/known-unfinished.md](docs/known-unfinished.md) for the explicit list of deferred work.

## Documentation

- [Setup & environment](docs/setup.md)
- [Architecture](docs/architecture.md)
- [Deployment](docs/deployment.md)
- [Known unfinished work](docs/known-unfinished.md)
- [Money integration handoff](docs/money-integration-handoff.md)
- [Supabase integration design](docs/superpowers/specs/2026-11-21-supabase-integration-design.md)
