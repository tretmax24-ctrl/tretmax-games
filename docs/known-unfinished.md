# Known unfinished work

Nothing here is faked with dead buttons or fabricated "real" data. The local workspace is the default; the notes below distinguish it from the opt-in Supabase mode. This branch ships the post-MVP product surfaces from Tasks 1–9 and 6b, but it is **not** a fully complete product phase: the items under "Explicitly deferred" remain outside this branch.

## What now works (no longer deferred)

- Team invitations, invite responses, revocation, captain transfer, roster management and basic derived team statistics work in both modes (migration `0008`).
- Other-participant notifications are delivered through trusted database triggers in Supabase mode and repository `notify()` in the local workspace (`0009`).
- Room/lobby assignment, join windows, copyable join links, receipt codes and reminder preferences work; join visibility ignores caller `isAdmin` hints (`0010`/`0011`).
- Tournament editing with version checks, entry records, waitlist promotion, bulk check-in, CSV export, scheduling warnings and published immutable standings snapshots work (`0012`/`0013`).
- Governance ships audit CSV/JSON export, owner approvals and gated tournament deletion, scoped staff expiry with a revoke RPC, and referee conflict-of-interest checks (`0014`/`0015`).
- Account settings, text-reference verification requests, own-data export, typed-delete soft delete/anonymise and onboarding progress ship in both modes (`0016`/`0017`). Check-in now enforces an active registration server-side and pending invitations are unique per team/invitee in Supabase mode (`0018`/`0019`).
- The help centre at `/help`, the signed-in `/wallet` demo route and the finance demo ledger are wired and covered by tests and Playwright.
- Supabase sign-in reports a missing `profiles.player_id` with an explicit error instead of bouncing back to sign-in; stale auth callbacks cannot overwrite a newer sign-in or sign-out, and sign-out clears the query cache. Authorized users can reach `/admin/overview` from the header, account menu and player dashboard. Local sign-out resets the session role to `player` (owner recovery is a manual localStorage step for local testing only); Supabase roles are server-assigned.

## Demo/mock-only surfaces

- **Wallet and demo ledger:** `/wallet` shows the signed-in player's wallet from `localStorage` (`tretmax:payments-demo:v1:<playerId>`; a legacy `tretmax:payments-demo:v1` wallet migrates once to `p_you`). Deposits credit and withdrawals debit locally with no payout. Provider rows (`MTN Mobile Money — coming soon`, `Airtel Money — coming soon`) are display-only `<p>` text, not buttons or links. The exact banner is "Demo only — no money moves. No payment provider is connected." `PAYMENTS_ENABLED` is hard-coded `false`; there is no env switch or shipped UI that can enable real payments.
- **Demo entry fee:** on a paid event in the `registering` state, a signed-in, not-yet-registered player sees `Pay entry fee (demo)`, the only registration action. It debits that player's demo balance before calling the real local/Supabase registration method; insufficient balance blocks registration and leaves the ledger unchanged. When the balance is short, the entry panel shows a demo-only prompt with `MTN Mobile Money` and `Airtel Money` buttons that credit exactly the shortfall through the local simulated deposit and leave registration pending until the player selects `Pay entry fee (demo)`. No provider is connected; no real charge, payout, webhook, secret, SDK or network call is made. These buttons are new UI and are not the display-only placeholders on `/wallet`, which remain labelled `coming soon`. If registration fails after a successful demo debit, the local debit is retained (no rollback). Legacy stored settlement rows are read as `prepaid`; the displayed balance is the local signed ledger and does not include any historical amount that was never debited. The flow does not charge real money, and the panel links to `/wallet`. Entry fees and prize pools themselves remain descriptive configuration.
- **Prize credit:** `Prize credited (demo)` is an `aria-live` status derived from the presence of a local `prize` ledger row. No prize is transferred.
- **Finance demo ledger:** `/admin/finance` shows a read-only `Demo ledger` with the combined balance across all local demo wallets and the six newest mock transactions, all with signed amounts. Rows stored with legacy settlement values are read as `prepaid`; the displayed balance is the local signed ledger and does not include any historical amount that was never debited. No provider, payout or real balance is connected.
- **Reminders:** preferences and due reminders live in the open tab's 60-second timer and browser storage. No scheduler, cron or Edge Function runs when the tab is closed.
- **Evidence and identity proof:** match evidence and verification proof are text references only. There is no file upload, object storage or identity-document capture.
- **Avatar overlay:** profile pictures are cropped to a 192 px JPEG in the browser and stored locally (`tretmax:avatar:v1`). In Supabase mode they stay on that device; the player row has no `avatar_url` column and no Storage bucket.
- **Lobby passwords:** room assignments carry only a password *reference* (`lobbyPasswordRef`) for the organiser. No plaintext password is stored or displayed.
- **Offline workspace data:** all catalogue content, metrics and history in local mode are seeded fixtures plus browser-local mutations, not data from a live service.
- **Legacy local notifications:** notifications saved before recipient scoping may have no `playerId`; they remain visible in the workspace feed but are deliberately excluded from own-data exports.

## Explicitly deferred

These are deliberate non-goals of this branch, not hidden dead controls:

1. **Server-side reminder scheduler** (`pg_cron`, Edge Function or external cron — none configured). Only the local-tab timer fires reminders.
2. **Supabase Storage avatar upload** and any player-row avatar column.
3. **Privacy, terms and cookie-consent pages**, plus real password-reset emails.
4. **Automated anti-cheat basics beyond referee conflict-of-interest**: duplicate-account detection and suspicious-result patterns are not implemented.
5. **Live payments / money integration**: no provider SDK, API call, webhook, payout, refund, KYC/tax flow, money table or privileged finance action. See [money-integration-handoff.md](money-integration-handoff.md); the release gate stays PAUSED.
6. **Evidence file upload** and binding ruling systems.
7. **Team chat, push and email notification channels.** Support is a `mailto:` link; there is no in-app ticket system.
8. **Alternate bracket formats** (only single-elimination is generated).
9. **Supabase-mode E2E and real-project RLS smoke checks.** Playwright runs against the local workspace only. Migration SQL is verified by structural assertions and injected-client unit tests, not by applying it to a live Postgres/Supabase project. This includes the `0007` scoped helpers and the award/expiry/approval paths through `0019`.
10. **Full manual WCAG audit.** Automated axe-core checks at 390/768/1440 px and committed visual baselines are in place, but they do not replace a manual audit.
11. **Republishing a new standings version, announcements publishing, impersonation, and multi-admin concurrency controls.** One immutable snapshot per tournament is intentional.

## Triaged minor notes (accepted/deferred, non-blocking)

| ID | Note | Ruling and where it is recorded |
| --- | --- | --- |
| W-1 | Shared `formatCurrency` renders zero as `Free` outside the wallet | ACCEPTED: the wallet itself renders `UGX 0`; the shared helper is used by other call sites and was left unchanged to avoid unrelated copy churn. Evidence: `524d8bf`, `src/test/walletPage.test.tsx`. Here. |
| T1-1 | Expired-invite status persistence and duplicate-pending semantics differ between local and Supabase modes | DEFERRED: both reject late responses and the Task 2 UI derives display state from `expiresAt`, not an `expired` row; aligning storage semantics needs a forward migration and re-test. Evidence: `src/data/mockRepository.ts`, `src/data/supabaseRepository.ts`, `src/test/teamInvitations.test.ts`. Here. |
| T1-2 | Invitation `created_at`/`expires_at` are client-supplied; the DB does not enforce the seven-day lifetime | ACCEPTED with risk: repository callers always supply a seven-day expiry, but a direct API client could supply another value. Fix requires a new forward migration (never edit `0008` in place). Here. |
| T1-3 | Injected fake client initially could not model RLS-filtered zero-row updates | FIXED in `f15a38f`: affected-row checks plus four negative tests. No longer a limitation. |
| T1-4 | Migration test asserts the captain-transfer guard body but not that its trigger stays `before update on public.teams` | DEFERRED: SQL trigger wiring is present in `0008` and re-runnable; adding the assertion would be a test-only change with no shipped behaviour impact. Here. |
| T2-1 | Multiple unread rows share the accessible name "Mark read" | DEFERRED: the button is inside its row and E2E/axe coverage is green; adding per-item `aria-label` could break existing name-based E2E locators. Here. |
| T3-1 | `src/test/helpPage.test.tsx` asserts the `/help` route against `App.tsx` source text | ACCEPTED: a source-text guard is brittle but cheap; the real public-route guarantee is covered by the Playwright `/help` load and axe tests. Here. |
| T4-1 | Migration SQL is structurally asserted, not executed against live Postgres | DEFERRED: no local DB harness; covered by explicit item 9 above. |
| T7-1 | Supabase `promoteRegistration` calls client `notify` after the RPC already notifies; promotion RPC does not re-check capacity; one RPC-error negative case missing | DEFERRED: redundant client notification is suppressed by RLS/self-skip and causes no duplicate delivery; capacity is validated by the repository path. Non-blocking hardening. Here. |
| T8-1 | SQL fixes edited `0014` in place; DBs that applied pre-fix `0014` need migration repair/reapply | ACCEPTED with risk: `21c7bd1` adds retrofit statements for default/grants, but an already-applied pre-fix migration must be re-applied through the normal migration workflow. Documented in [setup.md](setup.md). |
| T9-1 | Legacy unscoped local notifications stay in the feed but are excluded from exports | ACCEPTED: strict caller-id filtering protects exports; no notification feed filtering was added intentionally. Here. |
| 6b-1 | Two insufficient-balance Playwright tests use generic `alert` locators rather than `data-entry-fee-status` | DEFERRED: the status hook exists and is asserted by component tests; E2E is green and the locator is only a test-maintenance concern. Here. |
| T3-2 | The `mailto:support@tretmax.games` alias was chosen because no official support address was supplied | ACCEPTED: the support action works and is visible in `/help` and [README.md](README.md); replace the alias only if the project publishes a different address. No dead control is involved. |
| T3-3 | One intermittent tablet `/` colour-contrast failure was observed during the Help task; an isolated retry passed | ACCEPTED: the current full Playwright suite is green at 390/768/1440 px; track it only if it recurs. This is a test flake concern, not a shipped defect. |
| T4-6 | `reviewMatchResult` keeps `match.refereeId = reviewerId`, leaving a `match.refereeId ?? reviewerId` fallback for custom callers while the DB trigger reads `old.referee_id` | ACCEPTED: shipped callers pass the acting player, the client actor guard suppresses self-notifications, and the trusted DB path notifies the pre-review referee. Only a custom caller supplying a different reviewer could observe the fallback difference. |
| T5-4 | Non-eligible viewers can get `not-eligible` or `not-assigned` depending on derived access facts | ACCEPTED: both paths return empty `roomId`/`joinLink` and are safe; caller-supplied `isAdmin` hints are ignored. No private room field is exposed. |
| 6b-3 | `/admin/finance` is deliberately excluded from the generic "no demo framing" test loop | ACCEPTED: that screen has explicit read-only and demo-surface assertions instead; the exclusion is intentional and covered by component and E2E tests. |
| T10-6 | Pre-existing `AdminPage` >500 kB build warning and Vitest jsdom environment-creation performance hint | ACCEPTED: both are advisory only; `npm run build`, `npm test` and full Playwright pass. Do not silence them as part of the docs accuracy work. |
| R-1 | Check-in FK still targets legacy registrations | DEFERRED: `tournament_check_ins` still foreign-keys to `tournament_registrations` from `0001`. Although `0018` accepts records-table registrations in the guard, records-only registrations cannot check in until FK convergence/RPC work lands. Here. |
| R-2 | `0019` pending-invitation uniqueness is stricter than the `0008` trigger | ACCEPTED with operator step: `0008` rejects only duplicates whose `expires_at > now()`, while the `0019` partial unique index covers all pending rows. Existing duplicates must be cleaned before applying; the index never deletes data silently. Here. |
| R-3 | Mode-aware Supabase SDK loading is deferred | DEFERRED: the Supabase client is still eager at module load, so local builds retain the ~230 kB `supabase-vendor` chunk. Lazy-loading it needs an asynchronous repository seam; see [deployment.md](deployment.md). |
| R-4 | Team registration and self-service cancellation are deferred | DEFERRED to data-layer work; no shipped control claims them. Here. |

## Phase status

The post-MVP application surfaces are implemented and verified in this branch, but the phase is **not** fully complete: every item in "Explicitly deferred" remains open, and money integration stays PAUSED. The exact future seam and release gate are recorded in [money-integration-handoff.md](money-integration-handoff.md).
