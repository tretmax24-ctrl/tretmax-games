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

Apply all seven in filename order to a fresh project; the forward-fix migrations are idempotent. Owner assignment has no client path: it is a protected server-side operation (SQL via service role, or a future Edge Function).

## Local workspace reset

The local workspace stores application state under `tretmax:demo-state:v1` and the session under `tretmax:auth:v1` in `localStorage`. Profile pictures are part of the player state; Supabase mode additionally uses `tretmax:avatar:v1` for device-local pictures. These keys are retained for compatibility with existing offline workspaces:

```js
localStorage.removeItem('tretmax:demo-state:v1')
localStorage.removeItem('tretmax:auth:v1')
localStorage.removeItem('tretmax:avatar:v1')
location.reload()
```

**Supabase mode** keeps the session in Supabase Auth storage and all data in Postgres. Profile pictures are the exception: they are cropped locally and never uploaded, because this release has no Storage bucket or picture column. Sign out to clear the session. Do not delete rows by hand in a shared project.

## Fonts and motion assets

Fonts are self-hosted in `public/fonts` under the SIL Open Font License; see `public/fonts/LICENSES.md`. Motion is code-authored or uses the CC0 check drawing documented in `public/motion/CREDITS.md`. No CDN fonts or unclear-license animation files are used.
