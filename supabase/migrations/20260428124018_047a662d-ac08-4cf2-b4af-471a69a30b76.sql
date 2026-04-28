-- Fix RESTRICTIVE UPDATE policy on shipments so it doesn't block dispatchers
-- editing their own shipments. Mirrors the permissive policy's role coverage.
DROP POLICY IF EXISTS "Restrict shipment updates" ON public.shipments;

CREATE POLICY "Restrict shipment updates"
ON public.shipments
AS RESTRICTIVE
FOR UPDATE
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR (public.has_role(auth.uid(), 'dispatcher'::app_role) AND auth.uid() = created_by)
  OR (public.is_carrier_only_user(auth.uid()) AND public.has_carrier_access(auth.uid(), carrier))
)
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR (public.has_role(auth.uid(), 'dispatcher'::app_role) AND auth.uid() = created_by)
  OR (public.is_carrier_only_user(auth.uid()) AND public.has_carrier_access(auth.uid(), carrier))
);