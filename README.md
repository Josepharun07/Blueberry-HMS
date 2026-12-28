# Blueberry HMS

Stay desk, restaurant, wellness, and operations slice for **Blueberry Hills**, Munnar. This repository is a runnable Phase 0 through Phase 5 foundation: a NestJS modular monolith, a staff admin web app, and a guest booking site.

It is a trial / coursework system. It is **not** PCI certified and it does not send money to a bank or card processor.

## What this slice includes

| Surface | What runs |
| --- | --- |
| API (`apps/api-core`) | Staff sessions, capabilities, rooms, guests, reservations, folio lines, desk payments, public availability, priced quotes, website reservation requests and confirmation lookup, restaurant checks, kitchen tickets, spa appointments, activity seats, stay packages, night audit, purchasing, lock jobs, signed channel webhook, search, insights warehouse, property switching, outbox notifications |
| Staff admin (`apps/admin-panel`) | Sign-in, dashboard, search, insights, reservations, reservation detail, calendar, rooms, check-in/out, guest directory, payments, notifications, settings/roles, housekeeping, POS floor, kitchen display, spa desk, activities, night audit, purchasing |
| Guest web (`apps/guest-web`) | Editorial landing, availability search, booking request that creates a reservation |

Restaurant flow: open a table, add menu items, fire the check, bump kitchen tickets, then settle cash or charge an in-house room. Firing writes a station print job and decrements recipe stock.

Wellness flow: book a spa room without overlapping the same treatment room, complete the appointment onto the in-house folio, book activity seats up to the session capacity, and attach a stay package so included treatments and seats do not post a second charge.

Night audit closes the business date only when departing stays are checked out and restaurant checks are settled. Purchasing records suppliers, par levels, and receipts that increase stock. Check-in and check-out queue lock jobs and do not wait for a lock vendor. A channel partner can post a signed reservation webhook. Search uses Postgres full-text and bounded lookups. An offline POS draft stays on the device until the check can be fired online.

Insights reads a warehouse of daily snapshots. A refresh projects folio charges, payments, and stay counts for the last 31 business dates. Accommodation is spread across the stay nights so ADR is a room-night figure. Operations tiles use a snapshot that stays fresh for 45 seconds. Executive rows and CSV export do not scan the live folio. Export is limited to an owner and is written to the audit log. An owner or super admin can switch the active property on the session. Other staff stay on their assigned property. After a switch, the desk report, payments, staff directory, and guest catalog stay on that property. Kafka and a separate kitchen or payments service are not running: this property's event volume stays inside the modular monolith.

## Reused from the earlier trial

- pnpm monorepo, NestJS API, Vite staff app
- Integer paise money helpers, booking ledger with idempotent receipts, cookie + CSRF staff sessions
- Desk quote / confirm / check-in / check-out rules, including identity required before check-in

This branch adds Redis session revocation, Zod rejection at selected boundaries, folio as the financial spine, property scope on new records, public guest booking, and the missing staff screens.

The stay desk can search open rooms, create a confirmed reservation, change dates or room assignment before check-in, confirm a website request, and cancel a stay. A website request is stored as `PENDING`, holds the room for 24 hours, opens the folio at the quoted stay total, and does not collect a card number. The guest site calls the public stay API; it does not use a staff session.

Public stay calls, all on `/api/v1`:

- `POST /public/availability` — open rooms for dates and party size
- `POST /public/quotes` — priced stay for one room
- `POST /public/bookings` — reservation request; send an `Idempotency-Key` UUID
- `GET /public/bookings/:confirmationNumber` — request status without guest contact details

Staff stay calls need a session. `POST /bookings/availability` searches inventory. `POST /bookings/:id/confirm` turns a pending request into a confirmed stay.

## Requirements

- Node.js 22
- pnpm 8+
- PostgreSQL 16
- Redis 7

Docker Compose is still in the repo for Postgres and Redis. If Docker is unavailable, run those services locally and point `.env` at them.

## Setup

```bash
pnpm install
cp .env.example .env
cp apps/admin-panel/.env.example apps/admin-panel/.env
cp apps/guest-web/.env.example apps/guest-web/.env
```

Fill `.env`. Required values:

- `DB_PASSWORD` at least 12 characters
- `JWT_SECRET` at least 32 characters, not a known placeholder
- `JWT_EXPIRES_IN=15m` and `REFRESH_EXPIRES_IN=7d`
- `SESSION_STORE=redis` and `REDIS_URL=redis://127.0.0.1:6379`, or `SESSION_STORE=postgres` when staff sessions should live in the same database
- `DB_SSL=true` when the database requires TLS
- `CORS_ORIGINS` must list the staff and guest origins, never `*`
- `TAX_ROOM_BASIS_POINTS` and `MAX_DISCOUNT_BASIS_POINTS`
- `PROPERTY_TIMEZONE=Asia/Kolkata`
- `SEED_ADMIN_PASSWORD`, `SEED_DESK_PASSWORD`, `SEED_MANAGER_PASSWORD`, and `SEED_HOUSEKEEPING_PASSWORD`, each at least 12 characters, when seeding
- `SEED_INTEGRATION_PASSWORD` at least 12 characters when running the integration test

Set `VITE_API_URL=http://localhost:4000` in both web apps for local development. Open the staff site at `http://localhost:5173` so the session cookie stays on the same site as the API.

The hosted staff site at `https://app.blueberryhillsmunnar.in` leaves `VITE_API_URL` empty and calls `/api/v1` on the same host. The Vercel build compiles the Nest API and rewrites `/api/v1/*` to that function, including nested routes such as `/api/v1/auth/login`. Production needs `NODE_ENV=production`, `DB_SYNCHRONIZE=false`, `DB_SSL=true`, `SESSION_STORE=postgres` unless a hosted Redis URL is configured, a `JWT_SECRET`, and `CORS_ORIGINS` that includes `https://app.blueberryhillsmunnar.in`. Those values stay in the deployment environment. They are not committed.

Create the database, then:

```bash
# local development can use DB_SYNCHRONIZE=true
pnpm --filter @blueberry/api-core seed
pnpm dev
```

| App | URL |
| --- | --- |
| API health | http://127.0.0.1:4000/api/v1/health |
| Staff admin | http://localhost:5173 |
| Guest site | http://localhost:5174 |

### Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Super admin | `hannah.h@example.com` | value of `SEED_ADMIN_PASSWORD` |
| Front desk | `zara.a@example.net` | value of `SEED_DESK_PASSWORD` |
| Manager | `vicki@example.com` | value of `SEED_MANAGER_PASSWORD` |
| Housekeeping | `fiona.g@example.net` | value of `SEED_HOUSEKEEPING_PASSWORD` |

Passwords are at least 12 characters. They live only in the local or deployment environment. They are not stored in git. Seeding stays off unless `SEED_ENABLED=true`. Production seeding also requires the one-time `SEED_ALLOW_PRODUCTION=true` override, and that override should not be left enabled.

## Accounts, sign-in, and website content

Apply `apps/api-core/src/database/migrations/1740000000009-GuestAccountsCms.ts` before deploying this API. It adds `guest_accounts`, `guest_account_events`, `site_content_revisions`, `api_rate_limits`, and the link columns on `users`, `bookings`, and `site_contents`. The new tables have row level security on and are reachable only through the API.

- Supabase Auth holds guest and staff identities. The API verifies Supabase access tokens against `SUPABASE_JWKS_URL`.
- `GET /api/v1/public/auth-config` lists only the providers enabled in Supabase Auth: Google, Apple, Microsoft (Azure), and SAML single sign-on.
- Staff roles stay in the `users` table. `POST /api/v1/auth/supabase` opens a staff session only for a staff account linked to that Supabase user. The first social or SSO sign-in asks for the existing staff password once.
- With `SUPABASE_SECRET_KEY` set, staff passwords move into Supabase Auth on creation or on the next successful password sign-in.
- Guest routes under `/api/v1/account` accept only a Supabase bearer token and only touch bookings owned by that account.
- Website content is edited at `/guest-site` in the staff desk, with drafts, publishing, and revision history under `/api/v1/site`.
- Set the same `PUBLIC_SITE_API_KEY` on this API and on the public site's server function. Then `PUBLIC_API_REQUIRE_GATEWAY=true` limits `/public` and `/account` traffic to that function.

Supabase Auth redirect URLs: `https://app.blueberryhillsmunnar.in/auth/callback`, `https://blueberryhillsmunnar.in/auth/callback`, and `https://www.blueberryhillsmunnar.in/auth/callback`.

## Security controls that are implemented

- Staff passwords hashed with bcrypt (12 rounds)
- Short-lived staff JWT in an httpOnly `SameSite=Strict` cookie, plus a rotating refresh cookie
- Redis session id; logout, role change, password change, and account removal revoke the session
- CSRF header required for cookie-authenticated staff mutations
- Deny-by-default route guard: a staff route needs a role, a capability, or an explicit authenticated marker
- Capability map for front desk, housekeeping, kitchen, manager, owner
- Property id stored on users, rooms, guests, bookings, folios, and notifications
- Desk report, payment list, staff directory, room lists, guest lists, and the public room catalog read only the active property
- Zod schemas on login, reservation create/quote/update, staff availability, and public availability, quote, booking, and confirmation lookup; invalid types are rejected
- Guest names, phones, and request notes are stripped of markup and control characters; values that look like card numbers are rejected
- class-validator remains on other DTOs with implicit conversion turned off
- Login limited to 5 attempts a minute; public booking limited to 8 a minute; public quote and lookup limited to 20 a minute
- Helmet headers, explicit CORS origins, parameterized TypeORM queries
- Integer paise for stay quotes and folio lines; receipts reject values that look like card numbers
- Folio lines are append-only; payments post as folio lines
- Outbox rows written in the same transaction as reservation, check-in, check-out, and payment
- `.env` is gitignored; only `.env.example` is committed

Not in this slice: hosted card fields, MFA, guest magic-link auth, WAF, SIEM, production secret manager.

## Tests

```bash
pnpm --filter @blueberry/api-core test
pnpm --filter admin-panel test
```

Unit tests cover money, reservation transitions, and capability deny paths, plus the existing guest/room/report specs.

Integration test (needs Postgres, Redis, a filled `.env`, and `SEED_INTEGRATION_PASSWORD`):

```bash
RUN_INTEGRATION=true pnpm --filter @blueberry/api-core test:integration
```

That test signs in a front-desk user and creates a reservation, then reads the folio.

## Later scale

Kafka, a CDC product such as Debezium, and extraction of kitchen realtime or the payments adapter stay deferred until load requires them. The warehouse projection in this repository is the Phase 5 read path for the current single-resort volume.
