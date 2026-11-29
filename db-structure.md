## Table `bid_history_public`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `uuid` | Primary |
| `lot_id` | `text` |  |
| `bidder_label` | `text` |  |
| `amount` | `numeric` |  Nullable |
| `currency` | `text` |  |
| `event_type` | `text` |  |
| `created_at` | `timestamptz` |  |
| `is_revealed` | `bool` |  |

## Table `auction_lots_public`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `lot_id` | `text` | Primary |
| `format` | `text` |  |
| `reveal_at` | `timestamptz` |  Nullable |

## Table `lot_media`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `uuid` | Primary |
| `lot_id` | `uuid` |  Nullable |
| `media_type` | `text` |  Nullable |
| `url` | `text` |  |
| `sort_order` | `int4` |  Nullable |

## Table `watchlist`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `user_id` | `uuid` | Primary |
| `lot_id` | `uuid` | Primary |
| `notify_on_bid` | `bool` |  Nullable |
| `created_at` | `timestamptz` |  Nullable |

## Table `consignment_submissions`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `uuid` | Primary |
| `submitter_name` | `text` |  |
| `submitter_email` | `text` |  |
| `submitter_phone` | `text` |  Nullable |
| `item_description` | `text` |  Nullable |
| `photos` | `jsonb` |  Nullable |
| `asking_price` | `numeric` |  Nullable |
| `status` | `consignment_status` |  Nullable |
| `admin_notes` | `text` |  Nullable |
| `created_at` | `timestamptz` |  Nullable |

## Table `inquiries`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `uuid` | Primary |
| `type` | `inquiry_type` |  |
| `name` | `text` |  |
| `email` | `text` |  Nullable |
| `phone` | `text` |  Nullable |
| `country_code` | `text` |  Nullable |
| `department` | `department_type` |  Nullable |
| `preferred_callback_time` | `text` |  Nullable |
| `scheduled_date` | `date` |  Nullable |
| `hear_about_us` | `text` |  Nullable |
| `message` | `text` |  Nullable |
| `status` | `text` |  Nullable |
| `created_at` | `timestamptz` |  Nullable |

## Table `invoices`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `uuid` | Primary |
| `lot_id` | `uuid` |  Nullable |
| `buyer_id` | `uuid` |  Nullable |
| `amount` | `numeric` |  |
| `status` | `invoice_status` |  Nullable |
| `due_at` | `timestamptz` |  Nullable |
| `stripe_payment_intent_id` | `text` |  Nullable |
| `created_at` | `timestamptz` |  Nullable |

## Table `shipments`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `uuid` | Primary |
| `invoice_id` | `uuid` |  Nullable |
| `carrier` | `text` |  Nullable |
| `tracking_number` | `text` |  Nullable |
| `status` | `shipment_status` |  Nullable |
| `insured` | `bool` |  Nullable |
| `created_at` | `timestamptz` |  Nullable |

## Table `reviews`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `uuid` | Primary |
| `author_name` | `text` |  |
| `author_photo_url` | `text` |  Nullable |
| `body` | `text` |  |
| `source` | `text` |  Nullable |
| `is_featured` | `bool` |  Nullable |
| `rating` | `int2` |  |
| `created_at` | `timestamptz` |  Nullable |

## Table `activity_log`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `uuid` | Primary |
| `action` | `text` |  |
| `entity_type` | `text` |  Nullable |
| `entity_id` | `uuid` |  Nullable |
| `entity_title` | `text` |  Nullable |
| `created_at` | `timestamptz` |  |

## Table `site_visitors`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `uuid` | Primary |
| `visitor_id` | `text` |  |
| `page` | `text` |  |
| `user_agent` | `text` |  Nullable |
| `referrer` | `text` |  Nullable |
| `created_at` | `timestamptz` |  |

## Table `profiles`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `uuid` | Primary |
| `auth_id` | `uuid` |  Nullable Unique |
| `email` | `text` |  Unique |
| `full_name` | `text` |  |
| `phone` | `text` |  Nullable |
| `whatsapp` | `text` |  Nullable |
| `role` | `text` |  |
| `created_at` | `timestamptz` |  |
| `updated_at` | `timestamptz` |  |

## Table `categories`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `uuid` | Primary |
| `name` | `text` |  |
| `slug` | `text` |  Unique |
| `type` | `text` |  |
| `parent_id` | `uuid` |  Nullable |
| `description` | `text` |  Nullable |
| `image_url` | `text` |  Nullable |
| `created_at` | `timestamptz` |  |

## Table `lots`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `uuid` | Primary |
| `slug` | `text` |  Unique |
| `name` | `text` |  |
| `description` | `text` |  Nullable |
| `starting_bid` | `numeric` |  |
| `current_bid` | `numeric` |  Nullable |
| `bid_increment` | `numeric` |  |
| `start_time` | `timestamptz` |  |
| `end_time` | `timestamptz` |  |
| `status` | `text` |  |
| `category_id` | `uuid` |  Nullable |
| `images` | `_text` |  |
| `video_url` | `text` |  Nullable |
| `featured` | `bool` |  |
| `created_at` | `timestamptz` |  |
| `updated_at` | `timestamptz` |  |
| `type` | `text` |  |

## Table `bids`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `uuid` | Primary |
| `lot_id` | `uuid` |  |
| `user_id` | `uuid` |  |
| `bidder_name` | `text` |  |
| `amount` | `numeric` |  |
| `created_at` | `timestamptz` |  |

## Table `bid_attempts`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `int8` | Primary Identity |
| `user_key` | `text` |  |
| `created_at` | `timestamptz` |  |

## Table `newsletter_subscribers`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `uuid` | Primary |
| `email` | `text` |  Unique |
| `created_at` | `timestamptz` |  |

## Table `contact_messages`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `uuid` | Primary |
| `name` | `text` |  |
| `email` | `text` |  |
| `subject` | `text` |  Nullable |
| `message` | `text` |  |
| `resolved` | `bool` |  |
| `created_at` | `timestamptz` |  |

## Table `testimonials`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `uuid` | Primary |
| `author` | `text` |  |
| `location` | `text` |  Nullable |
| `content` | `text` |  |
| `rating` | `int4` |  |
| `created_at` | `timestamptz` |  |
| `author_photo_url` | `text` |  Nullable |

## Table `site_settings`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `int4` | Primary |
| `hero_headline` | `text` |  |
| `hero_subheadline` | `text` |  Nullable |
| `hero_image` | `text` |  Nullable |
| `hero_cta_label` | `text` |  Nullable |
| `hero_cta_url` | `text` |  Nullable |
| `updated_at` | `timestamptz` |  |
| `hero_banners` | `jsonb` |  Nullable |
| `hero_heading_line2` | `text` |  Nullable |
| `hero_cta2_label` | `text` |  Nullable |
| `hero_cta2_url` | `text` |  Nullable |
| `hero_stat1_value` | `text` |  Nullable |
| `hero_stat1_label` | `text` |  Nullable |
| `hero_stat2_value` | `text` |  Nullable |
| `hero_stat2_label` | `text` |  Nullable |
| `hero_stat3_value` | `text` |  Nullable |
| `hero_stat3_label` | `text` |  Nullable |

## Table `banners`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `uuid` | Primary |
| `image` | `text` |  Nullable |
| `title` | `text` |  Nullable |
| `description` | `text` |  Nullable |
| `cta_label` | `text` |  Nullable |
| `cta_url` | `text` |  Nullable |
| `page_type` | `text` |  |
| `page_slug` | `text` |  Nullable |
| `sort_order` | `int4` |  |
| `created_at` | `timestamptz` |  |
| `dark_image` | `text` |  Nullable |
| `dark_title` | `text` |  Nullable |
| `dark_description` | `text` |  Nullable |
| `dark_cta_label` | `text` |  Nullable |
| `dark_cta_url` | `text` |  Nullable |
| `mobile_image` | `text` |  Nullable |

## Table `favorites`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `user_id` | `uuid` | Primary |
| `lot_id` | `uuid` | Primary |
| `created_at` | `timestamptz` |  Nullable |

## Custom Types / Enums

### `vertical_type`

`minerals` | `gemstones`

### `lot_format`

`auction` | `buy_now`

### `lot_status`

`draft` | `scheduled` | `active` | `sold` | `not_sold` | `awaiting_payment` | `sold_out` | `withdrawn`

### `bid_status`

`active` | `outbid` | `won` | `retracted`

### `consignment_status`

`new` | `reviewing` | `offer_made` | `accepted` | `declined`

### `inquiry_type`

`inquiry` | `call_back`

### `department_type`

`sales` | `customer_support`

### `invoice_status`

`unpaid` | `paid` | `overdue` | `cancelled`

### `shipment_status`

`pending` | `shipped` | `delivered` | `returned`

## RLS Policies

### `bid_history_public`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `bid_history_public_read` | SELECT | anon, authenticated | PERMISSIVE | `true` | — |

### `auction_lots_public`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `auction_lots_public_read` | SELECT | anon, authenticated | PERMISSIVE | `true` | — |

### `reviews`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `public reads reviews` | SELECT | public | PERMISSIVE | `true` | — |
| `reviews_admin_delete` | DELETE | public | PERMISSIVE | `is_admin()` | — |
| `reviews_admin_insert` | INSERT | public | PERMISSIVE | — | `is_admin()` |
| `reviews_admin_update` | UPDATE | public | PERMISSIVE | `is_admin()` | `is_admin()` |

### `site_visitors`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `visitors can record page views` | INSERT | anon, authenticated | PERMISSIVE | — | `((char_length(visitor_id) >= 1) AND (char_length(visitor_id) <= 128))` |
| `admins read visitors` | SELECT | authenticated | PERMISSIVE | `( SELECT is_admin() AS is_admin)` | — |

### `watchlist`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `users manage own watchlist` | ALL | authenticated | PERMISSIVE | `(user_id = ( SELECT auth.uid() AS uid))` | `(user_id = ( SELECT auth.uid() AS uid))` |

### `categories`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `categories_admin_insert` | INSERT | public | PERMISSIVE | — | `is_admin()` |
| `categories_admin_update` | UPDATE | public | PERMISSIVE | `is_admin()` | `is_admin()` |
| `categories_admin_delete` | DELETE | public | PERMISSIVE | `is_admin()` | — |
| `categories_read_public` | SELECT | public | PERMISSIVE | `true` | — |

### `lot_media`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `Only admins can insert lot media` | INSERT | public | PERMISSIVE | — | `is_admin()` |
| `Only admins can update lot media` | UPDATE | public | PERMISSIVE | `is_admin()` | — |
| `Only admins can delete lot media` | DELETE | public | PERMISSIVE | `is_admin()` | — |
| `Lot media is viewable by everyone` | SELECT | public | PERMISSIVE | `true` | — |

### `inquiries`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `admins manage inquiries` | ALL | authenticated | PERMISSIVE | `( SELECT is_admin() AS is_admin)` | `( SELECT is_admin() AS is_admin)` |

### `consignment_submissions`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `admins manage consignments` | ALL | authenticated | PERMISSIVE | `( SELECT is_admin() AS is_admin)` | `( SELECT is_admin() AS is_admin)` |

### `invoices`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `admins manage invoices` | ALL | authenticated | PERMISSIVE | `( SELECT is_admin() AS is_admin)` | `( SELECT is_admin() AS is_admin)` |

### `shipments`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `admins manage shipments` | ALL | authenticated | PERMISSIVE | `( SELECT is_admin() AS is_admin)` | `( SELECT is_admin() AS is_admin)` |

### `activity_log`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `admins read activity` | SELECT | authenticated | PERMISSIVE | `( SELECT is_admin() AS is_admin)` | — |
| `admins write activity` | INSERT | authenticated | PERMISSIVE | — | `( SELECT is_admin() AS is_admin)` |

### `profiles`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `profiles_select_own_or_admin` | SELECT | public | PERMISSIVE | `((auth.uid() = auth_id) OR is_admin())` | — |
| `Authenticated users can insert own profile` | INSERT | public | PERMISSIVE | — | `((auth.uid())::text = (auth_id)::text)` |
| `profiles_admin_delete` | DELETE | public | PERMISSIVE | `is_admin()` | — |
| `profiles_update_own_no_role` | UPDATE | public | PERMISSIVE | `(auth.uid() = auth_id)` | `(auth.uid() = auth_id)` |
| `profiles_update_admin` | UPDATE | public | PERMISSIVE | `is_admin()` | `is_admin()` |

### `lots`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `lots_read_public` | SELECT | public | PERMISSIVE | `(status <> 'draft'::text)` | — |
| `lots_admin_insert` | INSERT | public | PERMISSIVE | — | `is_admin()` |
| `lots_admin_update` | UPDATE | public | PERMISSIVE | `is_admin()` | `is_admin()` |
| `lots_admin_delete` | DELETE | public | PERMISSIVE | `is_admin()` | — |

### `bids`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `bids_read_public` | SELECT | public | PERMISSIVE | `true` | — |
| `bids_admin_delete` | DELETE | public | PERMISSIVE | `is_admin()` | — |

### `bid_attempts`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `bid_attempts_none` | ALL | public | PERMISSIVE | `false` | — |

### `newsletter_subscribers`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `newsletter_insert_public` | INSERT | public | PERMISSIVE | — | `true` |
| `newsletter_select_admin` | SELECT | public | PERMISSIVE | `is_admin()` | — |
| `newsletter_delete_admin` | DELETE | public | PERMISSIVE | `is_admin()` | — |
| `Anyone can subscribe to newsletter` | INSERT | public | PERMISSIVE | — | `true` |

### `contact_messages`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `contact_insert_public` | INSERT | public | PERMISSIVE | — | `true` |
| `contact_select_admin` | SELECT | public | PERMISSIVE | `is_admin()` | — |
| `contact_update_admin` | UPDATE | public | PERMISSIVE | `is_admin()` | `is_admin()` |
| `contact_delete_admin` | DELETE | public | PERMISSIVE | `is_admin()` | — |
| `Anyone can submit contact messages` | INSERT | public | PERMISSIVE | — | `true` |

### `testimonials`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `testimonials_read_public` | SELECT | public | PERMISSIVE | `true` | — |
| `testimonials_admin_insert` | INSERT | public | PERMISSIVE | — | `is_admin()` |
| `testimonials_admin_delete` | DELETE | public | PERMISSIVE | `is_admin()` | — |
| `testimonials_admin_update` | UPDATE | public | PERMISSIVE | `is_admin()` | — |
| `Testimonials are viewable by everyone` | SELECT | public | PERMISSIVE | `true` | — |

### `site_settings`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `settings_read_public` | SELECT | public | PERMISSIVE | `true` | — |
| `settings_admin_insert` | INSERT | public | PERMISSIVE | — | `is_admin()` |
| `settings_admin_update` | UPDATE | public | PERMISSIVE | `is_admin()` | `is_admin()` |

### `banners`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `banners_read_public` | SELECT | public | PERMISSIVE | `true` | — |
| `banners_admin_insert` | INSERT | public | PERMISSIVE | — | `is_admin()` |
| `banners_admin_update` | UPDATE | public | PERMISSIVE | `is_admin()` | `is_admin()` |
| `banners_admin_delete` | DELETE | public | PERMISSIVE | `is_admin()` | — |

### `favorites`

| Policy | Command | Roles | Action | USING | WITH CHECK |
|--------|---------|-------|--------|-------|------------|
| `favorites_select_own` | SELECT | public | PERMISSIVE | `(auth.uid() = ( SELECT profiles.auth_id    FROM profiles   WHERE (profiles.id = favorites.user_id)))` | — |
| `favorites_insert_own` | INSERT | public | PERMISSIVE | — | `(auth.uid() = ( SELECT profiles.auth_id    FROM profiles   WHERE (profiles.id = favorites.user_id)))` |
| `favorites_delete_own` | DELETE | public | PERMISSIVE | `(auth.uid() = ( SELECT profiles.auth_id    FROM profiles   WHERE (profiles.id = favorites.user_id)))` | — |

