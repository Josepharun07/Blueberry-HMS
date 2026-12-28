# Contributing

Thank you for helping with Blueberry HMS. This repository is the staff stay desk and API for Blueberry Hills. The public website is [bbh-public-site](https://github.com/Josepharun07/bbh-public-site).

Please follow the [code of conduct](CODE_OF_CONDUCT.md).

## Before you start

- Node.js 22 (`.nvmrc`)
- pnpm 8.15
- PostgreSQL 16 and Redis 7 for a full local run

Copy `.env.example` to `.env` and fill secrets locally. Never commit `.env`, Vercel environment values, or `SUPABASE_SECRET_KEY`. The publishable Supabase key in `.env.example` is meant for browsers; leave every other secret blank in git.

```bash
pnpm install
cp .env.example .env
cp apps/admin-panel/.env.example apps/admin-panel/.env
docker compose up -d postgres redis
pnpm --filter @blueberry/api-core seed
pnpm dev
```

The staff desk is http://localhost:5173. API health is http://127.0.0.1:4000/api/v1/health. Set `VITE_API_URL=http://localhost:4000` in the staff app for local development.

More detail is in the [README](README.md).

## Pull requests

- Branch from current `main`
- Keep the change focused. Do not mix unrelated refactors with a feature
- Do not invent secrets, demo card numbers, or production passwords
- Do not commit `node_modules/`, `dist/`, or editor files
- Update the README when the staff desk, API, guest accounts, CMS, analytics, CI, or deployment behaviour changes
- GitHub Actions [CI](.github/workflows/ci.yml) must pass. That workflow lints, runs unit and integration tests, and builds; it does not deploy. Deploys of https://app.blueberryhillsmunnar.in stay on Vercel

Use the pull request template. Say what changed and how you checked it.

## Tests

```bash
pnpm --filter @blueberry/api-core test
pnpm --filter admin-panel test
```

Integration tests need Postgres, Redis, and `SEED_INTEGRATION_PASSWORD`:

```bash
RUN_INTEGRATION=true pnpm --filter @blueberry/api-core test:integration
```

See [TESTING.md](TESTING.md) for the rest of the suite.

## Reporting a vulnerability

Use [SECURITY.md](SECURITY.md). Do not file a public issue for a security report.
