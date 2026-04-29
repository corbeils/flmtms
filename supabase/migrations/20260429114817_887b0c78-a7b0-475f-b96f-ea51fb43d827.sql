CREATE TABLE public.customs_tariffs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  code TEXT NOT NULL,
  description TEXT NOT NULL,
  hs_usa TEXT,
  hs_canada TEXT,
  hs_international TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.customs_tariffs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins and fives view customs tariffs"
  ON public.customs_tariffs FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'fives'::app_role));

CREATE POLICY "Admins insert customs tariffs"
  ON public.customs_tariffs FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND auth.uid() = created_by);

CREATE POLICY "Admins update customs tariffs"
  ON public.customs_tariffs FOR UPDATE TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins delete customs tariffs"
  ON public.customs_tariffs FOR DELETE TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_customs_tariffs_updated_at
  BEFORE UPDATE ON public.customs_tariffs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_customs_tariffs_code ON public.customs_tariffs(code);