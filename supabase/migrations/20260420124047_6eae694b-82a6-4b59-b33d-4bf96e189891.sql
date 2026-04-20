DROP POLICY IF EXISTS "Update shipments by role" ON public.shipments;
CREATE POLICY "Update shipments by role"
ON public.shipments
FOR UPDATE
TO authenticated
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
