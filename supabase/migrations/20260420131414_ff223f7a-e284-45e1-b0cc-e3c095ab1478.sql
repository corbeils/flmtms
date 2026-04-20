DROP TRIGGER IF EXISTS trg_protect_default_carriers ON public.carriers;
DROP FUNCTION IF EXISTS public.protect_default_carriers() CASCADE;

DROP POLICY IF EXISTS "Admins delete non-default carriers" ON public.carriers;

CREATE POLICY "Admins delete carriers"
ON public.carriers
FOR DELETE
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));