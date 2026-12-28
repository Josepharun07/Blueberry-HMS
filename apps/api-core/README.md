# Blueberry HMS API

NestJS modular monolith served under `/api/v1`. On Vercel it is the serverless function behind https://app.blueberryhillsmunnar.in/api/v1.

```bash
pnpm --filter @blueberry/api-core dev
pnpm --filter @blueberry/api-core test
pnpm --filter @blueberry/api-core test:integration
pnpm --filter @blueberry/api-core build
```

Health: `GET /api/v1/health`. Swagger is off in production.

Copy the root `.env.example` to `.env` and fill secrets locally. Do not commit them.

See the [repository README](../../README.md) for public, guest-account, CMS, and staff routes.
