DROP POLICY IF EXISTS "Users view shipments by role" ON public.shipments;
DROP POLICY IF EXISTS "Dispatchers view own shipments" ON public.shipments;

CREATE POLICY "Users view shipments by role"
ON public.shipments
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR has_role(auth.uid(), 'fives'::app_role)
  OR (has_role(auth.uid(), 'dispatcher'::app_role) AND auth.uid() = created_by)
  OR (has_role(auth.uid(), 'carrier'::app_role) AND has_carrier_access(auth.uid(), carrier))
  OR (is_carrier_only_user(auth.uid()) AND has_carrier_access(auth.uid(), carrier))
);