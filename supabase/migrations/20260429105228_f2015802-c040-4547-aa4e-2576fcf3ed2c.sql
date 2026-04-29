-- 1. Add status column to sop_documents (default = 'draft' so new SOPs start as drafts)
ALTER TABLE public.sop_documents
  ADD COLUMN status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published'));

-- 2. Backfill: existing SOPs are considered published
UPDATE public.sop_documents SET status = 'published' WHERE status = 'draft';

-- 3. Replace the SELECT policy so 'fives' users only see published SOPs;
--    admins continue to see everything (drafts + published).
DROP POLICY IF EXISTS "Admins and fives view sop" ON public.sop_documents;

CREATE POLICY "View sop by status and role"
ON public.sop_documents
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR (has_role(auth.uid(), 'fives'::app_role) AND status = 'published')
);