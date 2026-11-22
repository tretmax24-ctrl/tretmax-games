# Known unfinished work

Things explicitly **not implemented** in this slice. Nothing here is faked with dead buttons or fabricated "real" data. Mock mode remains the default; the notes below distinguish it from the opt-in Supabase mode.

## Backend & identity

- Supabase mode is connected to the seeded `Tretmax Dev` project (schema, RLS, Auth, triggers, sample rows). It is **opt-in**; mock mode is still the default and needs no network.
- Supabase Storage and Realtime are not used. Notifications are read from Postgres rows; there is no live push channel.
- No Edge Functions in v1. Owner assignment is a protected server-side SQL operation (or a future Edge Function), not a UI action.
- **Mock mode:** email authentication is a local demo session; no passwords are sent or stored. The admin `role` flag is a local UI switch only and grants no permissions.
- **Supabase mode:** email/password auth is real, and roles come from `user_roles` via RLS. Account privacy controls are still display-only.
- There is no Supabase-mode E2E suite; Playwright runs against mock mode only. Supabase-mode coverage is unit/integration tests against an injected client plus the DB smoke checks described in the design doc.

## Tournament engine

- Bracket data comes from sample fixtures and is read-only. No automated bracket generation or publishing of verified standings to other players.
- Registration and check-in are enforced by database triggers in Supabase mode (status, deadline, capacity, existing registration). Mock mode simulates the same rules locally.
- Tournament creation and status changes work in both modes. Editing existing tournament details, scheduling conflicts and real entry management are not implemented.
- Result review and dispute triage write real rows and audit entries in Supabase mode, but there is no evidence upload/storage or binding ruling system.

## Teams

- Team creation works in both modes; the captain membership invariant is enforced by a trigger in Supabase mode. Invitations, captain transfers and team statistics are not implemented.

## Wallet & payments

- Wallet UI, MTN Mobile Money, Airtel Money, deposits, withdrawals, payouts, refunds and the transaction ledger are **not active**. No financial operation can occur in this build, and no money tables exist.
- Tournament entry fees and prize pools are descriptive sample configuration only; no money moves.

## Administration

**Crystal Ops command center is complete** in both modes: derived operational overview with analytics charts, tournament management and registration check-in, result review, dispute triage, and an activity/audit view.

**Working in mock mode:** operational overview with derived telemetry, tournament creation and status changes, participant check-in confirmation, result approval/rejection with review notes, dispute triage with resolution notes, and a local audit trail.

**Working in Supabase mode:** the same flows read and write Postgres rows. Roles are server-enforced, and `audit_entries` is append-only via triggers with no client update/delete grant.

**Deferred to later backend phases:** Owner approvals UI, immutable external audit export, file/evidence storage, automated anti-cheat, real notifications to other users, announcements publishing, financial review, and multi-admin concurrency controls. None of these are faked in the current build; each needs server-side schema, storage, or worker support that is deliberately outside this slice.

## Data access detail

- A few screens still import `gameById` / `games` catalogue metadata directly from `src/data/fixtures/games` for option lists and short-name labels. The seeded database rows match those fixtures exactly, so no displayed value is fabricated today. If the database catalogue is later edited independently, those labels will need to move to `repository.getGames()`.

## Polish

- Route-level code splitting, bundle analysis, unit/component tests (Vitest + Testing Library), automated axe-core accessibility checks and Playwright E2E tests at real mobile/tablet/desktop viewport sizes are in place. See `docs/deployment.md` for bundle figures.
- The E2E suite caught and now prevents real defects: horizontal overflow from the decorative aurora mesh, a missing visible `h1` on the auth screen below the `lg` breakpoint, axe violations for heading order/logo name/unlandmarked demo banner, and Framer Motion plus Recharts ignoring `prefers-reduced-motion` (the ticker and chart animations never stopped, which also made screenshots unstable).
- Real-browser axe-core now runs with colour-contrast enabled across mobile/tablet/desktop, closing the jsdom gap. Full-page visual regression baselines are committed for desktop and mobile, with animations captured at a deterministic reduced-motion frame.
- Automated snapshots cannot replace a full manual WCAG audit, and platform-specific baselines need deliberate regeneration after browser/OS upgrades.
- Still missing: a full manual WCAG audit.

## Phase status

The free-entry application is **feature-complete and handed off**. The only product phase still
waiting is money integration; nothing in this build implements or implies live payments. The exact
seam, the work required when approved, and the release gate are recorded in
[money-integration-handoff.md](money-integration-handoff.md).
