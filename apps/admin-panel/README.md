# Staff stay desk

Vite + React app for the Blueberry Hills stay desk. Production is https://app.blueberryhillsmunnar.in.

Leave `VITE_API_URL` empty on Vercel so the browser calls `/api/v1` on the same host. For local development set `VITE_API_URL=http://localhost:4000` and open http://localhost:5173.

```bash
pnpm --filter admin-panel dev
pnpm --filter admin-panel test
pnpm --filter admin-panel build
```

Vercel Web Analytics runs in production only, with reservation ids and query strings stripped from page URLs.

See the [repository README](../../README.md) for screens, roles, sign-in, CMS, and deployment.
