
DROP POLICY IF EXISTS "Authenticated users update shipments" ON public.shipments;

CREATE POLICY "Creator or admin/dispatcher update shipments"
  ON public.shipments FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = created_by
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'dispatcher')
  );
