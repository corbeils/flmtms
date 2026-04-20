-- Drop policies that depend on carrier column
DROP POLICY IF EXISTS "Users view shipments by role" ON public.shipments;
DROP POLICY IF EXISTS "Users create shipments by role" ON public.shipments;
DROP POLICY IF EXISTS "Update shipments by role" ON public.shipments;
DROP POLICY IF EXISTS "View shipment events by role" ON public.shipment_events;
DROP POLICY IF EXISTS "Insert shipment events by role" ON public.shipment_events;

-- Recreate carrier enum without fedex_freight
ALTER TYPE public.carrier RENAME TO carrier_old;
CREATE TYPE public.carrier AS ENUM ('fedex', 'ups', 'clasquin', 'transport_bti', 'other');
ALTER TABLE public.shipments
  ALTER COLUMN carrier TYPE public.carrier
  USING carrier::text::public.carrier;
DROP TYPE public.carrier_old;

-- Recreate policies
CREATE POLICY "Users view shipments by role"
ON public.shipments FOR SELECT TO authenticated
USING (
  CASE
    WHEN public.has_role(auth.uid(), 'bti') AND NOT public.has_role(auth.uid(), 'admin')
         AND NOT public.has_role(auth.uid(), 'dispatcher')
         AND NOT public.has_role(auth.uid(), 'viewer')
      THEN carrier = 'transport_bti'::carrier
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
    OR carrier = 'transport_bti'::carrier
  )
);

CREATE POLICY "Update shipments by role"
ON public.shipments FOR UPDATE TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'dispatcher')
  OR (public.has_role(auth.uid(), 'bti') AND carrier = 'transport_bti'::carrier)
  OR (auth.uid() = created_by AND NOT public.has_role(auth.uid(), 'bti'))
)
WITH CHECK (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'dispatcher')
  OR (public.has_role(auth.uid(), 'bti') AND carrier = 'transport_bti'::carrier)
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
          AND s.carrier = 'transport_bti'::carrier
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
        AND s.carrier = 'transport_bti'::carrier
    )
  )
);
