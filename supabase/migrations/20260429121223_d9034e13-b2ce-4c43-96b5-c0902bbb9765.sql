-- Shipping Procedure documents (mirrors sop_documents)
CREATE TABLE public.shipping_procedure_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  excerpt text,
  content text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft',
  author_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.shipping_procedure_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View shipping procedure by status and role"
  ON public.shipping_procedure_documents FOR SELECT TO authenticated
  USING (
    has_role(auth.uid(), 'admin'::app_role)
    OR (has_role(auth.uid(), 'fives'::app_role) AND status = 'published')
  );

CREATE POLICY "Admins insert shipping procedure"
  ON public.shipping_procedure_documents FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND auth.uid() = author_id);

CREATE POLICY "Admins update shipping procedure"
  ON public.shipping_procedure_documents FOR UPDATE TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins delete shipping procedure"
  ON public.shipping_procedure_documents FOR DELETE TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_shipping_procedure_documents_updated_at
  BEFORE UPDATE ON public.shipping_procedure_documents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Attachments (mirrors sop_attachments)
CREATE TABLE public.shipping_procedure_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shipping_procedure_id uuid,
  file_name text NOT NULL,
  file_path text NOT NULL,
  file_size bigint,
  mime_type text,
  uploaded_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.shipping_procedure_attachments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins and fives view shipping procedure attachments"
  ON public.shipping_procedure_attachments FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'fives'::app_role));

CREATE POLICY "Admins insert shipping procedure attachments"
  ON public.shipping_procedure_attachments FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND auth.uid() = uploaded_by);

CREATE POLICY "Admins delete shipping procedure attachments"
  ON public.shipping_procedure_attachments FOR DELETE TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Storage bucket for attachments
INSERT INTO storage.buckets (id, name, public) VALUES ('shipping-procedure-attachments', 'shipping-procedure-attachments', false);

CREATE POLICY "Admins and fives read shipping procedure files"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'shipping-procedure-attachments'
    AND (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'fives'::app_role))
  );

CREATE POLICY "Admins upload shipping procedure files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'shipping-procedure-attachments'
    AND has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "Admins delete shipping procedure files"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'shipping-procedure-attachments'
    AND has_role(auth.uid(), 'admin'::app_role)
  );