-- Update status check: allow draft, published, archived
-- sop_documents and shipping_procedure_documents currently use a text column with default 'draft'
-- Add a CHECK constraint to enforce the allowed values

ALTER TABLE public.sop_documents
  DROP CONSTRAINT IF EXISTS sop_documents_status_check;
ALTER TABLE public.sop_documents
  ADD CONSTRAINT sop_documents_status_check
  CHECK (status IN ('draft', 'published', 'archived'));

ALTER TABLE public.shipping_procedure_documents
  DROP CONSTRAINT IF EXISTS shipping_procedure_documents_status_check;
ALTER TABLE public.shipping_procedure_documents
  ADD CONSTRAINT shipping_procedure_documents_status_check
  CHECK (status IN ('draft', 'published', 'archived'));