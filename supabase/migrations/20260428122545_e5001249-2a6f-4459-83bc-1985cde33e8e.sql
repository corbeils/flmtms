-- Replace the restrictive INSERT policy on shipments to explicitly enumerate
-- permitted roles. Previously dispatchers (and users with no role) bypassed
-- the restrictive check because it only blocked carrier-only users.
DROP POLICY IF EXISTS "Restrict shipment inserts" ON public.shipments;

CREATE POLICY "Restrict shipment inserts"
ON public.shipments
AS RESTRICTIVE
FOR INSERT
TO authenticated
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR public.has_role(auth.uid(), 'dispatcher'::app_role)
  OR (public.has_role(auth.uid(), 'carrier'::app_role) AND public.has_carrier_access(auth.uid(), carrier))
  OR (public.is_carrier_only_user(auth.uid()) AND public.has_carrier_access(auth.uid(), carrier))
);

-- Apply the same tightening to shipment_events so dispatchers / no-role users
-- can't insert events outside their permitted scope either.
DROP POLICY IF EXISTS "Restrict event inserts" ON public.shipment_events;

CREATE POLICY "Restrict event inserts"
ON public.shipment_events
AS RESTRICTIVE
FOR INSERT
TO authenticated
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR (
    public.has_role(auth.uid(), 'dispatcher'::app_role)
    AND EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_events.shipment_id AND s.created_by = auth.uid()
    )
  )
  OR (
    (public.has_role(auth.uid(), 'carrier'::app_role) OR public.is_carrier_only_user(auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_events.shipment_id AND public.has_carrier_access(auth.uid(), s.carrier)
    )
  )
);