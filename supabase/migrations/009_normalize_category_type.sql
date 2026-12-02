-- ============================================
-- Normalise category verticals
-- ============================================
-- The original seed (004) inserted categories without a `type`, and older rows
-- may store the plural enum spelling ("gemstones"/"minerals"). The admin forms
-- and public listings compare against "gemstone"/"mineral", so unify the data.
--
-- Safe to re-run. Assumes `categories.type` is a text column (as 007 does).

-- 1) Plural -> singular (the value the application writes going forward).
update categories set type = 'gemstone' where lower(type) in ('gemstone', 'gemstones');
update categories set type = 'mineral'  where lower(type) in ('mineral', 'minerals');

-- 2) Backfill the seeded gemstone categories that had no type.
update categories set type = 'gemstone'
where (type is null or type = '')
  and slug in (
    'sapphires', 'rubies', 'emeralds', 'diamonds',
    'aquamarines', 'topaz', 'opals', 'amethyst'
  );

-- 3) Anything still blank defaults to gemstone, matching 007's behaviour.
update categories set type = 'gemstone' where type is null or type = '';

-- 4) Keep future inserts consistent even when the admin form omits the value.
alter table categories alter column type set default 'gemstone';
