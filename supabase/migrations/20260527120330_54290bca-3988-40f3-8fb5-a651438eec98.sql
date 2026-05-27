
CREATE TABLE public.loads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL,
  carrier_code text NOT NULL,
  scheduled_date date NOT NULL,
  status text NOT NULL DEFAULT 'planned',
  notes text,
  shipment_id uuid REFERENCES public.shipments(id) ON DELETE SET NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT loads_status_check CHECK (status IN ('planned','in_transit','delivered','canceled'))
);

CREATE INDEX idx_loads_scheduled_date ON public.loads(scheduled_date);
CREATE INDEX idx_loads_carrier_code ON public.loads(carrier_code);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.loads TO authenticated;
GRANT ALL ON public.loads TO service_role;

ALTER TABLE public.loads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View loads by role"
ON public.loads FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR public.has_role(auth.uid(), 'fives'::app_role)
  OR public.has_carrier_access(auth.uid(), carrier_code)
);

CREATE POLICY "Admins insert loads"
ON public.loads FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role) AND auth.uid() = created_by);

CREATE POLICY "Admins update loads"
ON public.loads FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins delete loads"
ON public.loads FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_loads_updated_at
BEFORE UPDATE ON public.loads
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
