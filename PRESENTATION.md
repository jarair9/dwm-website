# Distinct Mineral World (DMW)
## A Full-Stack Auction Platform for Rare Minerals & Gemstones

**Deep-dive project presentation**
Next.js 16 · React 19 · TypeScript · Supabase (PostgreSQL) · Tailwind CSS v4

> **How to use this file**
> Each `---` is a slide boundary. The **Say:** block quotes are speaker notes.
> Code snippets are taken from the actual repository, lightly trimmed.
> Repository size at time of writing: **111 TypeScript/TSX files, ~12,850 lines**.

---

# SLIDE 1 — Title

## Distinct Mineral World

A curated digital auction house where collectors bid on museum-quality
gemstones and minerals — and buy fixed-price specimens directly.

**Built as a single Next.js application backed entirely by Supabase.**

| | |
|---|---|
| **Frontend** | Next.js 16 App Router, React 19 Server Components |
| **Language** | TypeScript (strict mode) |
| **Database** | PostgreSQL via Supabase (Auth + RLS + Storage) |
| **Styling** | Tailwind CSS v4, shadcn/ui |
| **Hosting model** | Vercel-style serverless + managed Postgres |

**Say:** "This is not a static catalogue. It is a transactional marketplace with
real money implications, so the interesting engineering is not the design — it
is the concurrency, the authorisation, and the auction lifecycle."

---

# SLIDE 2 — The Problem

Auctions are a **hostile environment for software**:

1. **Two users click "Bid" in the same millisecond.**
   Whoever writes last wins — unless the database serialises the check.
2. **The client cannot be trusted.**
   A bid amount, a lot status and a timer all live in the browser. All three
   can be forged with DevTools.
3. **Auctions end while nobody is watching.**
   There is no "close" button pressed at 23:59:59.
4. **Money means identity.**
   You cannot let an anonymous account win a $20,000 sapphire.
5. **The clock lies.**
   The bidder's laptop may be 4 minutes fast; the server must be the referee.

**Say:** "Every design decision in this project is a reaction to one of these
five problems."

---

# SLIDE 3 — The Solution at a Glance

Two products in one system:

**Auctions (time-boxed bidding)**
- Live / Upcoming / Closed listings
- Countdown timer, bid increment, current highest bid
- Bid history with anonymised bidder labels
- Auto-closing when the clock runs out

**Products (fixed-price sale)**
- Same catalogue, no bidding
- "Buy Now" produces a prefilled WhatsApp / email enquiry
- Payment is settled manually offline — **no payment gateway**

**Admin control plane**
- CRUD for lots, products, categories, subcategories, banners, testimonials
- Bid monitoring, closed-auction settlement, invoices
- Newsletter subscribers, contact messages, site content settings

---

# SLIDE 4 — Users and Roles

| Role | How they appear | What they can do |
|---|---|---|
| **Anonymous visitor** | No auth session | Browse lots, read bid history, submit contact form, subscribe |
| **Bidder** | `profiles.role = 'bidder'` | Everything above + favourite lots, place bids (after profile completion) |
| **Admin** | `profiles.role = 'admin'` | Everything above + the entire `/admin` control plane |

Role is **never** read from the client. It is read from the `profiles` table
server-side, in three independent places:

1. `proxy.ts` → `updateSession()` (edge gate)
2. `src/app/admin/layout.tsx` (server component gate)
3. `POST /api/auctions/close-expired` (API gate)

**Say:** "Defence in depth. One gate is a bug; three gates are a policy."

---

# SLIDE 5 — Technology Stack (and *why*)

| Layer | Technology | Reason it was chosen |
|---|---|---|
| Framework | **Next.js 16 App Router** | Server Components fetch data on the server; no API round-trip for reads |
| UI runtime | **React 19** | Async Server Components, `useSyncExternalStore`, streaming |
| Language | **TypeScript strict** | Money and timestamps in `any` is how auction bugs happen |
| Styling | **Tailwind v4 + shadcn/ui** | Design consistency without a heavy component library |
| Database | **Supabase / PostgreSQL** | Auth, Row Level Security, Storage and SQL functions in one service |
| Auth | **`@supabase/ssr`** | Cookie-based sessions that work in Server Components *and* middleware |
| Validation | **zod** | One schema doubles as runtime validator and TypeScript type |
| Rate limiting | **Upstash Redis** | Serverless-safe counters (no in-process memory needed) |
| Toasts | **sonner** | Every async failure needs a human-readable message |
| Dates | **date-fns** | Countdown arithmetic without a 200 KB dependency |

---

# SLIDE 6 — System Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                          BROWSER                                 │
│  React 19 Client Components  ──  Supabase JS (anon key)          │
│  • BidPanel   • Login/Register   • ImageGallery   • Admin forms  │
└───────────┬───────────────────────────────┬──────────────────────┘
            │ fetch()                       │ supabase-js (HTTPS)
            ▼                               ▼
┌───────────────────────────┐   ┌──────────────────────────────────┐
│  NEXT.JS SERVER (Vercel)  │   │            SUPABASE              │
│                           │   │                                  │
│  proxy.ts                 │   │  Auth  ── JWT + cookies          │
│   └ session refresh       │   │  Postgres ── tables + RLS        │
│   └ /admin role gate      │   │     ├─ RPC place_bid()           │
│                           │   │     ├─ RPC is_admin()            │
│  React Server Components  │   │     ├─ RPC close_all_expired…()  │
│   └ direct SQL via SSR    │   │     └─ Views (public projections)│
│      client (anon key)    │   │  Storage ── bucket "lot-images"  │
│                           │   │                                  │
│  Route Handlers           │   └──────────────────────────────────┘
│   └ POST /api/place-bid   │
│   └ GET  /api/health      │        ┌──────────────────────────┐
│   └ GET  /api/auctions/…  │───────▶│  Upstash Redis           │
└───────────────────────────┘        │  sliding-window limiter  │
                                     └──────────────────────────┘
```

**Key architectural rule:** *reads go through the server; the only write that
matters goes through the server too.* Admin CRUD is the deliberate exception
(see slide 29).

---

# SLIDE 7 — Anatomy of a Request

**Read path (e.g. `/auctions/kashmir-sapphire`)**

```
Browser
  → proxy.ts                refresh Supabase session cookie
  → Server Component        supabase.from("lots").select("*")…
  → HTML streamed           (no client JS needed to show the lot)
  → Client islands hydrate  (Navbar, BidPanel, ImageGallery)
```

**Write path (place a bid)**

```
BidPanel (client)
  → POST /api/place-bid     { auction_id, amount }
  → auth check              supabase.auth.getUser()
  → rate limit              5 bids / 10 s per user
  → zod validation          uuid + positive finite number
  → re-read lot             status + start_time + end_time
  → profile gate            full_name + email + phone
  → RPC place_bid()         atomic, row-locked, server-side
  → 200 { success, current_bid }
  → window.location.reload()
```

**Say:** "Notice what is *not* on the write path: the price on screen. The
server never trusts the number the browser shows."

---

# SLIDE 8 — Rendering Strategy: Server vs Client

This is the single most important Next.js decision in the codebase.

| Concern | Where it runs | Example file |
|---|---|---|
| Fetch catalogue data | **Server Component** | `app/page.tsx`, `app/(public)/auctions/page.tsx` |
| SEO metadata | **Server** | `generateMetadata()` in `auctions/[id]/page.tsx` |
| Admin data tables | **Server** | `app/admin/bids/page.tsx` |
| Countdown ticking | **Client** | `components/auction/countdown-timer.tsx` |
| Bid form + auth state | **Client** | `components/auction/bid-panel.tsx` |
| Image zoom / pinch | **Client** | `components/auction/image-gallery.tsx` |
| Admin forms (CRUD) | **Client** | `components/admin/lot-form.tsx` |

**Pattern used:** *Server shell, client islands.*
The page arrives as HTML; only the interactive leaves ship JavaScript.

```tsx
// src/app/page.tsx — a Server Component; no "use client"
export default async function HomePage() {
  const supabase = await createClient();          // server client, cookies
  const { data: categories } = await supabase.from("categories").select("*");
  return (
    <>
      <JsonLd />
      <Navbar />            {/* client island */}
      <main>
        <Hero />            {/* client island — banner carousel */}
        <LiveAuctions />    {/* async Server Component */}
        <AuctionLinks />    {/* async Server Component */}
        <FeaturedSpecimens />
        <Categories categories={cats} />
        <Testimonials />
      </main>
      <Footer />
    </>
  );
}
```

**Say:** "The homepage mixes both kinds in one tree — that is the App Router's
real superpower. A server component can render a client component, and each
keeps its own execution model."

---

# SLIDE 9 — Project Structure

```
src/
├── app/
│   ├── layout.tsx                 root shell: fonts, metadata, <Toaster/>
│   ├── page.tsx                   home (Server Component)
│   ├── (auth)/                    route group — login, register, shared split layout
│   ├── (public)/                  route group — auctions, gemstones, minerals,
│   │                              products/[slug], favorites, profile, legal
│   ├── admin/                     role-guarded control plane (12 sections)
│   ├── api/
│   │   ├── place-bid/route.ts     the transactional endpoint
│   │   ├── auctions/close-expired/route.ts
│   │   └── health/route.ts
│   └── sitemap.ts                 dynamic sitemap from the database
├── components/
│   ├── auction/                   bid panel, history, cards, countdown, gallery
│   ├── admin/                     forms + tables for every admin section
│   ├── home/                      hero, live auctions, categories, testimonials
│   ├── layout/                    navbar, footer, theme provider, nav-user
│   ├── product/                   product card, contact modal, favourite button
│   ├── seo/                       JSON-LD
│   └── ui/                        shadcn primitives + custom NumberInput
├── lib/
│   ├── supabase/                  client.ts · server.ts · middleware.ts
│   ├── rate-limit.ts              Redis + in-memory fallback
│   ├── storage.ts                 Storage URL → path → delete
│   └── utils.ts                   cn(), sanitizers, file validators
├── types/database.ts              generated Supabase schema types
└── proxy.ts                       the edge gate
```

**Route groups `(auth)` and `(public)`** are organisational only — they do not
appear in URLs. `(auth)` exists so login and register share one split-screen
layout without affecting `/auctions` or `/admin`.

---

# SLIDE 10 — Database at a Glance

```
                    ┌──────────────┐
                    │  auth.users  │  (managed by Supabase Auth)
                    └──────┬───────┘
                           │ 1:1  (trigger on insert)
                    ┌──────▼───────┐
                    │   profiles   │  role: bidder | admin
                    └──┬────┬───┬──┘
        ┌──────────────┘    │   └──────────────┐
        │                   │                  │
┌───────▼──────┐   ┌────────▼───────┐  ┌───────▼────────┐
│  favorites   │   │     bids      │  │   invoices     │
└───────┬──────┘   └────────┬───────┘  └───────┬────────┘
        │                   │                  │
        │          ┌────────▼───────┐          │
        └─────────▶│     lots       │◀─────────┘
                   │  type: lot |   │
                   │       product  │
                   └───┬────────┬───┘
                       │        │
        ┌──────────────▼─┐   ┌──▼──────────────┐
        │  categories    │   │    banners      │
        │ (self-parent)  │   └─────────────────┘
        └────────────────┘
```

Plus supporting tables: `site_settings` (singleton), `testimonials`,
`contact_messages`, `newsletter_subscribers`, `inquiries`, `shipments`,
`activity_log`, `bid_attempts`, `site_visitors`.

---

# SLIDE 11 — ⭐ The Most Interesting Design Decision: One `lots` Table

**Problem:** auctions and products are 90 % identical — name, slug, description,
images, category, price, status, SEO. Splitting them into two tables duplicates
every query, every admin form and every card component.

**Solution:** a single `lots` table with a discriminator column.

```sql
-- conceptual schema (live database; see note on migrations later)
lots (
  id            uuid primary key,
  type          text,          -- 'lot' (auction) | 'product' (fixed price)
  name          text,
  slug          text unique,
  description   text,
  images        text[],
  category_id   uuid → categories(id),
  starting_bid  numeric,       -- for products: the asking price
  bid_increment numeric,       -- auctions only
  current_bid   numeric,       -- denormalised highest bid
  start_time    timestamptz,   -- auctions only
  end_time      timestamptz,
  status        text,
  featured      boolean,
  video_url     text
)
```

Every public query filters on the discriminator:

```ts
// Auctions  (src/components/home/live-auctions.tsx)
.from("lots").select("…").eq("status", "live").eq("type", "lot")

// Products  (src/components/home/featured-specimens.tsx)
.from("lots").select("…").eq("type", "product").in("categories.type", ["mineral", "gemstone"])
```

**Trade-offs, honestly stated:**

| ✅ Wins | ❌ Costs |
|---|---|
| One card component serves both listing types | Column meaning changes with `type` (`starting_bid` = price) |
| One admin form path | Nullable columns that are "only for auctions" |
| One favourites table, one set of joins | A `CHECK (type IN ('lot','product'))` becomes essential |
| SEO, slugs and images solved once | Not a textbook-normalised model |

**Say:** "This is single-table inheritance. It is a real pattern with real
costs. I chose it because the alternative — two nearly identical tables and two
nearly identical admin panels — was more duplication than a student project can
maintain safely."

---

# SLIDE 12 — `bids`: Append-Only, Never Mutated

```sql
bids (
  id         uuid primary key,
  lot_id     uuid → lots(id) on delete cascade,
  user_id    uuid → profiles(id),
  amount     numeric not null check (amount > 0),
  created_at timestamptz default now()
)
```

**Three rules encoded in the schema:**

1. **Append-only.** A bid is a historical fact. There is no `UPDATE bids`.
2. **Server time.** `created_at` defaults to `now()` — the database clock, not
   the browser's.
3. **Positive amounts only.** Enforced by a `CHECK`, not merely by the UI.

`lots.current_bid` is a **denormalised cache** of `MAX(bids.amount)`. It exists
so the catalogue can render 30 cards without 30 aggregate sub-queries. The
source of truth remains `bids`.

---

# SLIDE 13 — Public Views: Hiding Who Bid

An auction must show *that* bids happened, and roughly *who* — without leaking
emails or user IDs to anonymous visitors.

Two public projections are defined:

- **`auction_lots_public`** — the safe subset of `lots` for anonymous readers
- **`bid_history_public`** — bids with `bidder_label` instead of a real identity,
  plus `is_revealed`

```tsx
// src/components/auction/bid-history.tsx
const { data: bids } = await supabase
  .from("bid_history_public")
  .select("*")
  .eq("lot_id", lotId)
  .eq("is_revealed", true)          // admin controls reveal
  .order("created_at", { ascending: false })
  .limit(10);
```

**Design principle:** *expose a projection, not a table.* A view is the cheapest
form of column-level security and it is impossible for a frontend component to
accidentally `select("*")` an email address.

**Say:** "If you remember one database idea from this project, make it this:
views are not just for convenience, they are an authorisation boundary."

---

# SLIDE 14 — The RPC Layer: Logic That Belongs in the Database

| Function | Signature | Purpose |
|---|---|---|
| `place_bid` | `(p_lot_id, p_amount, p_user_id, p_bidder_name, p_user_key)` | Atomic bid validation + insert |
| `is_admin` | `()` → boolean | Reusable admin predicate for RLS |
| `close_all_expired_auctions` | `()` → count | Batch-close every lot past `end_time` |

Calling one from TypeScript:

```ts
const { data, error } = await supabase.rpc("place_bid", {
  p_lot_id: auction_id,
  p_amount: amount,
  p_user_id: profile.id,
  p_bidder_name: profile.full_name || profile.email,
  p_user_key: profile.id,
});
```

**Why a function instead of an `INSERT`?**

The bid check is read-then-write: *"is my amount ≥ highest + increment?"*
then *"insert it"*. Between those two statements another request can commit.
A function runs **inside one transaction** and can hold a row lock — so the
check and the write are indivisible.

---

# SLIDE 15 — ⭐ Row-Level Security (RLS)

Supabase exposes Postgres directly to the browser using the **anon key**, which
is public by design. RLS is therefore not optional — it *is* the backend
authorisation layer.

```
Every request carries a JWT  →  Postgres evaluates a policy per row
                               →  policy false = row is invisible / unwritable
```

Policy shapes used in this project:

```sql
-- Public catalogue: readable by everyone
create policy "Lots are viewable by everyone"
  on lots for select using (true);

-- A bidder may only read their own favourites
create policy "Users can view own favourites"
  on favorites for select using (auth.uid() = user_id);

-- Destructive operations are admin-only
create policy "Only admins can delete profiles"
  on profiles for delete using (auth.jwt() ->> 'role' = 'admin');
```

**The subtle trap** (documented here because it is a classic exam question):

> `auth.jwt() ->> 'role'` returns the **Postgres role claim** — normally
> `authenticated` or `anon` — *not* `profiles.role`.
>
> Writing `using (auth.jwt() ->> 'role' = 'admin')` therefore matches no
> normal user at all. The correct predicate is a lookup into `profiles`
> (or a custom claim injected into the JWT). This is exactly why
> `is_admin()` exists as a helper.

**Say:** "If an examiner asks 'what is the hardest bug you found in your own
schema?' — this is it. RLS failures are silent: the query returns zero rows
and no error."

---

# SLIDE 16 — Integrity: Constraints, Indexes, Money

**Money is `numeric`, never `float`.**
`numeric(12,2)` is exact decimal arithmetic. Binary floating point cannot
represent `0.10`, and an auction rounding error is a legal problem, not a
cosmetic one.

**Constraints as a second line of defence:**

```sql
check (amount > 0)                 -- no negative bids
check (starting_bid > 0)
check (bid_increment > 0)
check (end_time > start_time)      -- an auction cannot end before it starts
unique (slug)                      -- URLs are stable identifiers
```

**Indexes chosen for the real queries:**

```sql
create index on bids (lot_id);
create index on bids (user_id);
create index on lots (status);
create index on lots (end_time);
create index on profiles (auth_id);
```

- `lots(status)` powers the three filter tabs.
- `lots(end_time)` powers the expiry sweep and "ending soon" ordering.
- `bids(lot_id)` powers history and the `MAX(amount)` lookup inside `place_bid`.

---

# SLIDE 17 — The Bid Pipeline, End to End

```
 ①  BidPanel                     client
     user clicks "Place Bid"
     ────────────────────────────────────────────────
 ②  POST /api/place-bid          server
     ────────────────────────────────────────────────
 ③  getUser()                    → 401 if anonymous
 ④  checkRateLimit()             → 429 if > 5 / 10 s
 ⑤  zod.safeParse()              → 400 if malformed
 ⑥  re-read lot                  → 404 / 400 if wrong state
 ⑦  profile completeness         → 400 requiresProfile
 ⑧  rpc("place_bid")             → atomic transaction
 ⑨  return { success, current_bid }
     ────────────────────────────────────────────────
 ⑩  toast + location.reload()    client
```

**Every layer repeats a check the layer above it already made.** That is not
redundancy — each layer protects against a different attacker:

| Layer | Threat it stops |
|---|---|
| Step ③ | Unauthenticated script |
| Step ④ | Automated bid flooding |
| Step ⑤ | Malformed / oversized / NaN payloads |
| Step ⑥ | Forged status — bidding on a closed lot |
| Step ⑦ | Anonymous throwaway accounts winning goods |
| Step ⑧ | **Two valid bidders racing each other** |

---

# SLIDE 18 — ⭐ Deep Dive: The Endpoint

`src/app/api/place-bid/route.ts` — the only genuinely transactional surface.

```ts
const placeBidSchema = z.object({
  auction_id: z.string().uuid("Invalid auction ID"),
  amount: z.number()
    .positive("Bid amount must be positive")
    .max(10_000_000, "Bid amount exceeds maximum allowed")
    .finite("Bid amount must be a finite number"),
});
```

Three details worth defending in a viva:

**1. `.finite()` is not decoration.**
`JSON.parse('{"amount": 1e999}')` yields `Infinity`. Without `.finite()`,
a bid of `Infinity` passes `.positive()` and `.max()` returns true for `NaN`
comparisons in some encodings. The schema closes that hole explicitly.

**2. Order of operations is deliberate.**
Authenticate → rate-limit → parse → check state → check profile → RPC.
Cheap checks run before expensive ones, and identity is established before
any user-controlled data is parsed.

**3. "Fail closed" status check.**

```ts
const BIDDABLE_STATUSES = new Set(["live", "active"]);

if (!BIDDABLE_STATUSES.has(lot.status)) {
  return NextResponse.json({ … }, { status: 400 });
}
```

The comment in the source explains the reasoning: *accept only statuses that
are explicitly bid-safe*, rather than rejecting a known-bad list. An unexpected
new status value (typo, migration, future feature) then fails **safe** instead
of silently allowing bids on a draft.

---

# SLIDE 19 — ⭐ Deep Dive: Time Is Re-Checked on the Server

```ts
// status says live — but is the clock inside the window?
const now = Date.now();

if (lot.start_time && now < new Date(lot.start_time).getTime()) {
  return NextResponse.json({ success: false, message: "This auction has not started yet" }, { status: 400 });
}

if (lot.end_time && now >= new Date(lot.end_time).getTime()) {
  return NextResponse.json({ success: false, message: "This auction has ended" }, { status: 400 });
}
```

Why this matters:

- The UI hides the bid form when `status !== "live"`, but **the endpoint is
  public**. Anyone can `curl` it.
- A lot can be `live` in the database for a few seconds after `end_time`
  passes, because closing is lazy (slide 22).
- The countdown in the browser uses the *user's* clock. The server uses *its*
  clock. Only one of them is authoritative.

**Say:** "Time is an input you cannot trust from the client — the same way you
cannot trust a price."

---

# SLIDE 20 — ⭐ Deep Dive: Atomicity and the Row Lock

The auction rule is:

> A new bid must be **≥ current highest + increment**.

Naively:

```ts
const highest = await getHighestBid(lotId);     // read
if (amount < highest + increment) reject();
await insertBid(lotId, amount);                 // write
```

Two bidders can both read `highest = 1000`, both pass the check with `1010`,
and both insert. The lot now has two "winning" bids at the same amount.

The fix lives in the stored procedure:

```sql
select * into cur_lot from lots where id = p_lot_id for update;   -- 🔒 serialise
...
if p_amount < coalesce(current_high, starting_bid) + bid_increment then
  return query select false, 'bid_too_low';
end if;
insert into bids (lot_id, user_id, amount) values (…);
```

**`FOR UPDATE`** takes a row-level exclusive lock for the duration of the
transaction. The second request blocks at the `SELECT` until the first commits,
then re-reads the *new* highest bid and is correctly rejected.

This is the difference between **optimistic** checking (read, hope, write) and
**pessimistic locking** (write-lock, check, write). For a low-throughput
auction item, pessimistic locking is the right call: contention is rare and
correctness is everything.

---

# SLIDE 21 — ⭐ Deep Dive: Two-Tier Rate Limiting

`src/lib/rate-limit.ts` is small but solves a genuinely serverless problem.

**Tier 1 — Upstash Redis, sliding window**

```ts
limiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(limit, `${windowSeconds} s`),
  analytics: true,
});
```

A sliding window (rather than a fixed bucket) prevents the classic burst at a
window boundary: 5 bids at 09:59:59 and 5 more at 10:00:00 would pass a fixed
window but not a sliding one.

**Tier 2 — In-memory fallback**

```ts
const memoryStore = new Map<string, { count: number; resetAt: number }>();
```

If Redis is down or unconfigured (local development), the limiter degrades to a
process-local `Map`. Crucially:

```ts
// In-memory fallback (never silently allow)
return checkMemoryLimit(identifier, limit, windowSeconds * 1000);
```

The failure mode is **fail-closed, not fail-open**. A rate limiter that
disappears under load is worse than no limiter, because it gives false comfort.

**Bonus detail — the limiter cache:**

```ts
const limiterCache = new Map<string, Ratelimit>();
function getLimiter(limit: number, windowSeconds: number) {
  const key = `${limit}:${windowSeconds}`;
  …
}
```

Constructing a `Ratelimit` per request is wasteful; the cache key is the
*(limit, window)* pair, so adding a second policy later (e.g. 3 logins/minute)
needs no new plumbing.

---

# SLIDE 22 — ⭐ Deep Dive: The Auction State Machine

Status is not a free-text field toggled by a dropdown. It is a **directed
graph** with legal edges, encoded once and reused.

```ts
// src/components/admin/lot-form.tsx  (and lot-status-form.tsx)
const VALID_TRANSITIONS: Record<string, string[]> = {
  draft:     ["upcoming", "live", "withdrawn"],
  upcoming:  ["live", "draft", "withdrawn"],
  live:      ["closed", "sold", "not_sold", "withdrawn"],
  closed:    ["live", "upcoming", "sold", "not_sold", "withdrawn"],
  sold:      ["closed"],
  not_sold:  ["live", "upcoming", "closed", "withdrawn"],
  withdrawn: ["draft", "upcoming"],
};
```

Rendered as a graph:

```
draft ──▶ upcoming ──▶ live ──▶ closed ──▶ sold
  ▲           │          │        │  │
  │           ▼          ▼        │  └──▶ not_sold
  └──── withdrawn ◀──────┘        │
                ▲                 ▼
                └────────────── reopen (closed → upcoming)
```

**Why a map instead of `if` statements?**

- `sold` can only go back to `closed` — you cannot "unsell" an item into `draft`.
- `withdrawn` cannot jump straight to `live` — it must be re-prepared.
- The same map drives both the admin form and the inline status widget, so the
  rule cannot drift between two screens.

The form also validates *combinations* the map cannot express:

```ts
if (status === "live" && endTime && new Date(endTime) <= now) {
  toast.error("Cannot set status to Live with an end time in the past.");
}
if (status === "live" && imageCount === 0) {
  toast.error("A live auction must have at least one image");
}
if (bidIncrement >= startingBid) {
  toast.error("Bid increment must be less than starting bid");
}
```

**Say:** "A state machine is just a hash map plus discipline — but it converts
a whole class of 'impossible' database states into impossible code paths."

---

# SLIDE 23 — ⭐ Deep Dive: Closing Auctions Without a Scheduler

Problem: an auction's `end_time` passes. Who flips `status` to `closed`?

**Three complementary mechanisms:**

**1. Lazy close-on-read (works with zero infrastructure)**

```tsx
// src/app/(public)/auctions/page.tsx
if (statusFilter === "live") {
  await supabase.rpc("close_all_expired_auctions");
}
// then re-query so the page shows fresh statuses
```

The act of *looking* at the live list closes anything that should be closed.
One batch RPC, not a loop over lots — the source comment says so explicitly.

**2. Detail-page guard**

```tsx
if (lot.status === "live" && new Date(lot.end_time) <= new Date()) {
  await supabase.rpc("close_all_expired_auctions");
  const { data: refreshed } = await /* re-fetch */;
  if (refreshed) Object.assign(lot, refreshed);
}
```

A visitor landing directly on a stale lot URL still sees "ended", not a live
bid box.

**3. Scheduled / manual sweep**

`GET /api/auctions/close-expired` is written for Vercel Cron:

```ts
const authorized = cronSecret
  ? authHeader === `Bearer ${cronSecret}`
  : request.headers.has("x-vercel-cron");
```

and `POST` allows an admin to trigger it by hand. If `CRON_SECRET` is unset,
only Vercel's own cron header is accepted — no accidental public endpoint.

**Trade-off:** lazy closing means a lot can be *logically* expired for a few
seconds while still marked `live`. Slide 19 exists precisely because of that
window.

---

# SLIDE 24 — ⭐ Deep Dive: Anti-Sniping (Designed, Partially Wired)

Sniping = bidding at the last second so no one can respond. The architecture
document specifies the standard defence: **extend the auction** when a bid lands
near the end.

```sql
-- supabase/migrations/002_place_bid_rpc.sql
if cur_auction.end_time - cur_time <= anti_sniping_window then
  update auctions set end_time = cur_auction.end_time + extension
    where id = p_auction_id;
  cur_auction.end_time := cur_auction.end_time + extension;
end if;
```

with `anti_sniping_window = '2 minutes'` and `extension = '2 minutes'`.

**Design points to defend:**

- The extension happens **inside the same transaction** as the bid insert, so
  two near-simultaneous bids could extend twice — which is the correct
  behaviour (each late bid buys everyone more time).
- The new `end_time` is returned to the client, so the countdown can update
  without a page reload.
- The rule lives in SQL, not in the React component — it cannot be bypassed.

**Honest status:** the repository's migration files are an earlier schema
(`auctions`/`bids(auction_id)`) than the live app (`lots`/`bids(lot_id)`), so
the anti-snipe branch must be verified against the deployed `place_bid`. This
is a known gap, listed on slide 37.

---

# SLIDE 25 — ⭐ Deep Dive: The Profile Gate (UX Meets Business Rules)

A bidder must supply a real name, email and phone **before** their first bid —
because winning means someone must be contacted to pay and ship.

Three places enforce it:

```ts
// 1. Server — the authoritative gate
if (!profile?.full_name || !profile?.email || !profile?.phone) {
  return NextResponse.json(
    { success: false, message: "Please complete your profile before placing a bid",
      requiresProfile: true },
    { status: 400 }
  );
}
```

```tsx
// 2. Client — the friendly gate
const isProfileComplete = profile?.full_name && profile?.email && profile?.phone;
…
) : !isProfileComplete ? (
  <form onSubmit={handleSaveProfile}>   {/* inline, no redirect */}
```

**The interesting UX decision:** instead of bouncing the user to `/profile`,
the bid panel **becomes** the profile form. The user never loses the lot they
were looking at. A `requiresProfile: true` flag in the response lets the client
know *why* it failed, so it can switch UI instead of showing a generic error.

**Say:** "Business rules should be enforced server-side and *explained*
client-side. The server says no; the client makes saying yes easy."

---

# SLIDE 26 — ⭐ Deep Dive: `NumberInput`, or Why Controlled Inputs Fight You

A naive numeric field:

```tsx
<input type="number" value={amount} onChange={e => setAmount(Number(e.target.value))} />
```

Typing produces a fight: clearing the field gives `Number("") === 0`, so the
input snaps to `0`, then to `05`, then `5`. Users cannot type `100`.

The project ships a tiny custom primitive that fixes it by keeping **two**
values — the displayed string and the last valid number:

```tsx
export function NumberInput({ value, onValueChange, ...props }: NumberInputProps) {
  const [raw, setRaw] = useState(String(value));
  const [lastEmitted, setLastEmitted] = useState(value);

  // Resync display when the parent changes the value from outside
  if (value !== lastEmitted) {
    setLastEmitted(value);
    setRaw(String(value));
  }

  return (
    <Input
      type="number"
      value={raw}
      onChange={(e) => {
        const next = e.target.value;
        setRaw(next);                                   // always display what was typed
        const parsed = Number(next);
        if (next.trim() !== "" && Number.isFinite(parsed)) {
          onValueChange(parsed);                        // only emit valid numbers
        }
      }}
      {...props}
    />
  );
}
```

**Two techniques worth naming in a viva:**

1. **"Adjusting state during render"** — the `if (value !== lastEmitted)` block is
   React's documented escape hatch for derived state. It is not an anti-pattern;
   it is cheaper than an effect and avoids a visible flicker.
2. **Separating *display* state from *domain* state.** `raw` is a `string`
   because text is what the user types; `value` is a `number` because arithmetic
   is what the bid needs. Conflating them is the bug.

This component is reused everywhere money is entered: bid amounts, starting
bids, increments, prices.

---

# SLIDE 27 — ⭐ Deep Dive: A Theme Provider With No Flash (and No Library)

`src/components/layout/theme-provider.tsx` implements theming in ~60 lines with
no extra dependency, built on `useSyncExternalStore`.

```tsx
function getSnapshot(): Theme {
  return localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
}
function getServerSnapshot(): Theme {
  return "light";                      // server has no localStorage
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const toggle = () => {
    const next = getSnapshot() === "light" ? "dark" : "light";
    localStorage.setItem(STORAGE_KEY, next);
    emitChange();                      // notify same-tab subscribers
  };
  …
}
```

**Why this is non-trivial:**

- `localStorage` is an *external store*. `useSyncExternalStore` is the React 18+
  API designed for exactly this — and it is what makes the component safe for
  concurrent rendering and server rendering.
- The native `storage` event **does not fire in the tab that wrote the value**.
  Hence the manual `listeners` set + `emitChange()`. Without it, clicking the
  toggle would write to storage but never re-render its own tab — a classic bug.
- `getServerSnapshot` returns `"light"`, so server and first client render
  agree. Hydration succeeds; the correct class is applied in an effect.

**Say:** "This is the smallest piece of code in the deck and the one most likely
to appear in a React interview."

---

# SLIDE 28 — ⭐ Deep Dive: The Image Gallery (Touch Physics in React)

Gemstone photography is the product. `image-gallery.tsx` is ~280 lines of
deliberately hand-written interaction:

| Gesture | Implementation |
|---|---|
| Hover zoom (desktop) | Mouse position → `transformOrigin: "{x}% {y}%"`, `scale(2)` |
| Click to open lightbox | Locks `document.body.style.overflow` |
| Pinch zoom (mobile) | Distance between two touches → scale, clamped `[1, 4]` |
| Double-tap zoom | Two taps < 300 ms apart → `scale(2.5)` or reset |
| Keyboard nav | `Escape` closes, `←`/`→` navigate |
| Thumbnails | Index state drives the main `<Image>` |

```tsx
const getTouchDist = (touches: TouchList) => {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.sqrt(dx * dx + dy * dy);          // Euclidean distance
};
```

```tsx
// Hover zoom is pure CSS once you know where the cursor is
style={{
  transform: zoom ? "scale(2)" : "scale(1)",
  transformOrigin: `${position.x}% ${position.y}%`,
}}
```

**Why not a library?** A lightbox library would add 40–80 KB for one screen.
The custom version shares the project's `next/image` pipeline, its Tailwind
tokens and its accessibility behaviour, and it degrades to a plain image when
JavaScript has not hydrated yet.

**Accessibility note (and a known gap):** keyboard navigation exists, but focus
is not trapped inside the lightbox — a real improvement for the roadmap.

---

# SLIDE 29 — ⭐ Deep Dive: Storage Lifecycle (The Leak Nobody Notices)

Uploading is easy. **Deleting the file when the row is deleted** is what most
projects forget, and it silently fills the bucket forever.

`src/lib/storage.ts` solves it by reversing a Supabase public URL back into a
storage path:

```ts
const BUCKET = "lot-images";

function extractStoragePath(url: string): string | null {
  const marker = `${BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const path = url.substring(idx + marker.length);
  const queryIdx = path.indexOf("?");            // strip ?token=…
  return queryIdx !== -1 ? path.substring(0, queryIdx) : path;
}

export async function deleteStorageFiles(urls: (string | null | undefined)[]) {
  const paths = urls.filter(Boolean).map(extractStoragePath).filter(Boolean);
  // supabase.storage.from(BUCKET).remove(paths) — failures are swallowed
}
```

**Why URL → path is necessary:** the database stores *public URLs* (convenient
for `<Image>`, survives bucket renames in the markup), but the Storage API
requires *object paths*. Something has to translate.

**Why failures are swallowed:** a file may already be gone, or the URL may
point outside the bucket. A failed cleanup must never block the user's delete
action. Cleanup is best-effort; the row deletion is the source of truth.

**Called from:** lot forms, product forms, category images, banner images.

---

# SLIDE 30 — The Admin Control Plane

12 sections, all under one guarded layout:

```
/admin                 dashboard (counts, recent activity)
/admin/lots            auction CRUD           /admin/products   product CRUD
/admin/bids            live/upcoming bids     /admin/closed-auctions
/admin/invoices        payment tracking       /admin/categories /subcategories
/admin/banners         hero/category images   /admin/testimonials
/admin/newsletter      subscriber list        /admin/messages   contact inbox
/admin/settings        hero copy + stats
```

**Access:** `profiles.role = 'admin'`, checked in middleware before any admin
page renders.

**Data flow choice:** admin reads happen in **Server Components** (fast, no
loading spinners); admin writes happen in **client components calling Supabase
directly**, protected by RLS.

Why direct writes are defensible here:
- No business logic beyond "save these fields" — unlike bidding, there is no
  race condition to lose.
- RLS still authorises every statement; the anon key is not a bypass.
- It removes ~12 route handlers of boilerplate.

**Where this choice is weakest:** authorisation now depends *entirely* on
correct RLS policies. That is why the `auth.jwt() ->> 'role'` pitfall on slide 15
is the highest-priority item on the roadmap — and why a server-side route
handler (like `place-bid`) is the right pattern for anything transactional.

---

# SLIDE 31 — Authentication: The Three-Client Pattern

Supabase SSR requires **three** client factories, and mixing them up is the
most common integration bug.

| File | Used by | Cookie access |
|---|---|---|
| `lib/supabase/client.ts` | Client Components | Browser cookies, singleton |
| `lib/supabase/server.ts` | Server Components, route handlers | `next/headers` cookies |
| `lib/supabase/middleware.ts` | Edge middleware | Request + response cookies |

```ts
// server.ts — refresh must be written back to the response
setAll(cookiesToSet) {
  try {
    cookiesToSet.forEach(({ name, value, options }) =>
      cookieStore.set(name, value, options));
  } catch {
    // Server Component — cannot set cookies; middleware handles refresh
  }
}
```

```ts
// client.ts — singleton so the auth listener is not re-created per render
let client: ReturnType<typeof createBrowserClient> | null = null;
export function createClient() {
  if (client) return client;
  client = createBrowserClient(url, anonKey);
  return client;
}
```

**The middleware is mandatory**, not optional:

```ts
const { data: { user } } = await supabase.auth.getUser();

if (pathname.startsWith("/admin")) {
  if (!user) redirect to /login?redirect=/admin
  if (profile?.role !== "admin") redirect to /
}
if (pathname === "/login" || pathname === "/register") {
  if (user) redirect to /
}
```

Because Server Components cannot write cookies, only middleware can refresh an
expiring token mid-request. Remove it and users get logged out at random.

---

# SLIDE 32 — Profile Creation: A Database Trigger

There must never be an `auth.users` row without a matching `profiles` row —
otherwise `/admin` role checks and bidding both break.

Two independent mechanisms guarantee it:

**1. The trigger (primary)**

```sql
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (auth_id, email, full_name, phone, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'phone', null),
    coalesce(new.raw_user_meta_data ->> 'role', 'bidder')
  );
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
```

**2. The RLS fallback (secondary)**

```sql
create policy "Authenticated users can insert own profile"
  on profiles for insert
  with check (auth.uid()::text = auth_id::text);
```

**`security definer`** is what makes the trigger legal: it runs with the
privileges of the function owner, so it can write to `profiles` even though the
newly created user has no rights yet.

**Client side**, registration passes the same metadata:

```ts
await supabase.auth.signUp({
  email, password,
  options: { data: { full_name, phone, role: "bidder" } },
});
```

**Say:** "The form is convenience. The trigger is the invariant. If they ever
disagree, the database wins."

---

# SLIDE 33 — Security Posture, Summarised

| Control | Implementation | File |
|---|---|---|
| Route protection | Edge middleware + layout re-check | `proxy.ts`, `admin/layout.tsx` |
| Authorisation | Postgres RLS on every table | `supabase/migrations` |
| Admin API | Explicit role lookup | `api/auctions/close-expired` |
| Input validation | zod schemas, server-side | `api/place-bid` |
| Abuse prevention | Sliding-window rate limit | `lib/rate-limit.ts` |
| Login throttling | 5 attempts → 60 s lockout | `components/login-form.tsx` |
| Password policy | 8–128 chars, upper + lower + digit | `components/register-form.tsx` |
| Transport | HSTS preload, `upgrade` via 2-year max-age | `next.config.ts` |
| XSS | CSP, React escaping, input sanitising | `next.config.ts`, `lib/utils.ts` |
| Clickjacking | `X-Frame-Options`, `frame-ancestors 'none'` | `next.config.ts` |
| Indexing | `X-Robots-Tag: noindex` on `/admin` | `next.config.ts` |
| Secret handling | Cron bearer token, anon key only in browser | `api/auctions/close-expired` |

**Honest caveats to mention before an examiner does:**

- The CSP allows `'unsafe-inline'` and `'unsafe-eval'` in `script-src`, which
  significantly weakens it (Next.js dev tooling demands it; production could use
  nonces).
- The client-side login lockout is UX, not security — it lives in React state
  and resets on reload. Real protection is Supabase Auth's server-side limits.
- `/api/place-bid` still calls the RPC with the **anon key** plus the user's
  JWT, not a service-role key. That is *safer* than the architecture document's
  original plan (no privileged secret in the frontend), but it makes the RPC's
  own `security definer` grants load-bearing.

---

# SLIDE 34 — SEO Engineering

An auction site's inventory is its content; if Google cannot index lots, the
business has no traffic.

**1. Per-lot metadata generated from the database**

```tsx
export async function generateMetadata({ params }) {
  const { id: slug } = await params;
  const { data: lot } = await supabase.from("lots")
    .select("name, description, images, starting_bid, current_bid, status, end_time")
    .eq("slug", slug).single();

  return {
    title: lot.name,
    description: lot.description?.slice(0, 160) ?? `…starting bid $${lot.starting_bid}`,
    alternates: { canonical: `${baseUrl}/auctions/${slug}` },
    openGraph: { …images: [{ url: imageUrl, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", … },
  };
}
```

**2. Structured data (JSON-LD)** — two schemas per auction page:

```tsx
const auctionJsonLd = {
  "@context": "https://schema.org",
  "@type": "Event",
  name: lot.name,
  offers: {
    "@type": "Offer",
    price: lot.current_bid || lot.starting_bid,
    priceCurrency: "USD",
    availability: lot.status === "live"
      ? "https://schema.org/InStock"
      : "https://schema.org/SoldOut",
  },
};
const breadcrumbJsonLd = { "@type": "BreadcrumbList", itemListElement: […] };
```

Plus an `Organization` + `SearchAction` schema on the homepage, which is what
produces a sitelinks search box in Google results.

**3. Dynamic sitemap** — static pages plus every live/upcoming/sold lot and
every product, built at request time from Supabase:

```ts
const { data: auctionLots } = await supabase.from("lots")
  .select("slug, updated_at").eq("type", "lot")
  .in("status", ["live", "upcoming", "sold"]);
```

**4. Canonical URLs** prevent duplicate indexing of `/auctions/x` and
`/auctions/x?ref=…`.

**Say:** "Note the `try/catch` around the sitemap query — if Supabase is down,
the site still serves its static pages instead of returning a 500 to Googlebot."

---

# SLIDE 35 — Performance Techniques in Use

| Technique | Where | Effect |
|---|---|---|
| Server Components | most pages | Catalogue HTML ships with **zero** fetch JS |
| `next/image` | every card/gallery | Responsive `srcset`, AVIF/WebP, lazy by default |
| `priority` on LCP image | gallery, hero | Faster largest-contentful-paint |
| Client islands | BidPanel, gallery, nav | JS only where interaction exists |
| Singleton browser client | `lib/supabase/client.ts` | One auth listener, no reconnect churn |
| Limiter cache | `lib/rate-limit.ts` | No per-request limiter construction |
| Batch RPC | `close_all_expired_auctions` | 1 round-trip instead of N |
| Denormalised `current_bid` | `lots` | No aggregate per catalogue card |
| `numeric` + indexed columns | schema | Correct money, fast filters |
| `minimumCacheTTL: 30 days` | `next.config.ts` | Fewer image revalidations |

**Measured?** Not yet — there is no Lighthouse run recorded in the repo. That
is an honest roadmap item, not a claim.

---

# SLIDE 36 — Known Limitations (state them before they are found)

These are real, visible in the code, and worth owning in a viva:

1. **Migration drift.** `supabase/migrations/001–002` describe an older schema
   (`users`, `products`, `auctions`, `bids.auction_id`, `place_bid(p_auction_id,
   p_bidder_id, p_amount)`). The application actually uses `profiles`, `lots`,
   `bids.lot_id`, and a five-argument `place_bid`. The database **cannot be
   rebuilt from the repository** — only from Supabase's live schema.
   *Fix: regenerate migrations with `supabase db dump`, add CI that fails on drift.*

2. **Generated types are stale and unused.** `src/types/database.ts` is never
   imported, lacks `lots.type`, and its enum disagrees with the statuses the app
   uses (`live`/`upcoming`/`closed`/`not_sold` vs `active`/`scheduled`/`sold_out`).
   *Fix: `supabase gen types typescript`, then type the client as `SupabaseClient<Database>`.*

3. **`close_all_expired_auctions` is undeclared** in the types file, so its
   return value is `any`.

4. **No realtime.** Despite the architecture document, there are no
   `postgres_changes` subscriptions. Bidders see updates only on reload
   (`window.location.reload()` after a bid). *Fix: subscribe to `bids` per lot,
   or use `Broadcast` on a lot channel.*

5. **Sign-up and login friction.** Email confirmation has no callback route
   (`/auth/confirm` is absent), and `/login` is the only login page — including
   for admins — because `/admin` redirects there with `?redirect=/admin`. That
   is why a normal login can *look* like an admin login.
   *Fix: add `/auth/confirm` to exchange the token, set `emailRedirectTo`, and
   either brand the login page as shared or add a separate admin entry point.*

6. **Duplicated queries.** `app/(public)/auctions/page.tsx` builds a filtered
   `query`, never awaits it, then builds an identical `reQuery`.

7. **No tests, no CI, no `npm run check` verified** — `node_modules` was absent
   at analysis time.

8. **CSP is permissive** (`'unsafe-inline'`, `'unsafe-eval'`).

9. **The countdown effect re-creates its interval every tick** because
   `timeLeft` is in the dependency array. Correct output, unnecessary churn.
   *Fix: depend only on `endTime`/`onEnd`, or use `requestAnimationFrame`.*

10. **`sanitizeInput` double-escapes.** It converts `<` to `&lt;` before storage,
    and React escapes again on render — so a stored `&` shows as `&amp;`.

**Say:** "A project that cannot list its own weaknesses is not finished; it is
unexamined. Every item here has a one-line fix path."

---

# SLIDE 37 — What I Learned

1. **The database is the last line of defence.** If a rule matters (money,
   identity, time), it belongs in SQL, not in a `useState`.
2. **RLS failures are silent.** A wrong policy returns `[]`, not an error —
   so authorisation needs integration tests, not manual clicking.
3. **Optimistic UI is a lie you tell politely.** Every bid re-reads the server
   state before it claims success.
4. **State machines beat booleans.** `status: string` plus a transition map
   eliminated a class of "how did this lot get into `sold` from `draft`?" bugs.
5. **Designing for the failure of your dependencies** (Redis → memory,
   Supabase → static sitemap, missing image → placeholder) is what makes a demo
   survive a live presentation.
6. **Type generation is not optional.** The stale `database.ts` is the single
   biggest source of avoidable risk in this codebase.

---

# SLIDE 38 — Roadmap (ordered by risk, not by fun)

| Priority | Item | Why |
|---|---|---|
| P0 | Regenerate migrations + types from live DB | Reproducibility; currently impossible |
| P0 | Verify/fix admin RLS policies (`is_admin()` instead of JWT role claim) | Silent authorisation failure |
| P0 | Add `/auth/confirm` + `emailRedirectTo` | Users cannot complete sign-up |
| P1 | Supabase Realtime on `bids` per lot | Expected auction UX |
| P1 | Move admin writes behind route handlers | Removes reliance on client-trusted RLS |
| P1 | Integration tests for `place_bid` (too low, expired, concurrent) | The money path |
| P2 | Verify anti-sniping is live in the deployed RPC | Fairness |
| P2 | CSP nonces; drop `unsafe-eval` | Real XSS hardening |
| P2 | Lighthouse run + image budget | Performance evidence |
| P3 | Focus trap in the lightbox; dark-mode audit | Accessibility |

---

# SLIDE 39 — Five-Minute Demo Script

| Time | Do this | Say this |
|---|---|---|
| 0:00 | Open `/` | "Server-rendered catalogue; no client fetch for the listing." |
| 0:30 | Click a live lot | "Metadata and JSON-LD are generated per lot. The gallery is the only heavy client island." |
| 1:00 | Inspect the bid box | "Minimum is current + increment; suggestions are precomputed." |
| 1:30 | Log out, click *Place Bid* | "The gate is server-side; this button is convenience." |
| 2:00 | `curl` the endpoint with a fake amount | Show **401**, then **400** for a non-live lot. "Never trust the browser." |
| 3:00 | Admin → create lot with `status = live` but past `end_time` | Show the validation refusing it. "State machine + time checks." |
| 3:45 | Admin → change `draft` → `sold` | Show the transition toast refusing it. |
| 4:15 | `/admin` in a private window | Show redirect to `/login`, then `/` after login as a bidder. |
| 4:40 | Show `close_expired` route | "Cron-authenticated; one batch RPC, not a loop." |

**Backup plan:** if the network fails, show the recorded screenshots plus the
`PLACE_BID` code path in the editor — the story does not depend on the demo
working.

---

# SLIDE 40 — Likely Questions & Short Answers

**"Why not Firebase?"**
Postgres gives me transactions, `FOR UPDATE` locking, constraints and RLS. The
bid path *needs* an atomic read-check-write; that is a database feature, not a
document-store feature.

**"Why is bidding not a normal API call to a table?"**
Because check-then-insert is two statements. The RPC makes it one transaction
with a row lock.

**"How do you stop someone bidding $0.01?"**
Three ways: client `min`, zod `.positive()`, and the RPC's
`amount >= highest + increment` check inside the lock. Only the last one is
authoritative.

**"What happens if two people bid at once?"**
The second transaction blocks on `SELECT … FOR UPDATE`, then re-reads the new
highest bid and is rejected if too low. No lost update, no duplicate winner.

**"How does an auction close?"**
Lazily on read (`close_all_expired_auctions` on the list/detail page), plus a
cron-authenticated `GET /api/auctions/close-expired` for when nobody is looking.

**"Where is the payment logic?"**
There is none, deliberately. Payment is offline (WhatsApp/email + admin
invoices); the software records state, humans move money.

**"Is the admin panel secure?"**
Three gates: the middleware role check, the layout role check, and RLS on the
tables. The honest caveat is that the last gate is only as good as the policies,
and I found a JWT-claim pitfall there (slide 15).

**"Why is the role check in middleware as well as the layout?"**
The layout only protects pages. Middleware also covers admin API routes and
redirects before any admin code renders, so unauthorised requests cost nothing.

**"What would you do with two more weeks?"**
Regenerate the schema and types, add realtime bids, and write integration tests
around `place_bid` — in that order.

---

# SLIDE 41 — Glossary (for the audience)

| Term | Meaning |
|---|---|
| **RSC** | React Server Component — runs on the server, sends no JS |
| **Client island** | A `"use client"` component hydrated in the browser |
| **RPC** | Remote Procedure Call — here, a Postgres function invoked via Supabase |
| **RLS** | Row Level Security — per-row authorisation enforced by Postgres |
| **`FOR UPDATE`** | Row lock that serialises concurrent transactions |
| **Discriminator column** | `lots.type`, which tells one table to behave as two entities |
| **Denormalisation** | Storing a derived value (`current_bid`) for read speed |
| **Sliding window** | Rate-limit algorithm that counts over a moving time period |
| **Idempotence** | Repeating an operation without changing the outcome |
| **LCP** | Largest Contentful Paint — a Core Web Vital |
| **JSON-LD** | Structured data embedded in the page for search engines |

---

# Appendix A — File-to-Concept Map

| Concept | File |
|---|---|
| Edge auth + admin gate | `src/proxy.ts`, `src/lib/supabase/middleware.ts` |
| Server / client / edge Supabase clients | `src/lib/supabase/{server,client,middleware}.ts` |
| Bid endpoint | `src/app/api/place-bid/route.ts` |
| Bid UI + profile gate | `src/components/auction/bid-panel.tsx` |
| Countdown | `src/components/auction/countdown-timer.tsx` |
| Gallery | `src/components/auction/image-gallery.tsx` |
| State machine | `src/components/admin/lot-form.tsx`, `lot-status-form.tsx` |
| Rate limiting | `src/lib/rate-limit.ts` |
| Storage cleanup | `src/lib/storage.ts` |
| Custom number input | `src/components/ui/number-input.tsx` |
| Theme store | `src/components/layout/theme-provider.tsx` |
| SEO metadata | `src/app/(public)/auctions/[id]/page.tsx` |
| Structured data | `src/components/seo/json-ld.tsx` |
| Sitemap | `src/app/sitemap.ts` |
| Security headers | `next.config.ts` |
| Schema | `src/types/database.ts`, `supabase/migrations/` |
| RPCs | `supabase/migrations/002_place_bid_rpc.sql` |
| Profile trigger | `supabase/migrations/005_profile_trigger_and_rls.sql` |
| Design rationale | `architeture.md` |

---

# Appendix B — Numbers to Quote

- **111** TypeScript/TSX source files, **~12,850** lines
- **12** admin sections behind one guarded layout
- **6** layers of defence on a single bid (auth → rate limit → zod → state/time → profile → RPC lock)
- **5 bids / 10 seconds** per user rate limit
- **2 independent** admin role checks + RLS = 3 authorisation gates
- **1** database function that decides whether money changes hands

---

*End of deck. Total: 41 slides. Estimated delivery: 15–20 minutes, or 5 minutes
using the demo script in slide 40.*
