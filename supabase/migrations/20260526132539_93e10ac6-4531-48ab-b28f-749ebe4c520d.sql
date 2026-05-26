ALTER TABLE public.shipping_procedure_documents DROP CONSTRAINT IF EXISTS shipping_procedure_documents_status_check;
UPDATE public.shipping_procedure_documents SET status = CASE status WHEN 'draft' THEN 'planned' WHEN 'published' THEN 'open' WHEN 'archived' THEN 'closed' ELSE status END;
ALTER TABLE public.shipping_procedure_documents ALTER COLUMN status SET DEFAULT 'planned';
ALTER TABLE public.shipping_procedure_documents ADD CONSTRAINT shipping_procedure_documents_status_check CHECK (status IN ('planned','open','closed','canceled'));
DROP POLICY IF EXISTS "View shipping procedure by status and role" ON public.shipping_procedure_documents;
CREATE POLICY "View projects by status and role" ON public.shipping_procedure_documents FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role) OR (has_role(auth.uid(), 'fives'::app_role) AND status IN ('open','closed')));