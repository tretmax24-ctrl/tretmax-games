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
- Immutable published standings snapshots with a public `/standings/:snapshotId` view, CSV export and required bracket copy
- Tournament editing with version checks, authoritative registration records, waitlist promotion, bulk check-in, registration CSV export and scheduling-conflict warnings
- Teams listing, team creation, captain-managed invitations, roster changes, captain transfer and basic derived team statistics
- Public help centre at `/help` with a searchable six-topic FAQ and a `mailto:support@tretmax.games` support entry
- Notification centre with read/unread state, explicit refresh and real recipient delivery for registration, check-in, results, disputes and team events (trusted database triggers in Supabase mode; RLS-blocked cross-player inserts from the browser are deliberately skipped)
- Room/lobby assignment, join windows, copyable join links and once-per-player check-in receipts; join visibility is derived from trusted session/RLS facts and ignores any caller-supplied `isAdmin` hint
- Reminder preferences with a local-tab 60-second due ticker (no server scheduler is configured in this release)
- Governance: filtered audit CSV/JSON export, owner-gated approvals and tournament deletion, scoped staff expiry with an explicit revoke RPC, and referee conflict-of-interest checks
- Account settings at `/settings`: profile privacy, text-reference verification requests, own-data JSON/CSV export, typed-delete soft delete/anonymise, and a dashboard onboarding checklist
- Global/per-game leaderboards with transparent rank-point math
- Role-based operations access from account role plus repository staff/team assignments; the eight `AdminModule` values are unchanged and owner-only approvals/legacy tabs sit behind `OwnerRoute`. When the derived `admin.view` permission is granted, the `Admin dashboard` link appears in the header, account menu and player dashboard
- Profile pictures cropped in the browser; stored in the local workspace, or on this device in Supabase mode
- Operations console: overview, tournaments, players, matches, finance, content, staff, settings, plus result/dispute/audit/approval tools and a local/server-backed audit trail
- Supabase mode: tables, Row Level Security, auth-linked roles, scoped `SECURITY DEFINER` helpers, server-enforced tournament rules, and counters derived from stored rows
- **Demo-only payments surfaces:** a signed-in `/wallet` route scoped to the signed-in player with deposit/withdrawal simulation (withdrawal is a local debit with no payout), display-only provider placeholders, prize-credit status, wallet-only paid registration with an insufficient-balance demo deposit prompt, and a read-only finance demo ledger that combines all local wallets. All of these are local/mock state, not money movement.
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

Open http://localhost:5173. In the local workspace, sign in with any valid email and a password of at least 6 characters. Operations access comes from the account role (`admin`/`owner`) or from repository staff assignments; there is no one-click bypass in the product UI. Local sign-out resets the session role to `player`; restoring an owner session for local testing is a manual `localStorage['tretmax:auth:v1']` edit described in [docs/setup.md](docs/setup.md), not a product control. Supabase roles are assigned on the server.

```bash
npm run build      # typecheck + production build
npm run preview    # serve the production build
npm test           # unit + component + integration + axe-core accessibility tests
npm run e2e        # Playwright responsive + axe a11y + visual snapshots at 3 viewports
npm run analyze    # build with an interactive bundle report in dist/stats.html
```

## GitHub Pages

The `Deploy to GitHub Pages` workflow publishes this repository to
`https://tretmax24-ctrl.github.io/tretmax-games/` after each push to `main`.
In the repository settings, set **Pages → Build and deployment → Source** to
**GitHub Actions**. The workflow builds in local-demo mode until both repository
Actions variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are
configured; these are public client configuration values, never service-role
keys. Add the Pages URL (including `/settings`) to Supabase Auth's allowed
redirect URLs before using password recovery or OAuth on the Pages site.

Screens are route-level code-split. Playwright runs against real Chromium at 390px, 768px and 1440px (install browsers with `npx playwright install chromium`). The E2E suite covers responsive layout, runs axe-core with colour-contrast enabled, and compares full-page screenshots against committed baselines. Regenerate baselines deliberately with `cmd /c "set VITE_DATA_SOURCE=local && npx playwright test e2e/visual.spec.ts --update-snapshots"` on Windows — screenshots are platform-specific (`*-win32.png` here), so re-baseline when changing OS or Chromium version. E2E runs against the local workspace.

Full verification, in order: `npm test`, `npm run typecheck`, `npm run build`, `git diff --check`, `git diff --check e491cdc..HEAD`, `npm audit --omit=dev`, then `cmd /c "set VITE_DATA_SOURCE=local && npx playwright test --config=playwright.debug.config.ts --reporter=line"` (isolated port 5174, no stale-server reuse). `npm run e2e` above is a convenience script; the full gate uses the debug config. There is no `lint` script in this repository.

## Supabase mode

Copy `.env.example` to `.env` and set:

```dotenv
VITE_DATA_SOURCE=supabase
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key>
```

If `VITE_DATA_SOURCE=supabase` is set but either value is missing, startup fails with a configuration screen; the app never silently uses the local workspace. Only the **publishable** key is used in the browser. Never put a service-role key, payment secret or any privileged credential in a `VITE_` variable.

Supabase sign-in requires a `profiles` row with a `player_id` for the Auth user. If the profile row or its `player_id` is missing, sign-in fails with "This account has no player profile. Ask an administrator to restore it before signing in." instead of silently bouncing back to the sign-in screen. Stale auth callbacks are gated so a newer sign-in or sign-out wins, and signing out clears the query cache so another account cannot see cached data.

See [docs/setup.md](docs/setup.md) for migrations and environment details.

## Product boundaries

- Counts, statuses and metrics shown in the UI are computed from repository records or explicit local workspace state.
- The bundled competition catalogue is the seed content for the offline workspace; Supabase mode reads the project's rows.
- Finance and content modules are read-only/configuration views; publishing and money movement are deferred.
- The `/wallet` route, the `MTN Mobile Money — coming soon` / `Airtel Money — coming soon` placeholders, deposit/withdrawal simulation, prize-credit status and the finance `Demo ledger` are **demo/mock only**. Each signed-in player's demo wallet is stored in browser `localStorage` under `tretmax:payments-demo:v1:<playerId>`; a legacy `tretmax:payments-demo:v1` wallet is migrated once to `p_you`. `PAYMENTS_ENABLED` is hard-coded `false` with no environment switch or shipped UI able to turn it on. The wallet banner reads "Demo only — no money moves. No payment provider is connected."
- No payment provider, SDK, API call, secret, webhook, payout, refund, money table or privileged finance action exists. Tournament entry fees and prize pools remain descriptive configuration. On paid events, `Pay entry fee (demo)` is the only settlement path: it debits the signed-in player's demo balance before registration, and insufficient balance blocks registration. When the balance is short, the entry panel shows a demo-only prompt with `MTN Mobile Money` and `Airtel Money` buttons that credit exactly the shortfall through the local simulated deposit. No provider is connected; no real charge, payout, webhook, secret, SDK or network call is made. These buttons are new UI and are not the display-only placeholders on `/wallet`, which remain labelled `coming soon`. If registration fails after a successful demo debit, the local debit is retained (no rollback). Legacy stored settlement rows are read as `prepaid`; the displayed balance is the local signed ledger and does not include any historical amount that was never debited. Withdrawal simulation is only a local debit with no payout.
- Supabase Storage avatar upload, privacy/terms pages, automated anti-cheat beyond referee conflict checks, evidence file upload, chat/push/email, alternate bracket formats and a server-side reminder scheduler remain deferred. See [docs/known-unfinished.md](docs/known-unfinished.md).

See [docs/known-unfinished.md](docs/known-unfinished.md) for the explicit list of deferred work.

## Documentation

- [Setup & environment](docs/setup.md)
- [Architecture](docs/architecture.md)
- [Deployment](docs/deployment.md)
- [Known unfinished work](docs/known-unfinished.md)
- [Money integration handoff](docs/money-integration-handoff.md)
- [Supabase integration design](docs/superpowers/specs/2026-11-21-supabase-integration-design.md)
