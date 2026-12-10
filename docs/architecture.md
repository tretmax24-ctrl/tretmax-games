# Architecture

## Layer boundaries

```
src/pages            screens (routing targets)
src/components       presentation: ui primitives, cards, layout, motion
src/features         (reserved for larger feature modules as they grow)
src/data             repository contract + local-workspace and Supabase implementations + fixtures
src/lib              formatting, validation helpers, ranking math, query client,
                     Supabase client, auth adapter, data-source-aware copy
src/store            Zustand client state (local workspace session or hydrated Supabase profile)
supabase/            migrations (schema, RLS, triggers, seed, auth signup)
```

Screens call `Repository` methods through TanStack Query and never import a concrete implementation. `src/data/index.ts` selects the implementation at module load:

- `mockRepository` — the local workspace implementation (legacy module name): default, browser-only, no network.
- `supabaseRepository` — selected when `VITE_DATA_SOURCE=supabase` and both Supabase env values are present. Incomplete configuration exposes `configurationError` and renders a setup screen; no local fallback is used.

## Data flow

**Local workspace**

1. Component calls `useQuery({ queryKey, queryFn: repository.getX })`.
2. The repository clones fixtures, overlays `localStorage` mutations (`tretmax:demo-state:v1`, session in `tretmax:auth:v1`), simulates latency and returns typed data.
3. Mutations write to `localStorage`, then invalidate affected query keys. Notifications are workspace-global in this mode; recipient identity is carried in title/body text (and, for newly created rows, a `playerId` used by own-data export).
4. Reminder preferences and the 60-second due ticker live in the open tab only (`src/lib/reminders.ts`). No cron/Edge scheduler is configured.
5. The demo wallet/ledger (`src/lib/demoPayments.ts`) is separate local state keyed per player as `tretmax:payments-demo:v1:<playerId>`; a legacy `tretmax:payments-demo:v1` wallet is migrated once to `p_you`. Every stored transaction is read with `settlement: 'prepaid'`; `entry_fee` and `withdrawal` debit, `deposit` and `prize` credit, and a debit above the balance throws before any row is written. Legacy settlement values from earlier browser wallets are normalised to `prepaid` on read, and the displayed balance is the local signed ledger only, not any historical amount that was never debited. `getAllDemoWallets()` lets the finance screen combine local wallets. It never touches repository data, the database or the network.
6. Paid tournament registration in `src/pages/TournamentsPage.tsx` calls `simulateTransaction({ type: 'entry_fee', ... })` for the signed-in player before `registerForTournament`; insufficient balance blocks registration. The entry panel's shortfall buttons call `simulateTransaction({ type: 'deposit', ... })` with `MTN Mobile Money` / `Airtel Money` copy and credit exactly the shortfall without registering. If registration fails after a successful debit, the debit remains in the local ledger (no rollback). No provider SDK or network call is involved.

**Supabase mode**

1. Same query keys and `Repository` methods; only the publishable-key client is used.
2. `supabaseRepository` reads tables/views with Postgres RLS scoping every row to the current Auth user or scoped role. Snake_case rows are mapped to camelCase by exported mappers (e.g. `mapRegistrationRecord`, `mapStandingSnapshot`, `mapApprovalRequest`, `mapVerificationRequest`, `mapOnboardingProgress`).
3. Writes rely on grants, RLS `WITH CHECK` and invariant triggers for registration windows, capacity, check-in eligibility, review transitions, team captaincy, approval state and append-only audit. No rule depends on client-side JS. Client-supplied `isAdmin` hints are ignored by both implementations; join visibility is derived from trusted session/RLS facts.
4. Cross-player notifications are delivered by trusted `SECURITY DEFINER` triggers in migrations `0008`/`0009`. The browser can only insert own-row notifications; RLS-blocked recipient inserts from the client are skipped by design and must not be treated as delivered.
5. Derived values come from rows (`game_summaries`, `leaderboard_entries`, aggregate queries for `AdminMetrics`); no fixture count is authoritative.

## Supabase schema (migrations `0001`–`0019`)

- **Catalogue (`0001`):** `games`, `achievements`, `players`, `player_stats`, `player_game_ids`, `player_achievements`, `teams`, `team_members`. `player_stats.win_rate` is generated. Whole-`bigint` UGX entry-fee/prize-pool columns are descriptive configuration only; there are no wallet, ledger or payment tables.
- **Forward fixes (`0002`–`0007`):** pinned `search_path`, audit actor lookup, admin writes, seeded catalogue, signup trigger/player-role creation, and persisted matches, staff assignments, team memberships with scoped RLS helpers and match lifecycle validation.
- **Team invitations (`0008`):** `team_invitations` (status, invitee/captain, seven-day expiry fields) with captain/invitee RLS, no client DELETE, audit and definer triggers for invitee/captain notifications, accepted-member insertion and captain transfer. `public.teams` UPDATE is revoked and re-granted as `update (captain_id)` with a `to_jsonb(new) - 'captain_id'` guard so no other team column can change.
- **Notification delivery (`0009`):** `notifications.player_id`, `(player_id, created_at desc)` index, stricter own-row INSERT policy, actor-skipping `private.notify_player`, and definer helpers for registration, check-in, result review (pre-review referee via `old.referee_id`), match review and dispute outcomes. `reviewMatchResult` still assigns the acting reviewer; the repository's `match.refereeId ?? reviewerId` fallback only matters to custom callers that pass a different reviewer, while shipped callers are actor-guarded and the trusted trigger uses `old.referee_id`.
- **Rooms/receipts (`0010`):** `room_assignments`, `check_in_receipts` with RLS, pinned definer helpers, deterministic codes and a trigger-only receipt INSERT path — the browser has SELECT only on receipts.
- **Reminders (`0011`):** `reminder_preferences`, `scheduled_reminders` with the functional unique index `uq_scheduled_reminders_dedupe` on `(type, tournament_id, coalesce(match_id, ''), player_id, due_at)` so NULL `match_id` rows dedupe correctly. Supporting lookup indexes are `idx_reminder_preferences_player (player_id)`, `idx_scheduled_reminders_player_due (player_id, due_at)` and `idx_scheduled_reminders_status_due (status, due_at)`. Clients can read/write only their own preferences and read their own reminders; inserts and mark-sent go through granted `schedule_tournament_reminders` / `mark_scheduled_reminder_sent` RPCs. No server scheduler is configured.
- **Tournament operations (`0012`):** versioned tournaments, `tournament_registration_records` (separate from the legacy registration table), capacity reasons/audits, targeted waitlist promotion RPC, match scheduling that syncs the bracket read model, and CSV helpers.
- **Standings (`0013`):** `standings_snapshots` plus a single manager-gated atomic `publish_standings_snapshot` RPC with pinned `search_path`. Snapshots are public-read, immutable, and have no client write grant.
- **Governance approvals (`0014`):** `approval_requests` with pending default, column-limited INSERT grant plus an insert guard trigger and ordered `revoke insert` for upgraded DBs, owner-only decision policy bound to `decided_by`/`decided_at`, dependency cleanup on owner deletion and delete audit written from `OLD`. `payout-config` is a type-only action with no UI or money path.
- **Role expiry / referee guard (`0015`):** `staff_assignments.expires_at`, a partial expiry index, expiry predicates scoped to recreated `private.is_tournament_manager()` / `private.is_match_referee()` helpers and all dependent policies, the granted `public.revoke_expired_staff_assignments()` RPC (which actually deletes expired rows and audits them), and a referee conflict guard.
- **Account privacy / verification (`0016`):** privacy/social columns, case-insensitive handle uniqueness, `verification_requests` with one-pending constraint, review guards, audit/notification triggers and narrow `player_game_ids` write policies. Proof is a text reference only; no document upload column exists.
- **Data rights / onboarding (`0017`):** guarded `deleted_at` columns on `players`/`profiles`, `onboarding_progress` with own-row RLS/grants and a dedicated definer audit writer, deleted-row read filtering, and an anonymise trigger that clears handle/bio/social links, deletes game IDs and blanks notification text. The Auth user row is deliberately retained (soft delete; no privileged Auth admin credential exists). No `avatar_url` column or own-profile UPDATE grant is added.
- **Check-in registration guard (`0018`):** `private.enforce_check_in()` now requires an active registration for the tournament from either legacy `tournament_registrations` rows or `tournament_registration_records` (`registered`/`waitlisted`); the existing `trg_enforce_check_in` trigger is preserved in place and no data is modified.
- **Pending invitation uniqueness (`0019`):** partial unique index `idx_team_invitations_pending_team_invitee` on `(team_id, invitee_id) where status = 'pending'`; stricter than the `0008` trigger because it also covers expired pending rows. Operators must clean existing duplicates before applying, and the index never deletes data silently.
- **Views:** `game_summaries` and `leaderboard_entries`, both `security_invoker = true` so underlying RLS applies.

## Operations, governance and account flows

- `/admin/*` is guarded by `RequireAdmin`; modules are gated by `hasPermission` + `ModuleRoute`, and owner-only legacy tabs (including `/admin/approvals`) by `OwnerRoute`. The eight `AdminModule` values are unchanged. The `Admin dashboard` link appears in the header, account menu and player dashboard only when `admin.view` is derived from the current access facts.
- **Local workspace:** account role and repository staff/team assignments drive permissions; there is no role-override control or one-click escalation. Signing out resets the session role to `player`; restoring an owner session is a manual `tretmax:auth:v1` localStorage edit for local testing only.
- **Supabase mode:** the role is loaded from `public.user_roles` through `loadAuthProfile`, never from `user_metadata` or client state. A `profiles` row with a `player_id` is required; a missing profile rejects sign-in with an explicit actionable error instead of bouncing back to sign-in. Stale auth callbacks are gated so a newer sign-in or sign-out wins, and sign-out clears the query cache. Staff assignments are scoped per tournament. Unauthorised users see "Operations access required" with no way to escalate; roles are server-assigned.
- Audit export (`getAuditExport`, `src/lib/auditExport.ts`) shares `toCsv` with registration/standings/own-data exports; deletion and governance events are appended from `OLD`/definer triggers. There is no impersonation path.
- Owner tournament deletion requires an approved request; the trust boundary is the database trigger, not the client.
- Staff expiry is enforced in scoped helpers; removal is explicit via the granted RPC because no scheduler is configured.
- Verification status is caller-scoped in the UI and RLS-scoped in Supabase mode; own-data export uses the same `toCsv` seam and filters strictly by caller id.
- Account deletion is a soft delete/anonymise. Supabase mode retains the auth user and clears player data; the local workspace additionally removes memberships and registrations.

## Ranking methodology

`src/lib/ranking.ts` defines rank points as:

```
participation bonus = min(tournaments, 50) × 12
win bonus           = wins × 140
consistency bonus   = round(winRate × 4)
```

Tiers: Rising → Gold → Diamond → Master → Grandmaster → Legend. This is deterministic and auditable rather than an arbitrary score. In production, move this calculation into a scheduled server job so it cannot be manipulated client-side. The Supabase `leaderboard_entries` view derives rank from stored `rank_points`, not from this client function.

## Security posture

- Every table in `public` has RLS enabled. Policies use `TO <role>` clauses and `(select auth.uid())` / `(select current_player_id())` predicates; UPDATE policies include `WITH CHECK`. Migrations are applied in frozen filename order: `0002`–`0019` are idempotent forward fixes, while `0001` is a one-time baseline (`create table public.games`) and is not safely re-runnable.
- Public read is limited to catalogue/content and published standings snapshots. User-scoped rows (notifications, preferences, verification, onboarding) and admin rows (submissions, disputes, audit, approvals) are never publicly readable.
- `SECURITY DEFINER` helpers live in `private` or are narrowly granted public RPCs, all with pinned `search_path`; internal helpers are revoked from `public`, `anon` and `authenticated`. No service-role key or privileged credential is present in client code or any `VITE_*` variable.
- Roles live in `user_roles`; ownership lives in `profiles`. `auth.jwt()`/`user_metadata` are never used for authorization.
- Owner role is assignable only through a protected server-side path, never through client state.
- Mapping tests (`src/test/supabase-repository.test.ts`), seam tests (`src/test/data-seam.test.ts`), migration assertions (`src/test/migration-sql.test.ts`) and `src/test/demoSurfaceRemoval.test.ts` guard the repository boundary and absence of client bypasses.
- Payments remain demo: `PAYMENTS_ENABLED = false` is hard-coded, `src/lib/demoPayments.ts` stores player-scoped wallets in `localStorage` only, and no provider SDK, network call, payout, payment table or secret exists.
