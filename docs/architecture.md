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

Screens call `Repository` methods through TanStack Query and never call a concrete implementation. `src/data/index.ts` selects the implementation at module load:

- `mockRepository` — the local workspace implementation (legacy module name): default, browser-only, no network.
- `supabaseRepository` — selected when `VITE_DATA_SOURCE=supabase` and both Supabase env values are present. Incomplete configuration exposes `configurationError` and renders a setup screen; no local fallback is used.

## Data flow

**Local workspace**

1. Component calls `useQuery({ queryKey, queryFn: repository.getX })`.
2. The repository clones fixtures, overlays `localStorage` mutations, simulates latency, returns typed data.
3. Mutations write to `localStorage`, then invalidate affected query keys.

**Supabase mode**

1. Same query keys and `Repository` methods.
2. `supabaseRepository` reads tables/views with the publishable-key client. Postgres RLS scopes every row to the current Auth user or role.
3. Writes are single inserts/updates; invariant triggers enforce registration windows, capacity, check-in eligibility, review transitions and audit append. No rule depends on client-side JS.
4. Derived values are computed from rows — `game_summaries` and `leaderboard_entries` views, registration/check-in counts, and aggregate queries for `AdminMetrics`. No fixture count is treated as authoritative.

## Supabase schema

- **Catalogue:** `games`, `achievements`, `players`, `player_stats`, `player_game_ids`, `player_achievements`, `teams`, `team_members`.
- **Tournaments:** `tournaments`, `tournament_registrations`, `tournament_check_ins`, `bracket_matches`, `standings`. Join tables replace the old string arrays.
- **Identity and content:** `profiles` (Auth user → player), `user_roles`, `notifications`, `activity_items`.
- **Admin:** `result_submissions`, `disputes`, `audit_entries`.
- **Views:** `game_summaries` and `leaderboard_entries`, both `security_invoker = true` so underlying RLS applies.

`player_stats.win_rate` is a generated column. Money columns are whole `bigint` UGX with an explicit currency code; no wallet, ledger or payment tables exist.

## Operations console

- Route: `/admin/*` (guarded by `RequireAdmin`).
- Screens: `src/pages/admin/AdminPage.tsx` — overview, tournaments, registrations, result review, disputes, activity log.
- Admin reads/writes use the same `Repository` methods in both modes.
- **Local workspace:** the account role and repository staff/team assignments drive permissions. There is no role-override control or one-click escalation.
- **Supabase mode:** the role is loaded from `public.user_roles` through `loadAuthProfile`, never from `user_metadata` or client state. Non-admin users see "Operations access required" with no way to escalate. `user_roles` has no client INSERT/UPDATE/DELETE grant, and `audit_entries` is append-only via triggers.

## Ranking methodology

`src/lib/ranking.ts` defines rank points as:

```
participation bonus = min(tournaments, 50) × 12
win bonus           = wins × 140
consistency bonus   = round(winRate × 4)
```

Tiers: Rising → Gold → Diamond → Master → Grandmaster → Legend. This is deterministic and auditable rather than an arbitrary score. In production, move this calculation into a scheduled server job so it cannot be manipulated client-side. The Supabase `leaderboard_entries` view derives rank from stored `rank_points`, not from this client function.

## Security posture

- Every table in `public` has RLS enabled. Policies use `TO <role>` clauses and `(select auth.uid())` / `(select current_player_id())` predicates; UPDATE policies include `WITH CHECK`.
- Public read is limited to catalogue/content tables. User-scoped rows (notifications, profiles, roles) and admin rows (submissions, disputes, audit) are never publicly readable.
- No `SECURITY DEFINER` function in `public`; the audit writer lives in `private` with a pinned `search_path` and no client grant.
- Roles live in `user_roles`; ownership lives in `profiles`. `auth.jwt()`/`user_metadata` are never used for authorization.
- Owner role is assignable only through a protected server-side path, never through client state.
- Service-role keys and payment secrets must never appear in client code or `VITE_` variables.
- Mapping tests (`src/test/supabase-repository.test.ts`) and static seam tests (`src/test/data-seam.test.ts`, `src/test/demoSurfaceRemoval.test.ts`) guard the repository boundary and absence of client bypasses.
