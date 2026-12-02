# Database migrations

> **The live Supabase project is the source of truth.** This folder is a
> partial history, not a full rebuild script. Dump the live schema and
> functions before recreating a project:
>
> ```bash
> supabase db dump --file supabase/schema.sql
> ```

## What is in here

| Range | Status | Notes |
|---|---|---|
| `001`–`004` | Legacy | Describe the original `users` / `products` / `auctions` / `bids.auction_id` schema and its seed data. |
| `002` | Legacy | Defines the old 3-argument `place_bid`. **Do not apply to production.** The live app uses the 5-argument `place_bid(p_lot_id, p_amount, p_user_id, p_bidder_name, p_user_key)`. |
| `005`–`007` | Historical | Profile trigger, early RLS, and category type fixes. Assumes tables from the live schema. |
| `008` | **Apply** | Removes public bid reads, locks down `audit_events`, defines `is_admin()`. |
| `009` | **Apply** | Normalises `categories.type` to `gemstone` / `mineral`. |
| `010` | **Apply** | Critical role-escalation fix, `is_admin()` re-assertion, policy reconciliation, email sync. |

## Live-only objects

These are not defined in this repository and must be dumped from the live
database before a rebuild:

- `place_bid(p_lot_id, p_amount, p_user_id, p_bidder_name, p_user_key)`
- `close_all_expired_auctions()`
- views such as `bid_history_public` and `auction_lots_public`
- any storage buckets and policies

## Applying the production hardening set

Apply `008`, `009`, and `010` in order. They are written to be idempotent and
safe to re-run. Verify admin access still works afterwards, and confirm a
non-admin cannot change their own role:

```sql
-- as an authenticated non-admin, this must fail
update profiles set role = 'admin' where auth_id = auth.uid();
```
