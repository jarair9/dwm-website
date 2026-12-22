# Distinct Mineral World — Product Requirements Document (PRD)

**Product:** Distinct Mineral World (DMW)  
**Document type:** As-built PRD + technical stack  
**Status:** Living document  
**Last updated:** 22 December 2026  
**Production domain:** https://distinctmineralworld.com  
**Repository:** https://github.com/jarair9/dwm-website

---

## 1. Product overview

Distinct Mineral World is a curated online auction house for rare minerals and gemstones. The platform lets visitors browse auction lots and fixed-price specimens, registered bidders place live bids, and administrators manage inventory, auctions, content, and post-auction invoices.

The product combines two catalog models in one system:

- **Auction lots** — time-bound listings with competitive bidding.
- **Fixed-price products** — specimens sold at a set price, with enquiries handled through WhatsApp, email, or phone.

The site is built as a server-rendered Next.js application backed by Supabase (PostgreSQL, Auth, Storage, Row Level Security) and deployed on Vercel.

---

## 2. Problem and opportunity

### Problem

Small auction houses and mineral dealers often run sales through social media, messaging apps, and spreadsheets. This creates:

- unclear bid history and winner determination
- manual, error-prone auction closing
- inconsistent product and auction presentation
- no reliable record of bidders, invoices, or enquiries
- limited search/SEO visibility for high-value specimens

### Opportunity

A focused auction platform can provide:

- a trustworthy, auditable bidding experience
- a professional storefront for rare specimens
- a single admin console for inventory and auction operations
- better discovery through structured metadata, sitemap, and SEO
- lower operational overhead than manual messaging workflows

---

## 3. Goals and non-goals

### Goals

1. Let visitors browse auctions and products without an account.
2. Let verified, registered bidders place valid bids securely.
3. Prevent invalid, late, duplicate, or unauthorised bids.
4. Give administrators full control over lots, products, content, and auction outcomes.
5. Keep bidder personal data private while showing transparent bid history.
6. Provide a responsive, SEO-friendly storefront.
7. Keep the system operable on a low-cost deployment (Vercel Hobby + Supabase).

### Non-goals (current scope)

- Online card payments or checkout
- Automated shipping and fulfilment
- Automated email marketing campaigns
- Multi-vendor / consignment marketplace workflows
- Native mobile apps
- Live video auction streaming
- Real-time bid updates (current limitation)
- Public user-to-user messaging
- Complex tax/VAT calculation

---

## 4. Users and roles

| Role | Description | Capabilities |
|---|---|---|
| Visitor | Unauthenticated user | Browse auctions, products, categories, legal pages; view public bid history; submit contact/newsletter forms |
| Bidder | Registered, email-verified user with a complete profile | Everything a visitor can do, plus place bids, manage profile, save favourites |
| Admin | User with `profiles.role = 'admin'` | Full admin console: lots, products, bids, closed auctions, categories, banners, testimonials, newsletter, messages, invoices, site settings |

### Role rules

- New signups are always created as `bidder`.
- Users cannot promote themselves to admin.
- Admin access is checked in middleware and again in the admin layout.
- Admin writes from the browser are authorised by database RLS, not by UI visibility alone.

---

## 5. Key user journeys

### 5.1 Browse and bid

1. Visitor lands on the home page or an auction page.
2. Visitor views lot images, description, current bid, countdown, and public bid history.
3. Visitor signs in or registers.
4. Bidder completes profile details (name, email, phone).
5. Bidder enters an amount at or above the minimum next bid.
6. System validates the bid and records it atomically.
7. Bid history updates after page reload (no realtime subscription currently).
8. At auction end, the lot is closed and an admin assigns the outcome (sold, not sold, awaiting payment).

### 5.2 Buy a fixed-price product

1. Visitor browses products by category.
2. Visitor opens a product detail page.
3. Visitor selects “Contact” / “Buy Now”.
4. Visitor is directed to WhatsApp, email, or phone to complete the purchase.
5. No online payment is taken by the platform.

### 5.3 Admin publishes an auction

1. Admin creates a lot with title, description, category, images/video, starting bid, increment, and start/end times.
2. Admin uploads media to the `lot-images` bucket.
3. Admin moves the lot through allowed statuses (draft → upcoming → live).
4. Bidders can bid only while the lot is live and within its time window.
5. Admin reviews bids and closes the auction.
6. Admin creates/marks an invoice and coordinates payment/delivery offline.

---

## 6. Functional requirements

### 6.1 Public storefront

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-PUB-01 | Home page with hero, live auctions, featured specimens, testimonials, and CTA sections | P0 | Page renders from database content and site settings; responsive on mobile/desktop |
| FR-PUB-02 | Auction listing with filters and status badges | P0 | Lists non-draft lots; supports category/status filtering; expired live lots are closed lazily |
| FR-PUB-03 | Auction detail page | P0 | Shows images, description, current bid, increment, countdown, status, bid panel, and public bid history |
| FR-PUB-04 | Fixed-price product listing and detail pages | P0 | Products are filtered by `type = 'product'`; detail page shows price and contact options |
| FR-PUB-05 | Category pages for minerals and gemstones | P1 | Category navigation resolves to the correct vertical; subcategories supported |
| FR-PUB-06 | About, contact, privacy, returns, shipping, and terms pages | P1 | Static/legal content is reachable from navigation and footer |
| FR-PUB-07 | Contact form | P1 | Valid submission is stored in `contact_messages`; admin can read and resolve it |
| FR-PUB-08 | Newsletter subscription | P2 | Email is stored in `newsletter_subscribers`; admin can view/export subscribers |
| FR-PUB-09 | Favourites | P1 | Signed-in bidder can add/remove a lot from favourites; favourites page lists saved items |
| FR-PUB-10 | SEO metadata, sitemap, robots, JSON-LD | P1 | Canonical URLs, Open Graph/Twitter metadata, dynamic sitemap, and noindex for admin/auth pages |

### 6.2 Authentication and profile

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-AUTH-01 | Email/password registration | P0 | Creates Supabase user and a `profiles` row with role `bidder` |
| FR-AUTH-02 | Email confirmation | P0 | Confirmation link works through `/auth/confirm` (token hash) or `/auth/callback` (PKCE code) |
| FR-AUTH-03 | Login/logout | P0 | Session is refreshed by middleware; signed-in users are redirected away from login/register |
| FR-AUTH-04 | Profile editing | P0 | Bidder can update name, phone, WhatsApp, and email; email changes go through Supabase Auth |
| FR-AUTH-05 | Profile completeness gate for bidding | P0 | Bid is rejected unless `full_name`, `email`, and `phone` are present |
| FR-AUTH-06 | Safe redirects | P0 | `next` / `redirect` parameters only allow same-site relative paths |
| FR-AUTH-07 | Admin login isolation | P1 | Admin login page reached via `/login?redirect=/admin` does not show the “Create one” registration link |

### 6.3 Bidding

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-BID-01 | Authenticated bidding only | P0 | Unauthenticated requests return 401 |
| FR-BID-02 | Bid amount validation | P0 | Amount must be positive, finite, ≤ 10,000,000, and at least the minimum next bid |
| FR-BID-03 | Lot status and time validation | P0 | Bids are accepted only for live/active lots within the start/end window |
| FR-BID-04 | Lot type validation | P0 | Fixed-price products cannot be bid on; only `type = 'lot'` rows accept bids |
| FR-BID-05 | Atomic bid placement | P0 | Bid insert and current-bid update occur in one transaction with row locking |
| FR-BID-06 | Anti-sniping | P1 | A bid inside the closing window extends the auction end time (implemented in the live DB function) |
| FR-BID-07 | Rate limiting | P1 | Maximum 5 bid attempts per user per 10 seconds; distributed when Upstash is configured |
| FR-BID-08 | Public bid history | P1 | Only anonymised, revealed bid events are exposed via `bid_history_public`; raw `bids` are not public |
| FR-BID-09 | Bid feedback | P1 | Success/failure toast is shown; current bid and history refresh after the bid |
| FR-BID-10 | Real-time updates | P2 | Bidders see new bids without a manual page reload (future enhancement) |

### 6.4 Auction lifecycle

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-LOT-01 | Create/edit lots | P0 | Admin can create, edit, and delete auction lots with media |
| FR-LOT-02 | Status transitions | P0 | Allowed transitions are enforced in the admin UI; invalid transitions are blocked |
| FR-LOT-03 | Expired auction closing | P0 | `close_all_expired_auctions()` closes expired live lots; called by cron, lazy page checks, and admin action |
| FR-LOT-04 | Closed auction outcomes | P0 | Admin can mark closed lots as `awaiting_payment`, `sold`, or `not_sold` |
| FR-LOT-05 | Reopening | P1 | Reopened lots return to live/upcoming with a defined current-bid policy |
| FR-LOT-06 | Media lifecycle | P1 | Deleting a lot removes its `lot_media` rows and storage objects |

### 6.5 Products

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-PROD-01 | Create/edit fixed-price products | P0 | Product is stored in `lots` with `type = 'product'` and a fixed price |
| FR-PROD-02 | Product visibility | P0 | Products appear in the product listing, not the auction listing |
| FR-PROD-03 | Product enquiries | P1 | Contact modal offers WhatsApp, email, and phone |
| FR-PROD-04 | Product deletion | P1 | Deleting a product removes storage files and `lot_media` rows before the lot row |

### 6.6 Admin console

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-ADM-01 | Dashboard | P1 | Shows counts/summary data for lots, bids, products, and users |
| FR-ADM-02 | Lot management | P0 | List, create, edit, delete, and change status |
| FR-ADM-03 | Product management | P0 | List, create, edit, delete |
| FR-ADM-04 | Bid management | P1 | View bids per lot; delete invalid bids |
| FR-ADM-05 | Closed auctions | P0 | Review ended lots and set outcomes |
| FR-ADM-06 | Categories/subcategories | P1 | CRUD with vertical type and parent category |
| FR-ADM-07 | Banners and testimonials | P2 | CRUD for homepage content |
| FR-ADM-08 | Newsletter and messages | P1 | View subscribers and contact messages; resolve/delete messages |
| FR-ADM-09 | Invoices | P1 | Create/update invoice status (paid, overdue, cancelled); open WhatsApp contact |
| FR-ADM-10 | Site settings | P2 | Edit hero heading, subheading, CTAs, and stats |
| FR-ADM-11 | Admin access control | P0 | Non-admin users are redirected; admin API actions require admin role |

---

## 7. Business rules

### 7.1 Lot statuses

| Status | Meaning | Publicly visible | Biddable |
|---|---|---|---|
| `draft` | Being prepared | No | No |
| `upcoming` | Scheduled, not started | Yes | No |
| `live` / `active` | Open for bidding | Yes | Yes |
| `closed` | Bidding ended, outcome pending | Yes | No |
| `awaiting_payment` | Winner selected, payment pending | Yes | No |
| `sold` | Paid/sold | Yes | No |
| `not_sold` | Ended without a sale | Yes | No |
| `withdrawn` | Removed from sale | Yes | No |

### 7.2 Bid rules

- A bidder must be authenticated, email-confirmed, and have a complete profile.
- The first valid bid must meet the starting bid.
- Later bids must meet the current bid plus the bid increment (or the configured minimum next bid).
- Bids are rejected outside the auction window, even if the status is still `live`.
- Bids on fixed-price products are rejected.
- Bid records are append-only; the current bid is a denormalised cache on `lots`.
- Public bid history must never expose bidder names, emails, phone numbers, or user IDs.

### 7.3 Auction closing

- Auctions close through three paths:
  1. Vercel Cron calls `GET /api/auctions/close-expired`.
  2. Auction pages call `close_all_expired_auctions()` lazily when an expired live lot is viewed.
  3. An authenticated admin calls `POST /api/auctions/close-expired`.
- Vercel Hobby restricts cron jobs to once per day, so the current schedule is daily.
- For prompt closing, schedule `close_all_expired_auctions()` with Supabase `pg_cron` or use an external scheduler.

---

## 8. Data model

### Core tables

| Table | Purpose |
|---|---|
| `profiles` | Public user profile linked to `auth.users`; stores role, name, email, phone, WhatsApp |
| `lots` | Single catalog table for auctions (`type = 'lot'`) and products (`type = 'product'`) |
| `bids` | Append-only bid records with lot, bidder, name, amount, timestamp |
| `categories` | Hierarchical categories with vertical type and optional parent |
| `favorites` | Saved lots per profile |
| `lot_media` | Additional media records for lots |
| `banners` | Homepage banners |
| `testimonials` | Homepage testimonials |
| `site_settings` | Editable hero content and stats |
| `newsletter_subscribers` | Newsletter signups |
| `contact_messages` | Contact form submissions |
| `invoices` | Post-auction invoices and payment status |

### Public views

| View | Purpose |
|---|---|
| `bid_history_public` | Anonymised, revealed bid history for public display |
| `auction_lots_public` | Safe public projection of auction metadata (format, reveal time) |

### Legacy/unused tables

`inquiries`, `shipments`, `reviews`, `watchlist`, `consignment_submissions`, `activity_log`, `site_visitors`, `bid_attempts` exist in the live database. Some are unused and should be reviewed for removal.

### Live-only database objects

The following are not defined in this repository and must be dumped from the live Supabase project before a rebuild:

- `place_bid(p_lot_id, p_amount, p_user_id, p_bidder_name, p_user_key)`
- `close_all_expired_auctions()`
- `bid_history_public` view definition
- `auction_lots_public` view definition
- storage bucket policies for `lot-images`

---

## 9. Tech stack

### 9.1 Application

| Layer | Technology | Notes |
|---|---|---|
| Framework | **Next.js 16.3.2** | App Router, server components, route handlers, `proxy.ts` request gate |
| UI runtime | **React 19.2.8** | Server and client components |
| Language | **TypeScript 5** | Strict typing, `tsc --noEmit` |
| Styling | **Tailwind CSS 4** | Utility-first styling with `@tailwindcss/postcss` |
| UI primitives | **shadcn-style components + Base UI** | Accessible dialogs, selects, buttons, inputs |
| Icons | **lucide-react** | Consistent icon set |
| Notifications | **Sonner** | Toast feedback for bids/admin actions |
| Dates | **date-fns 4** | Countdown and date formatting |
| Validation | **Zod 4** | API request validation |
| Class utilities | **clsx + tailwind-merge + class-variance-authority** | Conditional and variant styling |

### 9.2 Backend and data

| Layer | Technology | Notes |
|---|---|---|
| Database | **Supabase PostgreSQL** | Primary data store |
| Auth | **Supabase Auth** | Email/password, email confirmation, session cookies |
| Authorization | **PostgreSQL Row Level Security** | Source of truth for admin and owner access |
| Storage | **Supabase Storage** | `lot-images` bucket for lot/product media |
| Server SDK | **@supabase/ssr 0.12.4** | Cookie-aware server clients and middleware |
| Client SDK | **@supabase/supabase-js 2.112.3** | Browser client and RPC calls |
| Business logic | **PostgreSQL functions** | Atomic bidding and auction closing (live-only definitions) |
| Rate limiting | **Upstash Redis + @upstash/ratelimit** | Sliding window; in-memory fallback when unconfigured |

### 9.3 Delivery and operations

| Area | Technology |
|---|---|
| Hosting | **Vercel** |
| Cron | **Vercel Cron** (daily on Hobby; external/pg_cron recommended for frequent closing) |
| CI | **GitHub Actions** — typecheck, lint, unit tests, production build |
| Unit tests | **node:test** (`test/**/*.test.mjs`) |
| Linting | **ESLint 9 + eslint-config-next** |
| Package manager | **npm** (`package-lock.json`) |
| Runtime | **Node.js 24** in CI |

### 9.4 Architecture summary

```
Browser
  ├─ Next.js App Router (RSC + client components)
  │    ├─ Public pages: auctions, products, categories, profile, favourites
  │    ├─ Auth pages: login, register
  │    ├─ Admin pages: lots, products, bids, categories, content, invoices
  │    └─ Route handlers: /api/place-bid, /api/auctions/close-expired, /api/health
  │
  ├─ Supabase Auth (cookies / JWT)
  ├─ Supabase Postgres (RLS, RPC functions, views)
  └─ Supabase Storage (lot-images bucket)

Vercel Cron ──> /api/auctions/close-expired ──> close_all_expired_auctions()
```

---

## 10. Security requirements

| ID | Requirement |
|---|---|
| SEC-01 | All admin writes must be protected by RLS using `is_admin()`; UI hiding is not sufficient |
| SEC-02 | New users must always be created as `bidder`; user metadata must never grant a role |
| SEC-03 | Non-admins must not be able to change `profiles.role` |
| SEC-04 | Raw `bids` must not be readable by anonymous users; only anonymised public views are exposed |
| SEC-05 | Bid RPCs must derive/verify the bidder from `auth.uid()` and must not trust client-supplied user IDs |
| SEC-06 | Bid RPCs must enforce amount, type, status, time, and rate-limit rules inside the database, because the API route can be bypassed via direct PostgREST RPC calls |
| SEC-07 | Storage write/delete policies must require admin privileges; upload type and size limits must be enforced server-side |
| SEC-08 | Public form inserts should be rate-limited and CAPTCHA-protected to prevent spam |
| SEC-09 | Auth redirects must only allow same-site relative paths |
| SEC-10 | Security headers must include HSTS, nosniff, frame protection, referrer policy, permissions policy, and CSP |
| SEC-11 | JSON-LD must escape `<` to prevent script-tag breakout |
| SEC-12 | No service-role key may be exposed to the browser |

---

## 11. Reliability and operations

### Current behaviour

- Supabase session refresh and admin gating happen in middleware/proxy.
- Bid placement is transactional in the database function.
- Expired auctions are closed by cron, lazy page checks, and admin action.
- Admin writes happen directly from the browser under RLS.
- No realtime bid subscriptions; pages reload after a bid.

### Operational requirements

| ID | Requirement |
|---|---|
| OPS-01 | Production must have `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, and `CRON_SECRET` set |
| OPS-02 | Vercel deployments must succeed before production traffic switches to the new build |
| OPS-03 | Cron must be compatible with the Vercel plan; daily on Hobby |
| OPS-04 | Upstash should be configured in production for distributed rate limiting |
| OPS-05 | Database backups and migration history must be maintained |
| OPS-06 | Live-only functions, views, and storage policies must be dumped and committed before any rebuild |
| OPS-07 | Error monitoring/alerting should be added for bid failures, cron failures, and deployment failures |

### Known limitations / technical debt

1. **No realtime bidding** — bidders must reload to see new bids.
2. **Live-only DB logic** — `place_bid`, `close_all_expired_auctions`, views, and storage policies are not reproducible from the repo.
3. **Storage policy visibility** — bucket write/delete policies need verification in Supabase.
4. **Public insert spam** — contact, newsletter, and visitor tables accept anonymous inserts without server-side rate limiting.
5. **Type boundary risk** — auction/product pages and the bid API must filter by `lots.type` to prevent products being bid on.
6. **Status transition inconsistency** — closed-auction quick actions bypass the lot-form transition map; `awaiting_payment` is missing from that map.
7. **Reopen data integrity** — reopening a lot clears `current_bid` while historical bids remain.
8. **Admin navigation gap** — Messages and Invoices pages exist but are not linked in the admin sidebar.
9. **Stale generated types** — `src/types/database.ts` is not used and may drift from the live schema.
10. **Thin test coverage** — only utility tests exist; no integration/E2E coverage for bidding, auth, or RLS.
11. **Cron frequency** — daily on Vercel Hobby; lazy closing covers page visits but is not a substitute for timely closing.
12. **Hardcoded WhatsApp number** — invoice contact uses a hardcoded number instead of site settings.
13. **No online payments** — invoices and payments are handled offline.

---

## 12. Non-functional requirements

| Area | Requirement |
|---|---|
| Performance | Public pages should render server-side and be cache-friendly; images optimised through Next Image |
| Responsiveness | Mobile-first layout; admin sidebar usable on small screens |
| Accessibility | Semantic headings, labelled form controls, keyboard-accessible dialogs and navigation |
| SEO | Unique titles/descriptions, canonical URLs, Open Graph, sitemap, robots, structured data |
| Security | RLS as the authorization boundary; no secrets in the client bundle |
| Reliability | Fail closed on missing auth/config; idempotent migrations; transactional bid placement |
| Maintainability | Typed code, shared UI primitives, generated DB types (recommended), CI checks |
| Observability | Structured server logs; add error tracking and cron/deployment alerts |

---

## 13. Success metrics

| Metric | Target |
|---|---|
| Bid success rate | > 95% of valid bid attempts |
| Invalid/late bid rejection | 100% rejected with clear feedback |
| Auction closing latency | < 5 minutes after end time (with pg_cron/external scheduler) |
| Admin deployment success rate | 100% of production builds |
| Page performance | Core Web Vitals “Good” on key pages |
| Spam submissions | Near zero after CAPTCHA/rate limiting |
| Bid privacy incidents | Zero exposure of raw bidder identities |

---

## 14. Roadmap

### Phase 1 — Stabilise (highest priority)

- Verify and commit live DB functions, views, grants, and storage policies.
- Enforce bidder identity and all bid invariants inside the DB function.
- Add `type = 'lot'` checks to bid API and auction pages; `type = 'product'` checks to product pages.
- Lock down storage bucket write/delete policies.
- Fix status transitions and reopening `current_bid` behaviour.
- Add rate limiting/CAPTCHA to public forms.

### Phase 2 — Reliability

- Add Supabase Realtime or polling for auction pages.
- Schedule `close_all_expired_auctions()` with `pg_cron` (or external scheduler).
- Add integration tests for bidding, auth, and RLS.
- Generate and use Supabase types.
- Add error tracking and alerting.
- Link Messages and Invoices in the admin sidebar.

### Phase 3 — Growth

- Online payments/deposits.
- Automated invoice and winner emails.
- Watchlist/notifications for outbid users.
- Search and richer filtering.
- Consignment submission workflow.
- Analytics dashboard and conversion tracking.

---

## 15. Launch / acceptance checklist

- [ ] Production deployment succeeds from `master`
- [ ] `/api/health` returns 200
- [ ] Signed-out `/admin` redirects to `/login?redirect=/admin`
- [ ] Admin login page hides the registration link
- [ ] Normal `/login` still shows the registration link
- [ ] Signup → confirmation email → profile works
- [ ] Bidder with incomplete profile cannot bid
- [ ] Valid bid appears in public bid history
- [ ] Raw `bids` table is not readable anonymously
- [ ] Product cannot be bid on
- [ ] Expired auction closes via cron or lazy check
- [ ] Admin can set sold/not_sold/awaiting_payment
- [ ] Storage upload/delete requires admin
- [ ] Contact/newsletter forms are rate-limited
- [ ] Sitemap and robots.txt are correct
- [ ] Admin pages are noindex

---

## 16. Open questions

1. Should auctions close every minute via Supabase `pg_cron`, or is daily Vercel cron + lazy closing acceptable?
2. Should fixed-price products support online payment, or remain enquiry-only?
3. What is the policy for reopening an auction with existing bids?
4. Should bid history reveal bidder identities after the auction closes?
5. Which legacy tables can be dropped?
6. What SLA is expected for auction closing and winner notification?
7. Should admin actions be moved to server routes for stronger invariants and audit logging?

---

*This PRD reflects the current repository and live architecture. Where behaviour depends on live-only Supabase objects, verify the production database before treating it as guaranteed.*
