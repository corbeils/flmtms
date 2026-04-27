-- Table for SOP attachments
CREATE TABLE public.sop_attachments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  sop_id UUID NOT NULL REFERENCES public.sop_documents(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL UNIQUE,
  file_size BIGINT,
  mime_type TEXT,
  uploaded_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_sop_attachments_sop_id ON public.sop_attachments(sop_id);

ALTER TABLE public.sop_attachments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view sop attachments"
  ON public.sop_attachments FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins insert sop attachments"
  ON public.sop_attachments FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND auth.uid() = uploaded_by);

CREATE POLICY "Admins delete sop attachments"
  ON public.sop_attachments FOR DELETE TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Storage bucket (private)
INSERT INTO storage.buckets (id, name, public)
VALUES ('sop-attachments', 'sop-attachments', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Admins read sop attachment files"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'sop-attachments' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins upload sop attachment files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'sop-attachments' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins delete sop attachment files"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'sop-attachments' AND has_role(auth.uid(), 'admin'::app_role));