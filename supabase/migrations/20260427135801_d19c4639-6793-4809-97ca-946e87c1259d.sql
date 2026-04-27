-- SOP documents: allow fives to view
DROP POLICY IF EXISTS "Admins view sop" ON public.sop_documents;
CREATE POLICY "Admins and fives view sop"
ON public.sop_documents
FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'fives'::app_role));

-- SOP attachments: allow fives to view
DROP POLICY IF EXISTS "Admins view sop attachments" ON public.sop_attachments;
CREATE POLICY "Admins and fives view sop attachments"
ON public.sop_attachments
FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'fives'::app_role));

-- Storage: allow fives to download from sop-attachments bucket (admins kept via existing policies)
DROP POLICY IF EXISTS "Fives can download sop attachments" ON storage.objects;
CREATE POLICY "Fives can download sop attachments"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'sop-attachments'
  AND (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'fives'::app_role))
);