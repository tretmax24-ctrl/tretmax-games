# Deployment

## Current build (static client)

The app is a client-only Vite build and can be deployed to any static host. By default it uses the local workspace and needs no backend.

```bash
npm test
npm run typecheck
npm run build
git diff --check
git diff --check e491cdc..HEAD
npm audit --omit=dev
cmd /c "set VITE_DATA_SOURCE=local && npx playwright test --config=playwright.debug.config.ts --reporter=line"
```

`npm test` runs unit, component and integration tests plus an axe-core accessibility pass in jsdom. The Playwright command runs real-browser viewport tests at 390px, 768px and 1440px: horizontal-overflow/navigation checks, axe-core with colour-contrast enabled, and full-page visual regression against baselines in `e2e/visual.spec.ts-snapshots/`. It uses the debug config (isolated port 5174) against the local workspace. `npm run e2e` and `npm run analyze` remain convenience scripts but are not the full gate; there is no `lint` script. Visual baselines are platform-specific; regenerate them with `cmd /c "set VITE_DATA_SOURCE=local && npx playwright test e2e/visual.spec.ts --update-snapshots"` on Windows only when a shipped UI change requires it or after a browser/OS upgrade.

Deploy the `dist/` directory. Configure the host to rewrite all SPA routes to `index.html` (needed for `/tournaments/:id` deep links).

Example Nginx rule:

```nginx
location / { try_files $uri $uri/ /index.html; }
```

For Netlify/Vercel/Cloudflare Pages, add a rewrite rule from `/*` to `/index.html`.

## Supabase mode deployment

To point a deployment at a Supabase project, set these build-time environment variables:

```dotenv
VITE_DATA_SOURCE=supabase
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key>
```

Apply all **nineteen** `supabase/migrations/*.sql` files (`0001`–`0019`) in filename order to the target project before deploying. `0007_rbac_matchups.sql` adds persisted matches, staff assignments and team memberships with scoped RLS helpers, append-only audit triggers, match lifecycle/winner validation and referee-scoped bracket writes. `0008`–`0019` add team invitations, other-user notification delivery, rooms/receipts, reminders, tournament operations, standings snapshots, governance approvals/role expiry, account privacy/verification, data rights/onboarding, the check-in active-registration guard and pending-invitation uniqueness. `0018_check_in_registration_guard.sql` requires an active registration for check-in from either legacy `tournament_registrations` rows or the `0012` records table. `0019_pending_invitation_unique.sql` adds a partial unique index on pending invitations; an operator must clean existing duplicate pending rows before applying it, and the index never deletes data silently. `0002`–`0019` are idempotent forward fixes, while `0001` is a one-time baseline (`create table public.games`) and is not safely re-runnable; databases that applied a pre-fix revision of `0014` must re-apply/repair it as described in [setup.md](setup.md). Only the publishable key is embedded in the bundle; a service-role key or payment secret must never be supplied as a `VITE_` variable. If configuration is incomplete, startup fails with a configuration screen rather than silently using the local workspace.

The `/wallet` route, provider placeholders, prize-credit status and finance `Demo ledger` are a **demo shell with no money movement**: wallets are browser-local and player-scoped under `tretmax:payments-demo:v1:<playerId>` (a legacy `tretmax:payments-demo:v1` wallet migrates once to `p_you`), `PAYMENTS_ENABLED` is hard-coded `false`, and no provider SDK, API call, secret, webhook, payout or payment table is deployed. On paid events, `Pay entry fee (demo)` is the only registration action: it debits the signed-in player's demo balance before registration, and insufficient balance blocks registration. When the balance is short, the entry panel shows demo-only `MTN Mobile Money` and `Airtel Money` buttons that credit exactly the shortfall in the local ledger; no provider is connected and no real charge, payout, webhook, secret, SDK or network call is made. These buttons are new UI and are not the display-only `/wallet` placeholders, which remain labelled `coming soon`. If registration fails after a successful demo debit, the local debit is retained (no rollback). Legacy stored settlement rows are read as `prepaid`; the finance `Demo ledger` combines all local wallets and its displayed balances do not include any historical amount that was never debited. Do not interpret it as a live finance feature.

E2E runs against the local workspace and covers permission-gated modules, invitations, rooms/receipts, tournament operations, governance, account settings and demo payment surfaces. Supabase-mode role enforcement is covered by schema/migration and injected-client tests; it still needs the smoke/RLS checks below against the real project.

## Before any production launch

1. Replace the bundled catalogue with production content in the target Supabase project.
2. Provision a dedicated production Supabase project and apply all migrations; verify RLS policies, trigger behaviour and `get_advisors` output.
3. Keep roles in `user_roles` and contextual staff assignments in `staff_assignments`; assign Owner only through a protected server-side path. There is no client role switch in either mode: local sign-out resets the role to `player`, while Supabase roles are server-assigned. Supabase sign-in also requires each Auth user to have a `profiles` row with a `player_id`; otherwise sign-in reports the missing profile explicitly.
4. Move ranking, result verification and privileged role management to Edge Functions or a trusted server.
5. Keep the wallet demo shell and tournament entry deposit prompt visibly labelled as demo, including "Demo only — no money moves. No payment provider is connected." Keep `PAYMENTS_ENABLED = false`. Enable real payments only after provider onboarding (MTN Mobile Money / Airtel Money), reconciliation, security review and relevant legal compliance, and only through the separately approved money-integration phase.
6. Keep font and motion asset notices current (`public/fonts/LICENSES.md`, `public/motion/CREDITS.md`).
7. Run the full verification suite (`npm test`, `npm run typecheck`, `npm run build`, `git diff --check`, `git diff --check e491cdc..HEAD`, `npm audit --omit=dev`, then the Playwright debug-config command above) plus Supabase-mode smoke/RLS checks against the target project.

## Performance notes

Route-level code splitting is enabled: every screen is a separate lazy chunk, and Recharts loads only with the admin/chart views. Motion is authored with Framer Motion and a small CC0 check drawing; there is no separate animation-player dependency. Vendor chunks are split by package so frequently changing app code does not invalidate React, the router, TanStack Query, Framer Motion, Supabase or Lucide in the browser cache.

| Chunk group | Raw / gzip |
| --- | --- |
| Entry (`index`) | 139.45 kB / 41.35 kB |
| App screens (lazy) | 0.6 kB–26.1 kB each |
| `react-vendor` | 143.05 kB / 45.82 kB |
| `motion-vendor` | 111.79 kB / 36.77 kB |
| `supabase-vendor` (eager) | 230.49 kB / 60.03 kB |
| `AdminPage` (lazy, includes Recharts) | 551.07 kB / 143.81 kB |

The Supabase client is still eager because repository selection happens at module load; lazy-loading it would require an asynchronous repository seam. The lazy `AdminPage` chunk exceeds Vite's 500 kB warning threshold because it bundles Recharts; this is a warning only. Run `npm run analyze` to inspect the current graph.
