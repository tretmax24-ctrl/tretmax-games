# Known unfinished work

Things explicitly **not implemented** in this slice. Nothing here is faked with dead buttons or fabricated "real" data. The local workspace is the default; the notes below distinguish it from the opt-in Supabase mode.

## Backend & identity

- Supabase mode uses a configured project's schema, RLS, Auth, triggers and rows. It is **opt-in**; the local workspace is still the default and needs no network.
- Supabase Storage and Realtime are not used. Notifications are read from Postgres rows; there is no live push channel. Profile pictures are cropped to a 192 px JPEG in the browser and saved with the local workspace; in Supabase mode they stay on that device and the player row is unchanged.
- No Edge Functions in v1. Owner assignment is a protected server-side SQL operation (or a future Edge Function), not a UI action.
- **Local workspace:** email authentication creates a local session; no passwords are sent or stored. Permissions come from the account role and repository staff/team assignments; there is no client role preview or bypass.
- **Supabase mode:** email/password auth is real, and roles come from `user_roles` plus scoped `staff_assignments` via RLS. Account settings that need server storage are not exposed in this release.
- There is no Supabase-mode E2E suite; Playwright runs against the local workspace only. Supabase-mode coverage is unit/integration tests against an injected client plus the DB smoke checks described in the design doc. The new RLS helpers in migration `0007_rbac_matchups.sql` still need those smoke checks on a real project before production use.

## Tournament engine

- Single-elimination brackets can be generated from registrations and advance as referees approve results; the public bracket shows the configured fixture until a bracket is generated. Publishing standings to external systems is not implemented.
- Registration and check-in are enforced by database triggers in Supabase mode (status, deadline, capacity, existing registration). The local workspace applies the same rules in repository code.
- Tournament creation and status changes work in both modes. Editing existing tournament details, scheduling conflicts and real entry management are not implemented.
- Match result review and dispute triage write real rows and audit entries in Supabase mode, but evidence is a text reference only: there is no file upload/storage or binding ruling system.

## Teams

- Team creation works in both modes; the captain membership invariant is enforced by a trigger in Supabase mode. Invitations, captain transfers and team statistics are not implemented.

## Wallet & payments

- Wallet UI, MTN Mobile Money, Airtel Money, deposits, withdrawals, payouts, refunds and the transaction ledger are **not active**. No financial operation can occur in this build, and no money tables exist.
- Tournament entry fees and prize pools are descriptive configuration only; no money moves.

## Administration

**The Tretmax Ops console is role-aware** in both modes: overview, tournaments, players, matches, finance, content, staff and settings modules, plus the legacy result/dispute/audit tools. Access is derived from seven role categories (Owner/Super Admin, tournament manager, match referee, finance officer, team captain, player and visitor) through `src/lib/rbac.ts`; in Supabase mode staff assignments are scoped by tournament and enforced by RLS.

**Working in the local workspace:** operational overview with derived telemetry, tournament creation and status changes, bracket generation, participant check-in, result submission and referee approval/rejection with review notes, dispute triage with resolution notes, and a local audit trail. Access is derived from the account role and repository assignments.

**Working in Supabase mode:** the same flows read and write Postgres rows (`matches`, `staff_assignments`, `team_members`). Owner assignment is a protected server-side SQL operation; `audit_entries` is append-only via triggers with no client update/delete grant. Lifecycle transitions and completed-match winners are validated by a database trigger, public reads omit unverified scores/evidence, and staff roles can be revoked from the Staff module with the removal appended to the audit log.

**Read-only by design:** finance shows entry-fee/prize-pool configuration with money movement paused; content shows announcements derived from notifications with publishing deferred; settings shows data source, enforcement mode and the permission reference.

**Deferred to later backend phases:** Owner approvals UI, immutable external audit export, file/evidence storage, automated anti-cheat, real notifications to other users, announcements publishing, financial review, and multi-admin concurrency controls. None of these are faked in the current build; each needs server-side schema, storage, or worker support that is deliberately outside this slice.

## Data access detail

- A few screens still import `gameById` / `games` catalogue metadata directly from `src/data/fixtures/games` for option lists and short-name labels. The seeded database rows match those fixtures exactly, so no displayed value is fabricated today. If the database catalogue is later edited independently, those labels will need to move to `repository.getGames()`.

## Polish

- Route-level code splitting, bundle analysis, unit/component tests (Vitest + Testing Library), automated axe-core accessibility checks and Playwright E2E tests at real mobile/tablet/desktop viewport sizes are in place. See `docs/deployment.md` for bundle figures.
- The E2E suite caught and now prevents real defects: horizontal overflow from decorative effects, a missing visible `h1` on the auth screen below the `lg` breakpoint, axe violations for heading order/logo name/unlandmarked notices, and Framer Motion plus Recharts ignoring `prefers-reduced-motion` (chart animations never stopped, which also made screenshots unstable). All motion is now one-shot or interaction-driven, stops under reduced motion, and renders its final state.
- Real-browser axe-core now runs with colour-contrast enabled across mobile/tablet/desktop, closing the jsdom gap. Full-page visual regression baselines are committed for desktop, tablet and mobile, with animations captured at a deterministic reduced-motion frame.
- Automated snapshots cannot replace a full manual WCAG audit, and platform-specific baselines need deliberate regeneration after browser/OS upgrades.
- Still missing: a full manual WCAG audit.

## Phase status

The free-entry application is **feature-complete and handed off**. The only product phase still
waiting is money integration; nothing in this build implements or implies live payments. The exact
seam, the work required when approved, and the release gate are recorded in
[money-integration-handoff.md](money-integration-handoff.md).
