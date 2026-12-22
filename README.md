# Distinct Mineral World

A curated digital auction house for rare minerals and gemstones. Built with the
Next.js App Router, Supabase (Postgres, Auth, Storage), and Tailwind CSS.

## Tech stack

- **Next.js 16** (App Router, Turbopack, `proxy.ts` request gate)
- **React 19**
- **Supabase** — auth, Postgres with Row Level Security, storage
- **Tailwind CSS 4** + shadcn-style UI primitives
- **Zod** for API input validation
- **Upstash Redis** (optional) for distributed rate limiting

## Local setup

```bash
npm ci
cp .env.example .env.local   # then fill in the Supabase values
npm run dev
```

Open <http://localhost:3000>.

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anon key (public). Never use the service-role key in the app. |
| `NEXT_PUBLIC_SITE_URL` | Yes in production | Canonical origin used for metadata, sitemap, JSON-LD, and auth redirects. Defaults to `https://distinctmineralworld.com`. |
| `CRON_SECRET` | Yes in production | Shared secret for `GET /api/auctions/close-expired`. Vercel Cron sends it as `Authorization: Bearer <secret>`. |
| `UPSTASH_REDIS_REST_URL` | No | Enables distributed bid rate limiting. Falls back to in-memory. |
| `UPSTASH_REDIS_REST_TOKEN` | No | Upstash token. |

`src/lib/supabase/server.ts`, `client.ts`, and `proxy.ts` fail fast with a clear
message when the two public Supabase variables are missing.

## Scripts

```bash
npm run dev        # development server
npm run build      # production build
npm run start      # serve the production build
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
npm test           # node:test unit tests (UUID, sanitisation, file validation)
npm run check      # typecheck + lint + tests
```

## Database and migrations

SQL lives in `supabase/migrations/`. Apply in order against the target project
(Supabase SQL editor or `supabase db push`):

| Migration | Purpose |
|---|---|
| `008_lockdown_public_reads.sql` | Removes public bid reads and audit-table poisoning; defines `is_admin()`. |
| `009_normalize_category_type.sql` | Normalises `categories.type` to `gemstone` / `mineral`. |
| `010_admin_rls_hardening.sql` | **Critical security fix** (see below), policy reconciliation, email sync. |

### `010_admin_rls_hardening.sql` — apply this to production

This migration closes two authorisation holes and reconciles every admin policy:

1. **Signup role escalation** — `handle_new_user` previously copied
   `raw_user_meta_data.role` into `profiles.role`. Anyone could call `signUp`
   with `role: "admin"`. The trigger now always creates a `bidder`.
2. **Self-promotion** — `profiles` had no guard against a user updating their
   own `role`. A `BEFORE INSERT/UPDATE` trigger now rejects role changes from
   non-admins.

It also:

- defines `is_admin()` (previously live-only),
- replaces legacy `auth.jwt() ->> 'role' = 'admin'` policies, which always fail
  closed in Supabase, with `is_admin()`,
- keeps `profiles.email` in sync with `auth.users.email`,
- re-asserts the `bids` read policies (owners + admins only).

Promote the first admin with the service role in the SQL editor:

```sql
update public.profiles set role = 'admin' where email = 'owner@example.com';
```

> **Live-only functions.** `place_bid` and `close_all_expired_auctions` exist in
> the live database but are not defined in this repo. Before rebuilding from
> scratch, dump the live schema/functions:
>
> ```bash
> supabase db dump --file supabase/schema.sql
> ```

## Production deployment

1. **Set environment variables** in Vercel (Production and Preview), then
   redeploy. Environment changes do not apply to an existing deployment.
2. **Configure Supabase Auth → URL Configuration**
   - Site URL: production origin.
   - Redirect URLs:
     - `https://<domain>/auth/callback`
     - `https://<domain>/auth/confirm`
     - `http://localhost:3000/auth/callback` and `/auth/confirm` for local dev.
   - Keep **Confirm email** enabled so unverified accounts cannot bid.
3. **Apply migrations** `008`, `009`, and `010` to the live database.
4. **Set `CRON_SECRET`** in Vercel. `vercel.json` runs the auction closer once
   a day (Vercel Hobby accounts only allow daily cron jobs); the route fails
   closed in production without the secret. Expired auctions are also closed
   lazily when auction pages are visited. For prompt closing every few minutes,
   schedule `close_all_expired_auctions()` with Supabase `pg_cron` or call
   `/api/auctions/close-expired` from an external scheduler with the secret.
5. **Build and verify**

   ```bash
   npm ci
   npm run check
   npm run build
   ```

6. **Post-deploy smoke test**
   - `GET /api/health` → `200 {"status":"ok"}`.
   - `/robots.txt` lists the sitemap and disallows `/admin`, `/api`, `/auth`.
   - Signed-out `/admin` → `/login?redirect=/admin`.
   - Sign up → confirmation email → `/auth/callback` → `/profile`.
   - Place a bid on a live lot; it appears in `bid_history_public`, and the
     `bids` table is not readable anonymously.

## Authentication flow

- **Signup**: `supabase.auth.signUp` with `emailRedirectTo=/auth/callback`.
  The profile row is created by the `handle_new_user` trigger as `bidder`.
- **Email confirmation**: `/auth/confirm` accepts `token_hash` + `type`
  (`verifyOtp`); `/auth/callback` accepts `code` (`exchangeCodeForSession`).
  Both validate `next` as a same-site path to prevent open redirects.
- **Email changes**: the profile page calls `supabase.auth.updateUser`, which
  sends a confirmation link. The database trigger syncs `profiles.email` after
  confirmation.
- **Admin**: `profiles.role = 'admin'`, checked both in `src/proxy.ts` (covers
  `/admin/*` and admin API routes) and again in `src/app/admin/layout.tsx`.

## Security notes

- **RLS is the source of truth.** Admin CRUD forms write from the browser
  directly to Supabase, so their only gate is Row Level Security. Keep admin
  policies on `is_admin()`.
- **Role changes are server-guarded** by the `enforce_profile_role` trigger;
  never trust user metadata or client-supplied roles.
- **API hardening**: `/api/place-bid` validates JSON content type, checks the
  request origin, validates the body with Zod, rate-limits per user, and
  re-checks lot status and time window before calling the RPC.
- **Cron**: `GET /api/auctions/close-expired` requires `CRON_SECRET`; the
  admin-triggered `POST` requires an authenticated admin.
- **Headers**: HSTS, nosniff, frame protection, Referrer-Policy,
  Permissions-Policy, and a CSP without `unsafe-eval` in production
  (`next.config.ts`).
- **Auth pages and admin** are excluded from indexing; `/admin` is also marked
  `noindex` via headers.

## Project structure

```
src/
  app/
    (auth)/            login, register
    (public)/          auctions, products, minerals, gemstones, profile, ...
    admin/             admin dashboard and CRUD
    api/               place-bid, health, close-expired
    auth/              confirm + callback route handlers
    robots.ts          generated robots.txt
    sitemap.ts         generated sitemap.xml
  components/          UI and feature components
  lib/
    supabase/          browser, server, and session clients
    rate-limit.ts      Upstash or in-memory limiter
    storage.ts         storage helpers
    utils.ts           validation/sanitisation helpers
  proxy.ts             session refresh + admin role gate
supabase/migrations/   SQL migrations
test/                  node:test unit tests
```
