-- Make sop-content bucket private
UPDATE storage.buckets SET public = false WHERE id = 'sop-content';

-- Drop any pre-existing policies for this bucket so we can replace cleanly
DROP POLICY IF EXISTS "sop-content read admin/fives" ON storage.objects;
DROP POLICY IF EXISTS "sop-content insert admin" ON storage.objects;
DROP POLICY IF EXISTS "sop-content update admin" ON storage.objects;
DROP POLICY IF EXISTS "sop-content delete admin" ON storage.objects;

-- Read: only admin and fives
CREATE POLICY "sop-content read admin/fives"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'sop-content'
  AND (public.has_role(auth.uid(), 'admin'::app_role) OR public.has_role(auth.uid(), 'fives'::app_role))
);

-- Insert / update / delete: admin only
CREATE POLICY "sop-content insert admin"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'sop-content'
  AND public.has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "sop-content update admin"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'sop-content'
  AND public.has_role(auth.uid(), 'admin'::app_role)
)
WITH CHECK (
  bucket_id = 'sop-content'
  AND public.has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "sop-content delete admin"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'sop-content'
  AND public.has_role(auth.uid(), 'admin'::app_role)
);