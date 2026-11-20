# Deployment

## Current build (static demo)

The app is a client-only Vite build and can be deployed to any static host.

```bash
npm run build
npm run preview
npm test
npx playwright install chromium   # first time only
npm run e2e
```

`npm test` runs unit tests, component tests and an axe-core accessibility pass in jsdom. `npm run e2e` runs real-browser viewport tests at 390px, 768px and 1440px: horizontal-overflow/navigation checks, axe-core with colour-contrast enabled, and full-page visual regression against baselines in `e2e/visual.spec.ts-snapshots/`. `npm run analyze` builds with an interactive bundle report at `dist/stats.html`. Visual baselines are platform-specific; regenerate them with `npx playwright test e2e/visual.spec.ts --update-snapshots` after intentional UI changes or a browser/OS upgrade.

Deploy the `dist/` directory. Configure the host to rewrite all SPA routes to `index.html` (needed for `/tournaments/:id` deep links).

Example Nginx rule:

```nginx
location / { try_files $uri $uri/ /index.html; }
```

For Netlify/Vercel/Cloudflare Pages, add a rewrite rule from `/*` to `/index.html`.

## Before any production launch

1. Connect Supabase: migrations, RLS policies, Auth, Storage and Realtime.
2. Replace `mockRepository` with a Supabase-backed implementation of `Repository`.
3. Move ranking, result verification and role management to Edge Functions.
4. Enable real payments only after provider onboarding (MTN Mobile Money / Airtel Money), reconciliation, security review and relevant legal compliance. Keep the wallet visibly inactive until then.
5. Review third-party motion asset licences in `public/motion/CREDITS.md`.
6. Replace demo sample data and the persistent "LOCAL DEMO" banner.

## Performance notes

Route-level code splitting is enabled: every screen is a separate lazy chunk, and Recharts loads only with the admin/chart views. The Lottie player uses the light SVG build (`lottie-web/build/player/lottie_light`) loaded on demand.

Initial JS gzip after splitting:

| Before | After |
| --- | --- |
| 970.57 kB raw / 274.11 kB gzip (main) + 761.90 kB / 204.25 kB gzip (lottie) | 434.46 kB / 139.26 kB gzip (main, incl. React Router v7); lottie 170.05 kB / 48.60 kB gzip, lazy; Recharts 395.77 kB / 108.78 kB gzip, lazy |

No chunk exceeds Vite's 500 kB warning threshold. Run `npm run analyze` to inspect the current graph.
