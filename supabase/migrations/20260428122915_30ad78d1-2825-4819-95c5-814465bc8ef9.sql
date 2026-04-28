-- Remove the old permissive SELECT policy that allowed any caller to read
-- objects in the sop-content bucket. The role-scoped policy "sop-content read admin/fives"
-- remains and is the only SELECT policy for this bucket.
DROP POLICY IF EXISTS "Public read sop content images" ON storage.objects;