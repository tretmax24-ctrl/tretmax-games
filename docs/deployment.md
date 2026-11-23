# Deployment

## Current build (static client)

The app is a client-only Vite build and can be deployed to any static host. By default it uses the local workspace and needs no backend.

```bash
npm run build
npm run preview
npm test
npx playwright install chromium   # first time only
npm run e2e
```

`npm test` runs unit, component and integration tests plus an axe-core accessibility pass in jsdom. `npm run e2e` runs real-browser viewport tests at 390px, 768px and 1440px: horizontal-overflow/navigation checks, axe-core with colour-contrast enabled, and full-page visual regression against baselines in `e2e/visual.spec.ts-snapshots/`. `npm run analyze` builds with an interactive bundle report at `dist/stats.html`. Visual baselines are platform-specific; regenerate them with `cmd /c "set VITE_DATA_SOURCE=local && npx playwright test e2e/visual.spec.ts --update-snapshots"` on Windows after intentional UI changes or a browser/OS upgrade. E2E runs against the local workspace.

Deploy the `dist/` directory. Configure the host to rewrite all SPA routes to `index.html` (needed for `/tournaments/:id` deep links).

Example Nginx rule:

```nginx
location / { try_files $uri $uri/ /index.html; }
```

For Netlify/Vercel/Cloudflare Pages, add a rewrite rule from `/*` to `/index.html`.

## Supabase mode deployment

To point a deployment at a Supabase project, set these build-time environment variables:

```dotenv
VITE_DATA_SOURCE=supabase
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key>
```

Apply all seven `supabase/migrations/*.sql` files in filename order to the target project before deploying. Migration `0007_rbac_matchups.sql` adds persisted matches, staff assignments and team memberships with scoped RLS helpers, append-only audit triggers (including role removals), database-side match lifecycle/winner validation, referee-scoped bracket writes, and column grants that keep unverified score/evidence fields out of anonymous reads. Only the publishable key is embedded in the bundle; a service-role key or payment secret must never be supplied as a `VITE_` variable. If configuration is incomplete, startup fails with a configuration screen rather than silently using the local workspace.

E2E runs against the local workspace and covers permission-gated modules and the full match lifecycle from bracket generation to referee approval. Supabase-mode role enforcement is covered by schema/migration and injected-client tests; it needs the smoke/RLS checks below against the real project.

## Before any production launch

1. Replace the bundled catalogue with production content in the target Supabase project.
2. Provision a dedicated production Supabase project and apply all migrations; verify RLS policies, trigger behaviour and `get_advisors` output.
3. Keep roles in `user_roles` and contextual staff assignments in `staff_assignments`; assign Owner only through a protected server-side path. There is no client role switch in either mode.
4. Move ranking, result verification and privileged role management to Edge Functions or a trusted server.
5. Enable real payments only after provider onboarding (MTN Mobile Money / Airtel Money), reconciliation, security review and relevant legal compliance. Keep the wallet visibly inactive until then.
6. Keep font and motion asset notices current (`public/fonts/LICENSES.md`, `public/motion/CREDITS.md`).
7. Run the full verification suite (`npm test`, `npm run typecheck`, `npm run build`, `npm run e2e`, `npm audit --omit=dev`, `git diff --check`) plus Supabase-mode smoke/RLS checks against the target project.

## Performance notes

Route-level code splitting is enabled: every screen is a separate lazy chunk, and Recharts loads only with the admin/chart views. Motion is authored with Framer Motion and a small CC0 check drawing; there is no separate animation-player dependency. Vendor chunks are split by package so frequently changing app code does not invalidate React, the router, TanStack Query, Framer Motion, Supabase or Lucide in the browser cache.

| Chunk group | Raw / gzip |
| --- | --- |
| Entry (`index`) | 99.38 kB / 30.49 kB |
| App screens (lazy) | 0.6 kB–22.1 kB each |
| `react-vendor` | 143.05 kB / 45.82 kB |
| `motion-vendor` | 111.79 kB / 36.77 kB |
| `supabase-vendor` (eager) | 230.49 kB / 60.03 kB |
| `AdminPage` (lazy, includes Recharts) | 520.37 kB / 136.96 kB |

The Supabase client is still eager because repository selection happens at module load; lazy-loading it would require an asynchronous repository seam. The lazy `AdminPage` chunk exceeds Vite's 500 kB warning threshold because it bundles Recharts; this is a warning only. Run `npm run analyze` to inspect the current graph.
