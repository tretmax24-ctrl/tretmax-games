# Architecture

## Layer boundaries

```
src/pages            screens (routing targets)
src/components       presentation: ui primitives, cards, layout, motion
src/features         (reserved for larger feature modules as they grow)
src/data             repository contract + local implementation + fixtures
src/lib              formatting, validation helpers, ranking math, icons, query client
src/store            Zustand client state (demo auth session)
supabase/            (Phase 2) migrations, RLS policies, edge functions
```

Screens never import fixtures directly. They call `Repository` methods through TanStack Query. This is the seam that lets a Supabase implementation replace `mockRepository` without touching UI code.

## Data flow

1. Component calls `useQuery({ queryKey, queryFn: mockRepository.getX })`.
2. Repository clones fixtures, overlays `localStorage` mutations, simulates latency, returns typed data.
3. Mutations write to `localStorage`, then invalidate affected query keys.

## Admin command center (local demo)

- Route: `/admin/*` (guarded by `RequireAdmin`, which only checks the local demo role flag).
- Screens: `src/pages/admin/AdminPage.tsx` — overview, tournaments, registrations, result review, disputes, activity log.
- Admin reads/writes go through the same `Repository` contract: `getAdminMetrics`, `getAdminTrend`, `getAdminAudit`, `getResultSubmissions`, `reviewResultSubmission`, `getDisputes`, `updateDisputeStatus`, `createTournamentAsAdmin`, `updateTournamentStatus`, `adminCheckIn`.
- Admin mutations persist to `tretmax:demo-state:v1` and append to the local audit trail. No action is authoritative outside the browser.

## Ranking methodology

`src/lib/ranking.ts` defines rank points as:

```
participation bonus = min(tournaments, 50) × 12
win bonus           = wins × 140
consistency bonus   = round(winRate × 4)
```

Tiers: Rising → Gold → Diamond → Master → Grandmaster → Legend. This is deterministic and auditable rather than an arbitrary score. In production, move this calculation into a scheduled server job so it cannot be manipulated client-side.

## Security posture

- Current build: **no server, no real authorization**. The demo role flag is cosmetic.
- Production requirement: Supabase Auth + Row Level Security for all player data, and Edge Functions for every privileged action (tournament adjudication, result verification, payouts, role assignment).
- Owner role must be assignable only through a protected server-side path, never through client state.
- Service-role keys and payment secrets must never appear in client code or `VITE_` variables.
