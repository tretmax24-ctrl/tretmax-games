# Deployment

## Current build (static demo)

The app is a client-only Vite build and can be deployed to any static host. By default it uses the in-browser mock repository and needs no backend.

```bash
npm run build
npm run preview
npm test
npx playwright install chromium   # first time only
npm run e2e
```

`npm test` runs unit, component and integration tests plus an axe-core accessibility pass in jsdom. `npm run e2e` runs real-browser viewport tests at 390px, 768px and 1440px: horizontal-overflow/navigation checks, axe-core with colour-contrast enabled, and full-page visual regression against baselines in `e2e/visual.spec.ts-snapshots/`. `npm run analyze` builds with an interactive bundle report at `dist/stats.html`. Visual baselines are platform-specific; regenerate them with `npx playwright test e2e/visual.spec.ts --update-snapshots` after intentional UI changes or a browser/OS upgrade. E2E runs in mock mode.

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

Apply `supabase/migrations/*.sql` in filename order to the target project before deploying. Only the publishable key is embedded in the bundle; a service-role key or payment secret must never be supplied as a `VITE_` variable. If configuration is incomplete, the app warns and falls back to mock mode rather than running a half-configured client.

## Before any production launch

1. Replace seeded sample data with real content and remove the persistent sample-data banners/notes.
2. Provision a dedicated production Supabase project and apply all migrations; verify RLS policies, trigger behaviour and `get_advisors` output.
3. Keep roles in `user_roles`; assign Owner only through a protected server-side path. Never add a client role switch.
4. Move ranking, result verification and privileged role management to Edge Functions or a trusted server.
5. Enable real payments only after provider onboarding (MTN Mobile Money / Airtel Money), reconciliation, security review and relevant legal compliance. Keep the wallet visibly inactive until then.
6. Review third-party motion asset licences in `public/motion/CREDITS.md`.
7. Run the full verification suite (`npm test`, `npm run typecheck`, `npm run build`, `npm run e2e`, `npm audit --omit=dev`) plus Supabase-mode smoke/RLS checks against the target project.

## Performance notes

Route-level code splitting is enabled: every screen is a separate lazy chunk, and Recharts loads only with the admin/chart views. The Lottie player uses the light SVG build (`lottie-web/build/player/lottie_light`) loaded on demand.

Initial JS gzip after splitting:

| Before | After |
| --- | --- |
| 970.57 kB raw / 274.11 kB gzip (main) + 761.90 kB / 204.25 kB gzip (lottie) | 434.46 kB / 139.26 kB gzip (main, incl. React Router v7); lottie 170.05 kB / 48.60 kB gzip, lazy; Recharts 395.77 kB / 108.78 kB gzip, lazy |

With `@supabase/supabase-js` included, the main chunk is now **664.83 kB raw / 198.98 kB gzip**, and Vite emits a chunk-size warning (threshold 500 kB). The Supabase client is loaded even in mock mode because repository selection happens at module load; lazy-loading it would require an asynchronous repository seam. Lottie (170.05 kB / 48.60 kB gzip) and Recharts (395.77 kB / 108.78 kB gzip) remain lazy. Run `npm run analyze` to inspect the current graph.
