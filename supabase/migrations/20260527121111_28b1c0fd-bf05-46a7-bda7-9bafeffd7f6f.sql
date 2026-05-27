
DROP TABLE IF EXISTS public.loads;

ALTER TABLE public.shipments
  ADD COLUMN IF NOT EXISTS show_in_loadboard boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_shipments_loadboard
  ON public.shipments(show_in_loadboard, ship_date)
  WHERE show_in_loadboard = true;
