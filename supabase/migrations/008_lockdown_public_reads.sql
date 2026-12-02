-- ============================================
-- 008 — Lock down public reads & audit poisoning
--
-- Fixes:
--   1. `bids` was world-readable (SELECT true for public), exposing real
--      bidder names/user_ids. The anonymized `bid_history_public` view is
--      the only public read path going forward.
--   2. `audit_events` allowed ANY user (even anon) to INSERT forged audit
--      rows ("Audit events are insert-only ... WITH CHECK (true)").
--
-- Safe to re-run. Apply against the LIVE project (not a fresh rebuild):
--   supabase db push   (or paste into the SQL editor)
--
-- NOTE: the live `place_bid`, `close_all_expired_auctions`, and `is_admin()`
-- functions are NOT in this repo. Before relying on this migration set,
-- dump them from the live DB and commit them (supabase db dump --file).
-- ============================================

-- ------------------------------------------------------------------
-- 0. Admin helper (must exist before the policies below)
-- ------------------------------------------------------------------
-- The live project already has `is_admin()`, but a fresh rebuild from this
-- migration set does not. Define it here, idempotently, so this migration is
-- self-contained. `010_admin_rls_hardening.sql` re-asserts it and fixes the
-- legacy JWT-claim policies that still reference the old model.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE auth_id = auth.uid()
      AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM public;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;

-- ------------------------------------------------------------------
-- 1. Admin-only SELECT on bids
-- ------------------------------------------------------------------
-- Add the admin read policy FIRST so there is no window where admins
-- lose access before the public policy is dropped.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'bids' AND policyname = 'bids_admin_read'
  ) THEN
    CREATE POLICY "bids_admin_read" ON bids
      FOR SELECT
      USING (is_admin());
  END IF;
END $$;

-- Also let an authenticated user read their OWN bids (needed for
-- "my bids" style views); everything else goes through bid_history_public.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'bids' AND policyname = 'bids_select_own'
  ) THEN
    CREATE POLICY "bids_select_own" ON bids
      FOR SELECT
      USING (user_id IN (
        SELECT id FROM profiles WHERE auth_id = auth.uid()
      ));
  END IF;
END $$;

-- Drop the public read policy (exact name per live schema)
DROP POLICY IF EXISTS "bids_read_public" ON bids;

-- ------------------------------------------------------------------
-- 2. Audit events: admins read/insert, nobody else
-- ------------------------------------------------------------------
DO $$ BEGIN
  IF to_regclass('public.audit_events') IS NOT NULL THEN
    -- Close the anon-insert hole from 006
    DROP POLICY IF EXISTS "Audit events are insert-only" ON audit_events;
    DROP POLICY IF EXISTS "Audit events insert public" ON audit_events;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE tablename = 'audit_events' AND policyname = 'audit_admin_insert'
    ) THEN
      CREATE POLICY "audit_admin_insert" ON audit_events
        FOR INSERT
        WITH CHECK (is_admin());
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE tablename = 'audit_events' AND policyname = 'audit_admin_read'
    ) THEN
      CREATE POLICY "audit_admin_read" ON audit_events
        FOR SELECT
        USING (is_admin());
    END IF;

    -- Keep it append-only for everyone except service role
    DROP POLICY IF EXISTS "No updates to audit events" ON audit_events;
    CREATE POLICY "No updates to audit events"
      ON audit_events FOR UPDATE USING (false);

    DROP POLICY IF EXISTS "No deletes from audit events" ON audit_events;
    CREATE POLICY "No deletes from audit events"
      ON audit_events FOR DELETE USING (false);
  END IF;
END $$;

-- ------------------------------------------------------------------
-- 3. Defense in depth on lots: status/time sanity
-- ------------------------------------------------------------------
DO $$ BEGIN
  BEGIN
    ALTER TABLE lots ADD CONSTRAINT lots_time_order CHECK (end_time > start_time);
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

DO $$ BEGIN
  BEGIN
    ALTER TABLE bids ADD CONSTRAINT bids_amount_positive CHECK (amount > 0);
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;
