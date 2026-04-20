-- Update RLS policies to restrict BTI role to transport_bti carrier only

-- SHIPMENTS: SELECT
DROP POLICY IF EXISTS "Authenticated users view all shipments" ON public.shipments;
CREATE POLICY "Users view shipments by role"
ON public.shipments
FOR SELECT
TO authenticated
USING (
  CASE
    WHEN public.has_role(auth.uid(), 'bti') AND NOT public.has_role(auth.uid(), 'admin')
         AND NOT public.has_role(auth.uid(), 'dispatcher')
         AND NOT public.has_role(auth.uid(), 'viewer')
      THEN carrier = 'transport_bti'::carrier
    ELSE true
  END
);

-- SHIPMENTS: INSERT (BTI can only create transport_bti)
DROP POLICY IF EXISTS "Authenticated users create shipments" ON public.shipments;
CREATE POLICY "Users create shipments by role"
ON public.shipments
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = created_by
  AND (
    NOT public.has_role(auth.uid(), 'bti')
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'dispatcher')
    OR carrier = 'transport_bti'::carrier
  )
);

-- SHIPMENTS: UPDATE (BTI can update only transport_bti they created)
DROP POLICY IF EXISTS "Creator or admin/dispatcher update shipments" ON public.shipments;
CREATE POLICY "Update shipments by role"
ON public.shipments
FOR UPDATE
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'dispatcher')
  OR (
    public.has_role(auth.uid(), 'bti')
    AND carrier = 'transport_bti'::carrier
    AND auth.uid() = created_by
  )
  OR (
    auth.uid() = created_by
    AND NOT public.has_role(auth.uid(), 'bti')
  )
)
WITH CHECK (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'dispatcher')
  OR (
    public.has_role(auth.uid(), 'bti')
    AND carrier = 'transport_bti'::carrier
    AND auth.uid() = created_by
  )
  OR (
    auth.uid() = created_by
    AND NOT public.has_role(auth.uid(), 'bti')
  )
);

-- SHIPMENT_EVENTS: SELECT (BTI sees only events for transport_bti shipments)
DROP POLICY IF EXISTS "Authenticated view shipment events" ON public.shipment_events;
CREATE POLICY "View shipment events by role"
ON public.shipment_events
FOR SELECT
TO authenticated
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

-- SHIPMENT_EVENTS: INSERT (BTI can only add events to transport_bti shipments)
DROP POLICY IF EXISTS "Authenticated insert shipment events" ON public.shipment_events;
CREATE POLICY "Insert shipment events by role"
ON public.shipment_events
FOR INSERT
TO authenticated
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
