-- Update SELECT policy on shipments: 'carrier' role is now scoped to assigned carriers
DROP POLICY IF EXISTS "Users view shipments by role" ON public.shipments;
CREATE POLICY "Users view shipments by role"
ON public.shipments
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR has_role(auth.uid(), 'dispatcher'::app_role)
  OR has_role(auth.uid(), 'fives'::app_role)
  OR (
    has_role(auth.uid(), 'carrier'::app_role)
    AND has_carrier_access(auth.uid(), carrier)
  )
  OR (
    is_carrier_only_user(auth.uid())
    AND has_carrier_access(auth.uid(), carrier)
  )
);

-- Same logic for shipment_events
DROP POLICY IF EXISTS "View shipment events by role" ON public.shipment_events;
CREATE POLICY "View shipment events by role"
ON public.shipment_events
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR has_role(auth.uid(), 'dispatcher'::app_role)
  OR has_role(auth.uid(), 'fives'::app_role)
  OR (
    (has_role(auth.uid(), 'carrier'::app_role) OR is_carrier_only_user(auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_events.shipment_id
        AND has_carrier_access(auth.uid(), s.carrier)
    )
  )
);