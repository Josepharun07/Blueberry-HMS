# Blueberry HMS

Stay desk, API, and operations slice for **Blueberry Hills**, Munnar.

This is a trial / coursework system. It is **not** PCI certified, it does not send money to a bank or card processor, and it is **not** licensed for production use by third parties.

| Surface | URL |
| --- | --- |
| Staff stay desk | https://app.blueberryhillsmunnar.in |
| Public guest website | https://blueberryhillsmunnar.in |
| API (same host as the desk) | https://app.blueberryhillsmunnar.in/api/v1 |

The public website lives in a separate repository, [bbh-public-site](https://github.com/Josepharun07/bbh-public-site). This repository deploys the staff desk and the NestJS API that both sites call.

## Repository layout

| Path | What it is |
| --- | --- |
| `apps/api-core` | NestJS modular monolith. Staff sessions, public booking, guest accounts, CMS, insights |
| `apps/admin-panel` | Vite + React stay desk. This is what Vercel serves at `app.blueberryhillsmunnar.in` |
| `apps/guest-web` | Local guest booking UI for development. **Not** the hosted website |
| `api/` | Vercel serverless entry that loads `apps/api-core/dist/vercel.js` |
| `supabase/` | Local Supabase CLI config. Hosted Auth is the Blueberry Hills Supabase project |
| `.github/workflows/ci.yml` | GitHub Actions CI. It does not deploy |

Docker Compose still includes Postgres 16, Redis 7, Keycloak, and pgAdmin. Staff and guest identity is **Supabase Auth**, not Keycloak. For local work, start only Postgres and Redis.

## Staff desk

The hosted desk is a signed-in staff app. Open https://app.blueberryhillsmunnar.in/login.

Sign-in options:

- Work email and password against the staff `users` table
- Google or Microsoft, only when that provider is enabled in Supabase Auth. The desk reads `GET /api/v1/public/auth-config` and shows matching **Continue with…** buttons
- Social sign-in opens a staff session only for a staff row linked to that Supabase user. The first time, the desk asks for the existing staff password once

`/auth/callback` completes the Supabase redirect. After sign-in, the desk stores a CSRF token in memory and keeps the session in httpOnly cookies.

The side menu, with the roles that can see each item:

| Group | Screen | Path | Who sees it |
| --- | --- | --- | --- |
| Today | Today | `/` | All signed-in staff |
| Today | Check-in and check-out | `/check-in` | Front desk and above |
| Today | Search | `/search` | Front desk and above |
| Today | Housekeeping | `/housekeeping` | Housekeeping and above |
| Stays | Reservations | `/reservations` | Front desk and above |
| Stays | Calendar | `/calendar` | Front desk and above |
| Stays | Rooms | `/rooms` | Housekeeping and above |
| Guests | Guest directory | `/guests` | Front desk and above |
| Guests | Payments and invoices | `/payments` | Front desk and above |
| Dining | Restaurant floor | `/pos` | Manager and above |
| Dining | Kitchen | `/kds` | Kitchen, or manager and above |
| Property | Notifications | `/notifications` | All signed-in staff |
| Property | Insights | `/insights` | Manager and above |
| Property | Night audit | `/night-audit` | Manager and above |
| Property | Purchasing | `/purchasing` | Manager and above |
| Property | Website content | `/guest-site` | Manager and above |
| Property | Digital signage | `/signage` | Manager and above |
| Property | Mail | `/mail` | Manager and above |
| Property | Staff | `/staff` | All signed-in staff. Super admin and owner also get an **Invite new staff** button on that page |
| Property | Settings | `/settings` | All signed-in staff |

`/bookings` redirects to `/reservations`. Reservation detail is `/reservations/:id`. An owner or super admin can switch the active property from the header; other staff stay on their assigned property.

Desk work that is implemented today:

- Search open rooms, create a confirmed stay, change dates or room before check-in, confirm a website request, cancel, no-show
- Check-in requires identity on the guest record. Check-out waits for the open folio
- Restaurant: numbered tables on a floor plan, open a table's order page, add menu items, fire the check, bump kitchen tickets, settle cash or charge an in-house room. Super admin, owner, and anyone they assign can edit table layout, seat counts, combined tables, and status colours from a small edit icon on the floor.
- Night audit closes the business date only when departing stays are checked out and restaurant checks are settled
- An offline POS draft stays on the device until the check can be fired online

## API

All routes sit under `/api/v1`. Health is public:

```text
GET /api/v1/health
```

The hosted check returns `{"status":"ok",...}`. Nested staff routes such as `/api/v1/auth/login` are rewritten to the same Vercel function.

### Public stay and site (no staff session)

These are what the public website calls. Send an `Idempotency-Key` UUID on `POST /public/bookings`.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/public/auth-config` | Live Supabase URL, publishable key, email/password flag, and enabled social providers |
| `GET` | `/public/site` | Published website copy |
| `GET` | `/public/property` | Property card and starting rates |
| `POST` | `/public/availability` | Open rooms for dates and party size |
| `POST` | `/public/quotes` | Priced stay for one room |
| `POST` | `/public/bookings` | Reservation request. Stored as `PENDING`, holds the room 24 hours, opens the folio at the quoted total, never collects a card |
| `GET` | `/public/bookings/:confirmationNumber` | Request status without guest contact details |

On production, `PUBLIC_API_REQUIRE_GATEWAY=true`. Calls to `/public` and `/account` on the staff host that did not come through the public website's server function are refused with `Use the Blueberry Hills website for this request`. `GET /public/auth-config` stays reachable so the desk can render sign-in buttons.

### Guest account (Supabase bearer token)

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` / `PATCH` | `/account/me` | Profile |
| `GET` | `/account/bookings` | Bookings owned by that account |
| `POST` | `/account/bookings` | Book while signed in |
| `POST` | `/account/bookings/claim` | Attach an existing confirmation |
| `GET` / `PATCH` | `/account/bookings/:confirmationNumber` | Read or update |
| `POST` | `/account/bookings/:confirmationNumber/cancel` | Cancel |

### Staff (cookie session + CSRF)

A staff route needs a role, a capability, or an explicit authenticated marker. Mutations also need the CSRF header from `/auth/me`.

| Area | Prefix | Notes |
| --- | --- | --- |
| Auth | `/auth` | `login`, `supabase`, `invite/pending`, `invite/accept`, `refresh`, `logout`, `me`, `properties`, `property` |
| Reservations | `/bookings` | Availability, quote, confirm, check-in/out, cancel, no-show, payments, invoice |
| Guests, rooms, folios, payments | `/guests`, `/rooms`, `/folios`, `/payments` | Property-scoped |
| Restaurant and kitchen | `/fnb` | Floor, tables, catalog, orders, fire, room charge, cash, KDS bump, offline drafts |
| Website CMS | `/site` | Draft, publish, discard, revisions. Capability `site.manage` |
| Insights | `/insights` | Read, refresh, CSV export |
| Search, reports, night audit, purchasing | `/search`, `/reports`, `/night-audit`, `/purchasing` | |
| Users, notifications, locks, channels | `/users`, `/notifications`, `/locks`, `/channels` | Staff list, create, edit, remove, and invites need owner or super admin. Invites send through Supabase Auth mail and assign the role before the person joins. If `SUPABASE_SECRET_KEY` is missing, invite sending stops and the desk says so. Every signed-in staff member can read and edit their own allowed details at `/users/me`. Channel webhook is signed when `CHANNEL_WEBHOOK_SECRET` is set |

Swagger is served only when `NODE_ENV` is not `production`.

## Guest accounts

Supabase Auth holds guest and staff identities. The API verifies access tokens against `SUPABASE_JWKS_URL`.

- Staff roles stay in the `users` table. `POST /api/v1/auth/supabase` opens a staff session only for a linked staff account
- With `SUPABASE_SECRET_KEY` set on the API (never on the public site, never with a `VITE_` prefix), staff passwords move into Supabase Auth on creation or on the next successful password sign-in
- Super admin and owner can invite staff from the **Invite new staff** button on the Staff page. The invite uses Supabase Auth mail, not the Mail menu or Resend. The invited person sets a password on `/auth/callback` and keeps the role chosen at invite time
- Guest routes under `/account` accept only a Supabase bearer token and only touch bookings owned by that account
- Apple sign-in and SAML single sign-on are not wired. Google and Microsoft appear only after they are enabled in Supabase Auth

Redirect URLs that Supabase must allow:

- `https://app.blueberryhillsmunnar.in/auth/callback`
- `https://blueberryhillsmunnar.in/auth/callback`
- `https://www.blueberryhillsmunnar.in/auth/callback`

The guest-accounts / CMS migration is `apps/api-core/src/database/migrations/1740000000009-GuestAccountsCms.ts`. It adds `guest_accounts`, `guest_account_events`, `site_content_revisions`, `api_rate_limits`, and the link columns on `users`, `bookings`, and `site_contents`. Those tables have row level security on and are reachable only through the API.

## Website CMS

Managers and owners edit the public site at **Website content** (`/guest-site`).

- Tabs: Opening, About, Rooms, Gallery, Sections, Questions, Booking, Contact & search, History
- `PUT /api/v1/site` saves a draft (`x-draft-version` for conflict checks)
- `POST /api/v1/site/publish` publishes, with an optional note
- `POST /api/v1/site/discard` drops unpublished edits
- `GET /api/v1/site/revisions` and `POST /api/v1/site/revisions/:version/restore` cover history
- The draft preview follows the public page sections, photos, gallery, and questions
- The public website reads only the published page through `GET /api/v1/public/site`

`VITE_PUBLIC_SITE_URL` (default `https://blueberryhillsmunnar.in`) is the link the editor uses to open the live site.

## Digital signage

Managers and owners create screens at **Digital signage** (`/signage`). Each display has its own username, password, session id, and device id. The player page is `/display/<name>` and does not use a staff login. Content can be video, an image, a slideshow, music, a website, or text, with fit and scale. The kitchen ticket board stays at `/kds`. A kitchen signage screen is a separate content page.

Apply `apps/api-core/src/database/migrations/1740000000010-Signage.ts` before using signage on a database that does not synchronize schema.

## Mail

Managers and owners edit outgoing mail at **Mail** (`/mail`). They can change the booking and invoice messages, set the reply address, and send a custom message through Resend.

Sending needs `RESEND_API_KEY` and `RESEND_FROM_ADDRESS`. If either is missing, the Mail menu still opens and sending stops. Apply `apps/api-core/src/database/migrations/1740000000011-Mail.ts` before using Mail on a database that does not synchronize schema.

## Restaurant floor

The restaurant floor at `/pos` shows numbered tables. Table size follows the fixed seat count. Status colours are vacant, occupied, and in kitchen. Clicking a table opens `/pos/<table id>`. Super admin and owner can edit the floor from the small edit icon, and they can assign that access to other staff on the same page or on Staff. Apply `apps/api-core/src/database/migrations/1740000000012-RestaurantFloor.ts` before using the floor on a database that does not synchronize schema. The kitchen ticket board stays at `/kds`.

## Analytics

Two different paths:

1. **Vercel Web Analytics** on the stay desk, in production only (`apps/admin-panel/src/lib/analytics/webAnalytics.ts`). Page URLs drop query strings, fragments, and credentials. Reservation ids become `[id]`. Other path segments that are not a short plain slug become `[redacted]`. `document.referrer` is reduced to its origin before the collector runs. Nothing is injected in local `vite` dev.
2. **Insights warehouse** at `/insights`. A refresh projects folio charges, payments, and stay counts for recent business dates. Accommodation is spread across stay nights so ADR is a room-night figure. Operations tiles use a snapshot that stays fresh for 45 seconds. Executive rows and CSV export do not scan the live folio. CSV export is limited to owner and super admin and is written to the audit log.

## CI

GitHub Actions workflow [CI](.github/workflows/ci.yml) runs on pull requests and on pushes to `main`.

| Job | What it does |
| --- | --- |
| Lint | Typecheck workspace packages and syntax-check `api/*.js`. Package lint scripts that pass `--fix` are skipped so CI does not rewrite files |
| Unit tests | `pnpm` test scripts that exist |
| Integration tests | Ephemeral local Postgres and Redis. Credentials are generated per run and never read from repository secrets |
| Security | `scripts/ci-security.mjs` refuses tracked secrets, checks staff invite row level security, and checks the invite response does not return a password or Auth token. It does not read repository secrets |
| Build | `pnpm build`, then confirms `apps/api-core/dist/vercel.js`, `apps/admin-panel/dist/index.html`, and `apps/guest-web/dist/index.html` |

SonarCloud analyzes pull requests automatically. `sonar-project.properties` tells it which sources and tests to include. The workflow does not store a Sonar token.

The workflow uses Node 22 and pnpm 8.15.0. It does **not** deploy. Production and preview deploys for `app.blueberryhillsmunnar.in` stay on the Vercel Git integration.

Locally:

```bash
pnpm --filter @blueberry/api-core test
pnpm --filter admin-panel test
RUN_INTEGRATION=true pnpm --filter @blueberry/api-core test:integration
```

The integration test needs Postgres, Redis, a filled `.env`, and `SEED_INTEGRATION_PASSWORD`. It signs in a front-desk user, creates a reservation, and reads the folio. See [TESTING.md](TESTING.md) for the rest of the suite.

## Deployment

Vercel project **blueberry-hms** builds this repository and serves https://app.blueberryhillsmunnar.in.

From `vercel.json`:

- Install: `pnpm install --prod=false`
- Build: Nest API, then the staff Vite app (not `apps/guest-web`)
- Static output: `apps/admin-panel/dist`
- `/api/v1/:path*` rewrites to `/api` (the serverless function in `api/index.js`)
- Other paths fall through to `index.html` (desk client routing)
- The function includes `apps/api-core/dist/**`, lasts up to 60 seconds, and is pinned to **bom1** (Mumbai), beside the Supabase project

The hosted desk leaves `VITE_API_URL` empty so the browser calls `/api/v1` on the same host.

Production environment (set in Vercel, never committed):

- `NODE_ENV=production`
- `DB_SYNCHRONIZE=false`
- `DB_SSL=true`
- `SESSION_STORE=postgres` unless a hosted Redis URL is configured
- `JWT_SECRET` (at least 32 characters, not a placeholder)
- `CORS_ORIGINS` must include `https://app.blueberryhillsmunnar.in` and any other browser origin that calls this API (never `*`)
- The same `PUBLIC_SITE_API_KEY` on this API and on the public site's server function
- `PUBLIC_API_REQUIRE_GATEWAY=true` once the public site is confirmed working
- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_JWKS_URL`
- `SUPABASE_SECRET_KEY` on **this** project only
- Production admin seed pair `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`, scoped to Production, with the password stored as a Secret. Production does not seed front desk, manager, or housekeeping accounts
- `RESEND_API_KEY` and `RESEND_FROM_ADDRESS` before the Mail menu can send. Leave both unset until those values exist; do not invent them

The public website is a separate Vercel project (`bbh-public-site`) on https://blueberryhillsmunnar.in.

## Requirements

- Node.js 22 (see `.nvmrc`; CI uses 22)
- pnpm 8.15 (`packageManager` in `package.json`)
- PostgreSQL 16
- Redis 7 when `SESSION_STORE=redis`

## Local setup

```bash
pnpm install
cp .env.example .env
cp apps/admin-panel/.env.example apps/admin-panel/.env
cp apps/guest-web/.env.example apps/guest-web/.env
```

Fill `.env`. Leave secret values blank in git. Required for a local boot:

- `DB_PASSWORD` at least 12 characters
- `JWT_SECRET` at least 32 characters, not a known placeholder
- `JWT_EXPIRES_IN=15m` and `REFRESH_EXPIRES_IN=7d`
- `SESSION_STORE=redis` and `REDIS_URL=redis://127.0.0.1:6379`, or `SESSION_STORE=postgres`
- `CORS_ORIGINS` listing the staff and guest origins, never `*`
- `TAX_ROOM_BASIS_POINTS` and `MAX_DISCOUNT_BASIS_POINTS`
- `PROPERTY_TIMEZONE=Asia/Kolkata`
- Seed passwords at least 12 characters when `SEED_ENABLED=true`: `SEED_ADMIN_PASSWORD`, `SEED_DESK_PASSWORD`, `SEED_MANAGER_PASSWORD`, `SEED_HOUSEKEEPING_PASSWORD`. Optional `SEED_KITCHEN_PASSWORD` adds `kitchen@blueberryhillsmunnar.in`
- `SEED_INTEGRATION_PASSWORD` when running the integration test

Set `VITE_API_URL=http://localhost:4000` in the web apps. Open the staff site at `http://localhost:5173` so the session cookie stays on the same site as the API.

Start Postgres and Redis, create the database, then:

```bash
docker compose up -d postgres redis
# local development can use DB_SYNCHRONIZE=true
pnpm --filter @blueberry/api-core seed
pnpm dev
```

| App | URL |
| --- | --- |
| API health | http://127.0.0.1:4000/api/v1/health |
| Staff desk | http://localhost:5173 |
| In-repo guest UI | http://localhost:5174 |

### Seed accounts

| Role | Email | Password |
| --- | --- | --- |
| Super admin | value of `SEED_ADMIN_EMAIL` (example: `admin@blueberryhillsmunnar.in`) | `SEED_ADMIN_PASSWORD` |
| Front desk | value of `SEED_DESK_EMAIL` (default: `concierge@blueberryhillsmunnar.in`) | `SEED_DESK_PASSWORD` |
| Manager | value of `SEED_MANAGER_EMAIL` (default: `manager@blueberryhillsmunnar.in`) | `SEED_MANAGER_PASSWORD` |
| Housekeeping | value of `SEED_HOUSEKEEPING_EMAIL` (default: `housekeeping@blueberryhillsmunnar.in`) | `SEED_HOUSEKEEPING_PASSWORD` |
| Kitchen (optional, local only) | `kitchen@blueberryhillsmunnar.in` | `SEED_KITCHEN_PASSWORD` |

Passwords live only in the local or deployment environment and are stored as bcrypt hashes. Seeding only creates accounts whose email does not exist yet. Existing and removed accounts keep their password, role, and status.

The seed command stays off unless `SEED_ENABLED=true`. In production it also requires the one-time `SEED_ALLOW_PRODUCTION=true` override and creates the admin account only; do not leave that override enabled.

On Vercel production deployments, the API reads `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` once per cold start and creates the admin account when that email does not exist yet. It ignores `SEED_DESK_*`, `SEED_MANAGER_*`, and `SEED_HOUSEKEEPING_*`. It never adds demo data, and preview deployments skip this step. If you rename the admin email in the desk, update or remove the matching Vercel variables so the old email is not created again.

The publishable Supabase key in `.env.example` is meant for browsers. `SUPABASE_SECRET_KEY`, database passwords, JWT material, and seed passwords stay blank in git.

## Security controls that are implemented

- Staff passwords hashed with bcrypt (12 rounds)
- Short-lived staff JWT in an httpOnly `SameSite=Strict` cookie, plus a rotating refresh cookie
- Session id in Redis or Postgres; logout, role change, password change, and account removal revoke the session
- CSRF header required for cookie-authenticated staff mutations
- Deny-by-default route guard and a capability map (front desk, housekeeping, kitchen, manager, owner)
- Property id on users, rooms, guests, bookings, folios, and notifications; desk lists stay on the active property
- Zod schemas on login, reservation create/quote/update, staff availability, public stay calls, guest account calls, and site drafts
- Guest names, phones, and request notes stripped of markup and control characters; values that look like card numbers are rejected
- Login limited to 5 attempts a minute; public booking limited to 8 a minute; public quote and lookup limited to 20 a minute
- Helmet headers, explicit CORS origins, parameterized TypeORM queries
- Integer paise for stay quotes and folio lines; folio lines are append-only; payments post as folio lines
- Outbox rows written in the same transaction as reservation, check-in, check-out, and payment
- `.env` is gitignored; only `.env.example` is committed

Not in this slice: hosted card fields, MFA, WAF, SIEM, a production secret manager, Apple sign-in, or SAML.

See [SECURITY.md](SECURITY.md) to report a vulnerability.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md).

Kafka, CDC, and a separate kitchen or payments service stay deferred until load requires them. The warehouse projection in this repository is the read path for the current single-resort volume.
