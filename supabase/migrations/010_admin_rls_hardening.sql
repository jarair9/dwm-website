-- ============================================
-- 010 — Admin helper, role-escalation fix, and policy reconciliation
-- ============================================
-- Apply this against the LIVE project after 008/009. It is idempotent and
-- safe to re-run.
--
-- What it fixes
-- -------------
-- 1. `is_admin()` is committed (it existed only in the live database).
-- 2. CRITICAL: signup metadata could set `role = 'admin'`. `handle_new_user`
--    trusted `raw_user_meta_data.role`, and `profiles` had no guard against a
--    user writing their own `role`. Both paths are closed here.
-- 3. Legacy policies from 003/006 used `auth.jwt() ->> 'role' = 'admin'`.
--    In Supabase that claim is the *Postgres* role (`authenticated`/`anon`),
--    never `admin`, so those policies always failed closed. They are replaced
--    with `is_admin()` so fresh rebuilds behave like production.
-- 4. `profiles.email` now follows `auth.users.email`, so changing the sign-in
--    address (via `supabase.auth.updateUser`) keeps the profile in sync.
--
-- NOTE: `place_bid` and `close_all_expired_auctions` are live-only functions.
-- They are intentionally NOT redefined here — dump them from the live database
-- (`supabase db dump --file supabase/schema.sql`) before rebuilding from
-- scratch. See README → Production deployment.
-- ============================================

-- ------------------------------------------------------------------
-- 1. Admin helper
-- ------------------------------------------------------------------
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
-- 2. Signup trigger: role is always 'bidder'
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (auth_id, email, full_name, phone, role)
  VALUES (
    new.id,
    new.email,
    COALESCE(new.raw_user_meta_data ->> 'full_name', ''),
    COALESCE(new.raw_user_meta_data ->> 'phone', NULL),
    -- Never trust user-supplied metadata for authorisation.
    'bidder'
  )
  ON CONFLICT (auth_id) DO NOTHING;
  RETURN new;
END;
$$;

-- Profiles created outside the trigger must also start as bidders.
ALTER TABLE public.profiles ALTER COLUMN role SET DEFAULT 'bidder';

-- ------------------------------------------------------------------
-- 3. Role guard on profiles (insert + update)
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_profile_role()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF new.role IS NULL OR new.role = '' THEN
      new.role := 'bidder';
    END IF;
    -- Block self-assignment from a real user session. `auth.uid()` is null for
    -- the signup trigger, the SQL editor, and service-role jobs, which are
    -- trusted server-side contexts.
    IF auth.uid() IS NOT NULL
       AND new.role <> 'bidder'
       AND NOT public.is_admin() THEN
      new.role := 'bidder';
    END IF;
    RETURN new;
  END IF;

  IF new.role IS DISTINCT FROM old.role
     AND auth.uid() IS NOT NULL
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can change profile roles'
      USING ERRCODE = '42501';
  END IF;

  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS enforce_profile_role_insert ON public.profiles;
CREATE TRIGGER enforce_profile_role_insert
  BEFORE INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_role();

DROP TRIGGER IF EXISTS enforce_profile_role_update ON public.profiles;
CREATE TRIGGER enforce_profile_role_update
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_role();

-- ------------------------------------------------------------------
-- 4. Keep profiles.email in sync with auth.users.email
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_user_email_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles
     SET email = new.email,
         updated_at = now()
   WHERE auth_id = new.id
     AND email IS DISTINCT FROM new.email;
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_email_changed ON auth.users;
CREATE TRIGGER on_auth_user_email_changed
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_user_email_change();

-- Backfill rows that drifted before the trigger existed.
UPDATE public.profiles p
   SET email = u.email,
       updated_at = now()
  FROM auth.users u
 WHERE p.auth_id = u.id
   AND p.email IS DISTINCT FROM u.email;

-- ------------------------------------------------------------------
-- 5. Reconcile policies that still use the JWT-claim admin check
-- ------------------------------------------------------------------
-- Every block drops both the legacy (003/006) names and the current names
-- before recreating, so the migration is idempotent.

-- categories -------------------------------------------------------
DO $$ BEGIN
  IF to_regclass('public.categories') IS NULL THEN RETURN; END IF;
  DROP POLICY IF EXISTS "Only admins can insert categories" ON categories;
  DROP POLICY IF EXISTS "Only admins can update categories" ON categories;
  DROP POLICY IF EXISTS "Only admins can delete categories" ON categories;
  DROP POLICY IF EXISTS "Categories are viewable by everyone" ON categories;
  DROP POLICY IF EXISTS categories_read_public ON categories;
  DROP POLICY IF EXISTS categories_admin_insert ON categories;
  DROP POLICY IF EXISTS categories_admin_update ON categories;
  DROP POLICY IF EXISTS categories_admin_delete ON categories;

  CREATE POLICY categories_read_public ON categories
    FOR SELECT USING (true);
  CREATE POLICY categories_admin_insert ON categories
    FOR INSERT WITH CHECK (public.is_admin());
  CREATE POLICY categories_admin_update ON categories
    FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
  CREATE POLICY categories_admin_delete ON categories
    FOR DELETE USING (public.is_admin());
END $$;

-- banners ----------------------------------------------------------
DO $$ BEGIN
  IF to_regclass('public.banners') IS NULL THEN RETURN; END IF;
  DROP POLICY IF EXISTS "Active banners are viewable by everyone" ON banners;
  DROP POLICY IF EXISTS "Admins can view all banners" ON banners;
  DROP POLICY IF EXISTS "Only admins can insert banners" ON banners;
  DROP POLICY IF EXISTS "Only admins can update banners" ON banners;
  DROP POLICY IF EXISTS "Only admins can delete banners" ON banners;
  DROP POLICY IF EXISTS banners_read_public ON banners;
  DROP POLICY IF EXISTS banners_admin_insert ON banners;
  DROP POLICY IF EXISTS banners_admin_update ON banners;
  DROP POLICY IF EXISTS banners_admin_delete ON banners;

  CREATE POLICY banners_read_public ON banners
    FOR SELECT USING (true);
  CREATE POLICY banners_admin_insert ON banners
    FOR INSERT WITH CHECK (public.is_admin());
  CREATE POLICY banners_admin_update ON banners
    FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
  CREATE POLICY banners_admin_delete ON banners
    FOR DELETE USING (public.is_admin());
END $$;

-- testimonials -----------------------------------------------------
DO $$ BEGIN
  IF to_regclass('public.testimonials') IS NULL THEN RETURN; END IF;
  DROP POLICY IF EXISTS "Only admins can manage testimonials" ON testimonials;
  DROP POLICY IF EXISTS "Testimonials are viewable by everyone" ON testimonials;
  DROP POLICY IF EXISTS testimonials_read_public ON testimonials;
  DROP POLICY IF EXISTS testimonials_admin_insert ON testimonials;
  DROP POLICY IF EXISTS testimonials_admin_update ON testimonials;
  DROP POLICY IF EXISTS testimonials_admin_delete ON testimonials;

  CREATE POLICY testimonials_read_public ON testimonials
    FOR SELECT USING (true);
  CREATE POLICY testimonials_admin_insert ON testimonials
    FOR INSERT WITH CHECK (public.is_admin());
  CREATE POLICY testimonials_admin_update ON testimonials
    FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
  CREATE POLICY testimonials_admin_delete ON testimonials
    FOR DELETE USING (public.is_admin());
END $$;

-- reviews ----------------------------------------------------------
DO $$ BEGIN
  IF to_regclass('public.reviews') IS NULL THEN RETURN; END IF;
  DROP POLICY IF EXISTS "public reads reviews" ON reviews;
  DROP POLICY IF EXISTS "Reviews are viewable by everyone" ON reviews;
  DROP POLICY IF EXISTS reviews_admin_insert ON reviews;
  DROP POLICY IF EXISTS reviews_admin_update ON reviews;
  DROP POLICY IF EXISTS reviews_admin_delete ON reviews;

  CREATE POLICY "public reads reviews" ON reviews
    FOR SELECT USING (true);
  CREATE POLICY reviews_admin_insert ON reviews
    FOR INSERT WITH CHECK (public.is_admin());
  CREATE POLICY reviews_admin_update ON reviews
    FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
  CREATE POLICY reviews_admin_delete ON reviews
    FOR DELETE USING (public.is_admin());
END $$;

-- invoices ---------------------------------------------------------
DO $$ BEGIN
  IF to_regclass('public.invoices') IS NULL THEN RETURN; END IF;
  DROP POLICY IF EXISTS "Admins can manage invoices" ON invoices;
  DROP POLICY IF EXISTS "admins manage invoices" ON invoices;
  CREATE POLICY "admins manage invoices" ON invoices
    FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
END $$;

-- shipments --------------------------------------------------------
DO $$ BEGIN
  IF to_regclass('public.shipments') IS NULL THEN RETURN; END IF;
  DROP POLICY IF EXISTS "admins manage shipments" ON shipments;
  CREATE POLICY "admins manage shipments" ON shipments
    FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
END $$;

-- inquiries --------------------------------------------------------
DO $$ BEGIN
  IF to_regclass('public.inquiries') IS NULL THEN RETURN; END IF;
  DROP POLICY IF EXISTS "admins manage inquiries" ON inquiries;
  CREATE POLICY "admins manage inquiries" ON inquiries
    FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
END $$;

-- consignment_submissions -----------------------------------------
DO $$ BEGIN
  IF to_regclass('public.consignment_submissions') IS NULL THEN RETURN; END IF;
  DROP POLICY IF EXISTS "admins manage consignments" ON consignment_submissions;
  CREATE POLICY "admins manage consignments" ON consignment_submissions
    FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
END $$;

-- activity_log -----------------------------------------------------
DO $$ BEGIN
  IF to_regclass('public.activity_log') IS NULL THEN RETURN; END IF;
  DROP POLICY IF EXISTS "admins read activity" ON activity_log;
  DROP POLICY IF EXISTS "admins write activity" ON activity_log;
  CREATE POLICY "admins read activity" ON activity_log
    FOR SELECT USING (public.is_admin());
  CREATE POLICY "admins write activity" ON activity_log
    FOR INSERT WITH CHECK (public.is_admin());
END $$;

-- site_settings ----------------------------------------------------
DO $$ BEGIN
  IF to_regclass('public.site_settings') IS NULL THEN RETURN; END IF;
  DROP POLICY IF EXISTS "Only admins can read site settings" ON site_settings;
  DROP POLICY IF EXISTS "Only admins can update site settings" ON site_settings;
  DROP POLICY IF EXISTS settings_read_public ON site_settings;
  DROP POLICY IF EXISTS settings_admin_insert ON site_settings;
  DROP POLICY IF EXISTS settings_admin_update ON site_settings;

  CREATE POLICY settings_read_public ON site_settings
    FOR SELECT USING (true);
  CREATE POLICY settings_admin_insert ON site_settings
    FOR INSERT WITH CHECK (public.is_admin());
  CREATE POLICY settings_admin_update ON site_settings
    FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
END $$;

-- lot_media --------------------------------------------------------
DO $$ BEGIN
  IF to_regclass('public.lot_media') IS NULL THEN RETURN; END IF;
  DROP POLICY IF EXISTS "Lot media is viewable by everyone" ON lot_media;
  DROP POLICY IF EXISTS "Only admins can insert lot media" ON lot_media;
  DROP POLICY IF EXISTS "Only admins can update lot media" ON lot_media;
  DROP POLICY IF EXISTS "Only admins can delete lot media" ON lot_media;

  CREATE POLICY "Lot media is viewable by everyone" ON lot_media
    FOR SELECT USING (true);
  CREATE POLICY "Only admins can insert lot media" ON lot_media
    FOR INSERT WITH CHECK (public.is_admin());
  CREATE POLICY "Only admins can update lot media" ON lot_media
    FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
  CREATE POLICY "Only admins can delete lot media" ON lot_media
    FOR DELETE USING (public.is_admin());
END $$;

-- lots -------------------------------------------------------------
DO $$ BEGIN
  IF to_regclass('public.lots') IS NULL THEN RETURN; END IF;
  DROP POLICY IF EXISTS "Auctions are viewable by everyone" ON lots;
  DROP POLICY IF EXISTS lots_read_public ON lots;
  DROP POLICY IF EXISTS lots_admin_insert ON lots;
  DROP POLICY IF EXISTS lots_admin_update ON lots;
  DROP POLICY IF EXISTS lots_admin_delete ON lots;

  -- Drafts stay private; everything else is public.
  CREATE POLICY lots_read_public ON lots
    FOR SELECT USING (status <> 'draft');
  CREATE POLICY lots_admin_insert ON lots
    FOR INSERT WITH CHECK (public.is_admin());
  CREATE POLICY lots_admin_update ON lots
    FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
  CREATE POLICY lots_admin_delete ON lots
    FOR DELETE USING (public.is_admin());
END $$;

-- profiles ---------------------------------------------------------
DO $$ BEGIN
  IF to_regclass('public.profiles') IS NULL THEN RETURN; END IF;
  DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
  DROP POLICY IF EXISTS "Admins can view all users" ON profiles;
  DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
  DROP POLICY IF EXISTS "Admins can update all users" ON profiles;
  DROP POLICY IF EXISTS "Authenticated users can insert own profile" ON profiles;
  DROP POLICY IF EXISTS "Only admins can delete profiles" ON profiles;
  DROP POLICY IF EXISTS profiles_select_own_or_admin ON profiles;
  DROP POLICY IF EXISTS profiles_update_own_no_role ON profiles;
  DROP POLICY IF EXISTS profiles_update_admin ON profiles;
  DROP POLICY IF EXISTS profiles_admin_delete ON profiles;

  CREATE POLICY profiles_select_own_or_admin ON profiles
    FOR SELECT USING (auth.uid() = auth_id OR public.is_admin());
  CREATE POLICY "Authenticated users can insert own profile" ON profiles
    FOR INSERT WITH CHECK (auth.uid() = auth_id);
  -- Role changes are blocked by enforce_profile_role(), not by this policy.
  CREATE POLICY profiles_update_own_no_role ON profiles
    FOR UPDATE USING (auth.uid() = auth_id) WITH CHECK (auth.uid() = auth_id);
  CREATE POLICY profiles_update_admin ON profiles
    FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
  CREATE POLICY profiles_admin_delete ON profiles
    FOR DELETE USING (public.is_admin());
END $$;

-- favorites --------------------------------------------------------
DO $$ BEGIN
  IF to_regclass('public.favorites') IS NULL THEN RETURN; END IF;
  DROP POLICY IF EXISTS favorites_select_own ON favorites;
  DROP POLICY IF EXISTS favorites_insert_own ON favorites;
  DROP POLICY IF EXISTS favorites_delete_own ON favorites;

  CREATE POLICY favorites_select_own ON favorites
    FOR SELECT USING (
      user_id IN (SELECT id FROM profiles WHERE auth_id = auth.uid())
    );
  CREATE POLICY favorites_insert_own ON favorites
    FOR INSERT WITH CHECK (
      user_id IN (SELECT id FROM profiles WHERE auth_id = auth.uid())
    );
  CREATE POLICY favorites_delete_own ON favorites
    FOR DELETE USING (
      user_id IN (SELECT id FROM profiles WHERE auth_id = auth.uid())
    );
END $$;

-- bids: never public, even if 008 was skipped ----------------------
DO $$ BEGIN
  IF to_regclass('public.bids') IS NULL THEN RETURN; END IF;
  DROP POLICY IF EXISTS "Bids are viewable by authenticated users" ON bids;
  DROP POLICY IF EXISTS bids_read_public ON bids;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'bids' AND policyname = 'bids_admin_read'
  ) THEN
    CREATE POLICY bids_admin_read ON bids FOR SELECT USING (public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'bids' AND policyname = 'bids_select_own'
  ) THEN
    CREATE POLICY bids_select_own ON bids
      FOR SELECT USING (
        user_id IN (SELECT id FROM profiles WHERE auth_id = auth.uid())
      );
  END IF;
END $$;

-- ------------------------------------------------------------------
-- 6. Refresh PostgREST's schema cache
-- ------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';
