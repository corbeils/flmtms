DROP POLICY IF EXISTS "Users view shipments by role" ON public.shipments;

CREATE POLICY "Users view shipments by role"
ON public.shipments
FOR SELECT
TO authenticated
USING (
  CASE
    WHEN is_carrier_only_user(auth.uid()) THEN has_carrier_access(auth.uid(), carrier)
    ELSE (
      has_role(auth.uid(), 'admin'::app_role)
      OR has_role(auth.uid(), 'dispatcher'::app_role)
      OR has_role(auth.uid(), 'viewer'::app_role)
    )
  END
);

DROP POLICY IF EXISTS "View shipment events by role" ON public.shipment_events;

CREATE POLICY "View shipment events by role"
ON public.shipment_events
FOR SELECT
TO authenticated
USING (
  CASE
    WHEN is_carrier_only_user(auth.uid()) THEN (
      EXISTS (
        SELECT 1 FROM public.shipments s
        WHERE s.id = shipment_events.shipment_id
          AND has_carrier_access(auth.uid(), s.carrier)
      )
    )
    ELSE (
      has_role(auth.uid(), 'admin'::app_role)
      OR has_role(auth.uid(), 'dispatcher'::app_role)
      OR has_role(auth.uid(), 'viewer'::app_role)
    )
  END
);