# Known unfinished work

Explicitly **not implemented** in this local-demo slice. Nothing here is faked with dead buttons or fabricated "real" data.

## Backend & identity

- Supabase project, migrations, RLS policies, Auth, Storage and Realtime are not connected.
- Email authentication is a local demo session; no passwords are sent or stored.
- The admin `role` flag is a **local UI switch only**. It is stored in `localStorage`, is not authorization, and grants no real permissions. Server-side RBAC (including the protected Owner role) does not exist without a backend.
- Account privacy controls are display-only.

## Tournament engine

- Bracket data comes from sample fixtures and is read-only. No automated bracket generation or publishing of verified standings to other players.
- Registration and check-in work locally only, including admin check-in overrides.
- Tournament creation and status changes work locally in the command center. Editing existing tournament details, scheduling conflicts and real entry management are not implemented.
- Result review and dispute triage write local state and audit entries; there is no evidence upload/storage or binding ruling system.

## Teams

- Team creation works locally. Invitations, captain transfers and team statistics are not implemented.

## Wallet & payments

- Wallet UI, MTN Mobile Money, Airtel Money, deposits, withdrawals, payouts, refunds and the transaction ledger are **not active**. No financial operation can occur in this build.
- Tournament entry fees and prize pools shown in the admin form are demo configuration only; no money moves.

## Administration (local demo)

**Working locally:** operational overview with sample telemetry, tournament creation and status changes, participant check-in confirmation, result approval/rejection with review notes, dispute triage with resolution notes, and a local audit trail.

**Still missing:** server-enforced roles and Owner approvals, immutable server-side audit logging, file/evidence storage, automated anti-cheat, real notifications to other users, announcements publishing, financial review, and any multi-admin concurrency controls.

## Polish

- Route-level code splitting, bundle analysis, unit/component tests (Vitest + Testing Library), automated axe-core accessibility checks and Playwright E2E tests at real mobile/tablet/desktop viewport sizes are now in place. See `docs/deployment.md` for bundle figures.
- The E2E suite caught and now prevents real defects: horizontal overflow from the decorative aurora mesh, a missing visible `h1` on the auth screen below the `lg` breakpoint, axe violations for heading order/logo name/unlandmarked demo banner, and Framer Motion plus Recharts ignoring `prefers-reduced-motion` (the ticker and chart animations never stopped, which also made screenshots unstable).
- Real-browser axe-core now runs with colour-contrast enabled across mobile/tablet/desktop, closing the jsdom gap. Full-page visual regression baselines are committed for desktop and mobile, with animations captured at a deterministic reduced-motion frame.
- Automated snapshots cannot replace a full manual WCAG audit, and platform-specific baselines need deliberate regeneration after browser/OS upgrades.
- Still missing: a full manual WCAG audit.
