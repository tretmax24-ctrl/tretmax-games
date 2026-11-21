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

Copy `.env.example` to `.env`. The app defaults to **mock mode** with no Supabase configuration.

| Variable | Purpose | Default |
| --- | --- | --- |
| `VITE_DATA_SOURCE` | `mock` or `supabase` | `mock` |
| `VITE_SUPABASE_URL` | Supabase project URL | empty |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable (public) key for the dev project | empty |
| `VITE_ENV` | Environment label | `local-demo` |

Supabase mode activates only when `VITE_DATA_SOURCE=supabase` **and** both Supabase values are present. If the flag is set but a value is missing, the app logs a warning and uses `mockRepository`.

**Never place a service-role key, payment secret or any privileged credential in a `VITE_` variable.** Those are embedded in client bundles. Privileged work belongs in Supabase Edge Functions or a server you control.

### Dev project

- Project: `Tretmax Dev` (`cnlspaphnxtrnzaroqnx`), region `eu-west-2`
- URL: `https://cnlspaphnxtrnzaroqnx.supabase.co`
- Publishable key: `sb_publishable_-oh-dAgm796t4ulsrlgx4g_wOWu__Fz`

The seeded demo account is `demo@tretmax.local` / `DemoPass123!`. It maps to player `p_you` and has the `admin` role in `public.user_roles`. This credential is for local development only and grants no access to real player data or money. Sign out from the user menu to invalidate the session.

### Applying migrations

Migrations live in `supabase/migrations/` and are applied in order:

| File | Purpose |
| --- | --- |
| `0001_schema.sql` | Tables, derived views, grants, RLS policies, invariant and audit triggers |
| `0002_hardening.sql` | Pinned `search_path` on functions, extra policy/foreign-key indexes |
| `0003_seed_sample_data.sql` | Seed fixture data as explicitly labelled sample rows |
| `0004_auth_signup.sql` | `auth.users` trigger that creates a player, stats, profile and default `player` role on signup |
| `0005_admin_writes.sql` | Admin tournament grants/policies and admin check-in override for databases that applied the earlier schema |
| `0006_audit_actor.sql` | Fixes the audit writer's actor lookup to use `players.handle` |

All six are already applied to `Tretmax Dev`. For a fresh project, apply them in filename order; the forward-fix migrations are idempotent. Owner assignment has no client path: it is a protected server-side operation (SQL via service role, or a future Edge Function).

## Demo data reset

**Mock mode** stores application state under `tretmax:demo-state:v1` and the auth session under `tretmax:auth:v1` in `localStorage`:

```js
localStorage.removeItem('tretmax:demo-state:v1')
localStorage.removeItem('tretmax:auth:v1')
location.reload()
```

**Supabase mode** keeps the session in Supabase Auth storage and all data in Postgres. Sign out to clear the session; reset sample rows by reapplying the seed migration in a fresh project. Do not delete rows by hand in a shared project.

## Motion assets

Third-party animations live in `public/motion` and are served from `/motion/*`. Their sources and licences are recorded in `public/motion/CREDITS.md`. Review those licences before any commercial deployment.
