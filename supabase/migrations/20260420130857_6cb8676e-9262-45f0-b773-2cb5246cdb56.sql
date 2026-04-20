-- 1. Drop RLS policies that reference the carrier enum
DROP POLICY IF EXISTS "Users view shipments by role" ON public.shipments;
DROP POLICY IF EXISTS "Users create shipments by role" ON public.shipments;
DROP POLICY IF EXISTS "Update shipments by role" ON public.shipments;
DROP POLICY IF EXISTS "View shipment events by role" ON public.shipment_events;
DROP POLICY IF EXISTS "Insert shipment events by role" ON public.shipment_events;

-- 2. Convert shipments.carrier from enum to text (preserves values)
ALTER TABLE public.shipments
  ALTER COLUMN carrier TYPE text USING carrier::text;

-- 3. Add foreign key to carriers.code (uses existing UNIQUE constraint on code)
ALTER TABLE public.shipments
  ADD CONSTRAINT shipments_carrier_fkey
  FOREIGN KEY (carrier) REFERENCES public.carriers(code)
  ON UPDATE CASCADE
  ON DELETE RESTRICT;

-- 4. Drop the now-unused enum type
DROP TYPE IF EXISTS public.carrier;

-- 5. Recreate RLS policies using text comparison instead of enum cast
CREATE POLICY "Users view shipments by role"
ON public.shipments FOR SELECT TO authenticated
USING (
  CASE
    WHEN public.has_role(auth.uid(), 'bti') AND NOT public.has_role(auth.uid(), 'admin')
         AND NOT public.has_role(auth.uid(), 'dispatcher')
         AND NOT public.has_role(auth.uid(), 'viewer')
      THEN carrier = 'transport_bti'
    ELSE true
  END
);

CREATE POLICY "Users create shipments by role"
ON public.shipments FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = created_by
  AND (
    NOT public.has_role(auth.uid(), 'bti')
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'dispatcher')
    OR carrier = 'transport_bti'
  )
);

CREATE POLICY "Update shipments by role"
ON public.shipments FOR UPDATE TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'dispatcher')
  OR (public.has_role(auth.uid(), 'bti') AND carrier = 'transport_bti')
  OR (auth.uid() = created_by AND NOT public.has_role(auth.uid(), 'bti'))
)
WITH CHECK (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'dispatcher')
  OR (public.has_role(auth.uid(), 'bti') AND carrier = 'transport_bti')
  OR (auth.uid() = created_by AND NOT public.has_role(auth.uid(), 'bti'))
);

CREATE POLICY "View shipment events by role"
ON public.shipment_events FOR SELECT TO authenticated
USING (
  CASE
    WHEN public.has_role(auth.uid(), 'bti') AND NOT public.has_role(auth.uid(), 'admin')
         AND NOT public.has_role(auth.uid(), 'dispatcher')
         AND NOT public.has_role(auth.uid(), 'viewer')
      THEN EXISTS (
        SELECT 1 FROM public.shipments s
        WHERE s.id = shipment_events.shipment_id
          AND s.carrier = 'transport_bti'
      )
    ELSE true
  END
);

CREATE POLICY "Insert shipment events by role"
ON public.shipment_events FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = created_by
  AND (
    NOT public.has_role(auth.uid(), 'bti')
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'dispatcher')
    OR EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_events.shipment_id
        AND s.carrier = 'transport_bti'
    )
  )
);

-- 6. Index on carrier for FK lookups & filtering
CREATE INDEX IF NOT EXISTS idx_shipments_carrier ON public.shipments(carrier);
