-- Recreate shipment_mode enum with new values: add air, sea_fcl, sea_lcl; remove lcl, fcl
-- Step 1: rename old enum
ALTER TYPE public.shipment_mode RENAME TO shipment_mode_old;

-- Step 2: create new enum
CREATE TYPE public.shipment_mode AS ENUM ('courier', 'ltl', 'ftl', 'air', 'sea_fcl', 'sea_lcl');

-- Step 3: drop default to allow column type change
ALTER TABLE public.shipments ALTER COLUMN mode DROP DEFAULT;

-- Step 4: convert column with mapping (fcl -> sea_fcl, lcl -> sea_lcl)
ALTER TABLE public.shipments
  ALTER COLUMN mode TYPE public.shipment_mode
  USING (
    CASE mode::text
      WHEN 'fcl' THEN 'sea_fcl'
      WHEN 'lcl' THEN 'sea_lcl'
      ELSE mode::text
    END
  )::public.shipment_mode;

-- Step 5: drop old enum
DROP TYPE public.shipment_mode_old;