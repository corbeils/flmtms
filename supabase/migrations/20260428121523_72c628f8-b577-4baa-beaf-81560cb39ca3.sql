CREATE POLICY "Dispatchers view own shipments"
ON public.shipments
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'dispatcher'::app_role)
  AND auth.uid() = created_by
);

CREATE POLICY "Dispatchers view own shipment events"
ON public.shipment_events
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'dispatcher'::app_role)
  AND EXISTS (
    SELECT 1 FROM public.shipments s
    WHERE s.id = shipment_events.shipment_id
      AND s.created_by = auth.uid()
  )
);