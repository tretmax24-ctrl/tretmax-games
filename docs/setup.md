# Setup & environment

## Prerequisites

- Node.js 20+ (verified on Node 24)
- npm 10+
- Optional: Supabase CLI if you want to apply migrations locally; the migrations are plain SQL and can also be applied through the Supabase dashboard or MCP.

## Install & run

```bash
npm install
npm run dev
```

The dev server binds to `0.0.0.0:5173` so it can be reached from a phone on the same network.

## Environment variables

Copy `.env.example` to `.env`. The app defaults to the **local workspace** with no Supabase configuration.

| Variable | Purpose | Default |
| --- | --- | --- |
| `VITE_DATA_SOURCE` | `local` (legacy `mock` is accepted) or `supabase` | `local` |
| `VITE_SUPABASE_URL` | Supabase project URL | empty |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable (public) key for the target project | empty |

Supabase mode activates only when `VITE_DATA_SOURCE=supabase` **and** both Supabase values are present. If the flag is set but a value is missing, startup shows a configuration error instead of falling back to the local workspace.

**Never place a service-role key, payment secret or any privileged credential in a `VITE_` variable.** Those are embedded in client bundles. Privileged work belongs in Supabase Edge Functions or a server you control.

### Supabase project

Point `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` at your own project. Obtain the publishable key from the project owner or the Supabase dashboard; no credentials are committed to this repository. Create accounts through the sign-up screen, then assign roles through the protected server-side path — there is no client role upgrade.

Supabase sign-in requires a `profiles` row whose `player_id` points at the player. If that row or `player_id` is missing, sign-in fails with "This account has no player profile. Ask an administrator to restore it before signing in." rather than silently returning to the sign-in screen. Stale auth callbacks are gated so a newer sign-in or sign-out wins, and sign-out clears the query cache.

### Applying migrations

Migrations live in `supabase/migrations/` and are applied in order:

| File | Purpose |
| --- | --- |
| `0001_schema.sql` | Tables, derived views, grants, RLS policies, invariant and audit triggers |
| `0002_hardening.sql` | Pinned `search_path` on functions, extra policy/foreign-key indexes |
| `0003_seed_sample_data.sql` | Seed the starting fixture catalogue for new projects |
| `0004_auth_signup.sql` | `auth.users` trigger that creates a player, stats, profile and default `player` role on signup |
| `0005_admin_writes.sql` | Admin tournament grants/policies and admin check-in override for databases that applied the earlier schema |
| `0006_audit_actor.sql` | Fixes the audit writer's actor lookup to use `players.handle` |
| `0007_rbac_matchups.sql` | Persisted matches, staff assignments, team memberships, scoped RLS helpers and lifecycle validation |
| `0008_team_invitations.sql` | Team invitations, captain-only `captain_id` UPDATE grant, invitee/captain triggers and audit |
| `0009_notification_delivery.sql` | Per-player notification recipient column, own-row INSERT policy, actor skip and trusted delivery triggers |
| `0010_rooms_checkin_receipts.sql` | Room assignments, trigger-only check-in receipts, scoped RLS and audit |
| `0011_reminder_preferences.sql` | Reminder preferences, deduped scheduled rows and granted schedule/mark-sent RPCs |
| `0012_tournament_editing_entries.sql` | Versioned tournament edits, registration records, promotion RPC and scheduling/CSV helpers |
| `0013_standings_snapshots.sql` | Immutable standings snapshots and the atomic publish RPC |
| `0014_governance_approvals.sql` | Owner approvals, gated tournament deletion, dependency cleanup and `OLD`-based delete audit |
| `0015_role_expiry_referee_guard.sql` | Staff expiry, recreated scoped role helpers/policies, revoke RPC and referee conflict guard |
| `0016_account_privacy_verification.sql` | Privacy columns, handle uniqueness, verification requests and review guards |
| `0017_data_rights_onboarding.sql` | Soft delete/anonymise, onboarding progress and dedicated audit writer |
| `0018_check_in_registration_guard.sql` | Active-registration guard for check-in; accepts legacy `tournament_registrations` and `tournament_registration_records` rows |
| `0019_pending_invitation_unique.sql` | Partial unique index on pending invitations; operator must clean existing duplicates before applying, and no data is deleted silently |

Apply all **nineteen** migrations (`0001`–`0019`) in filename order to a fresh project. `0001` is a one-time baseline (`create table public.games`) and is not safely re-runnable; `0002`–`0019` are idempotent forward fixes. Migration numbers are frozen: do not renumber, reuse or edit historical migrations in place. Environments that already applied a pre-fix revision of `0014` must re-apply/repair it through the normal migration workflow so the retrofit default, ordered `revoke insert`, column-limited grant and requester SELECT policy converge. Owner assignment has no client path: it is a protected server-side operation (SQL via service role, or a future Edge Function).

### Local reminders and expired staff roles

- Reminders fire only from the signed-in browser tab's 60-second timer. There is no `pg_cron`, Edge Function or external cron configured; closing the tab stops delivery.
- Staff-role expiry is enforced by scoped manager/referee helpers. In Supabase mode, staff-assignment reads call `public.revoke_expired_staff_assignments()` best-effort; if that RPC fails, client-side expiry filtering remains authoritative. Removing expired rows is still available as an explicit operator action through the granted RPC (or the Staff module UI, which calls it). No scheduler is configured.

## Local workspace reset

The local workspace stores application state under `tretmax:demo-state:v1` and the session under `tretmax:auth:v1` in `localStorage`. Profile pictures are part of the player state; Supabase mode additionally uses `tretmax:avatar:v1` for device-local pictures. Each signed-in player's demo wallet uses the scoped key `tretmax:payments-demo:v1:<playerId>`; a legacy `tretmax:payments-demo:v1` wallet is migrated once to `p_you` and the base key removed. Onboarding dismissal uses `tretmax:onboarding:v1`. Deleting these keys affects **only this browser's local workspace** — no Supabase project data is changed. Paid registration draws only from the signed-in player's demo wallet. When the balance is short, the tournament entry panel shows a demo-only prompt with `MTN Mobile Money` and `Airtel Money` buttons that credit exactly the shortfall in this local ledger; no provider is connected and no real charge, payout, webhook, secret, SDK or network call is made. These buttons are new UI and are not the display-only `/wallet` placeholders, which remain labelled `coming soon`. If registration fails after a successful demo debit, the local debit is retained (no rollback). Legacy stored settlement rows are read as `prepaid`; the displayed balance is the local signed ledger and does not include any historical amount that was never debited. These keys are retained for compatibility with existing offline workspaces; remove the scoped demo key for each player used in this browser:

```js
localStorage.removeItem('tretmax:demo-state:v1')
localStorage.removeItem('tretmax:auth:v1')
localStorage.removeItem('tretmax:avatar:v1')
localStorage.removeItem('tretmax:payments-demo:v1:p_you')
// Repeat for other players, e.g. localStorage.removeItem('tretmax:payments-demo:v1:p_a')
localStorage.removeItem('tretmax:payments-demo:v1') // legacy key, migrated once to p_you
localStorage.removeItem('tretmax:onboarding:v1')
location.reload()
```

Local sign-in always starts with the `player` role and signing out resets any `admin`/`owner` role to `player`. To restore an owner session for local testing only, set `localStorage['tretmax:auth:v1']` to `{"playerId":"p_you","email":"you@example.com","role":"owner","handle":"Operator"}` and reload. This is a manual browser-storage step, not a product control; Supabase roles are assigned on the server.

**Supabase mode** keeps the session in Supabase Auth storage and all data in Postgres. Credential changes (change email/password, sign out other devices) are available only in Supabase mode from `/settings`; local mode stores no password. Profile pictures are the exception: they are cropped locally and never uploaded, because this release has no Storage bucket or picture column. Sign out to clear the session. Do not delete rows by hand in a shared project. Account deletion from `/settings` is a soft delete/anonymise that retains the Auth user row.

## Fonts and motion assets

Fonts are self-hosted in `public/fonts` under the SIL Open Font License; see `public/fonts/LICENSES.md`. Motion is code-authored or uses the CC0 check drawing documented in `public/motion/CREDITS.md`. No CDN fonts or unclear-license animation files are used.
