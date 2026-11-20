# Setup & environment

## Prerequisites

- Node.js 20+ (verified on Node 24)
- npm 10+

## Install & run

```bash
npm install
npm run dev
```

The dev server binds to `0.0.0.0:5173` so it can be reached from a phone on the same network.

## Environment variables

Copy `.env.example` to `.env` when you are ready to connect Supabase. The current local-demo build does not read these values.

| Variable | Purpose | Used in current build |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Supabase project URL | No |
| `VITE_SUPABASE_ANON_KEY` | Public anon key (safe for client) | No |
| `VITE_ENV` | Environment label | No |

**Never place a service-role key, payment secret or any privileged credential in a `VITE_` variable.** Those are embedded in client bundles. Privileged work belongs in Supabase Edge Functions or a server you control.

## Demo data reset

Application state is stored under `tretmax:demo-state:v1` and the auth session under `tretmax:auth:v1` in `localStorage`. To reset the demo:

```js
localStorage.removeItem('tretmax:demo-state:v1')
localStorage.removeItem('tretmax:auth:v1')
location.reload()
```

## Motion assets

Third-party animations live in `public/motion` and are served from `/motion/*`. Their sources and licences are recorded in `public/motion/CREDITS.md`. Review those licences before any commercial deployment.
