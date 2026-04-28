-- Defensive RESTRICTIVE UPDATE policy on sop_attachments.
-- Currently no permissive UPDATE policy exists, so updates are blocked.
-- This RESTRICTIVE policy ensures that even if a permissive UPDATE policy
-- is later added, only admins can ever perform updates.
CREATE POLICY "Restrict sop attachment updates"
ON public.sop_attachments
AS RESTRICTIVE
FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));