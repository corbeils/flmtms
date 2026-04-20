-- Catalog table for carriers (admin-managed)
CREATE TABLE public.carriers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  supported_modes shipment_mode[] NOT NULL DEFAULT '{}',
  is_default BOOLEAN NOT NULL DEFAULT false,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

ALTER TABLE public.carriers ENABLE ROW LEVEL SECURITY;

-- Everyone authenticated can read the catalog (needed to display labels)
CREATE POLICY "Authenticated view carriers"
ON public.carriers FOR SELECT TO authenticated
USING (true);

-- Only admins can create / update / delete
CREATE POLICY "Admins insert carriers"
ON public.carriers FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins update carriers"
ON public.carriers FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Hard delete only for non-default carriers, admin only
CREATE POLICY "Admins delete non-default carriers"
ON public.carriers FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin') AND is_default = false);

-- Updated_at trigger
CREATE TRIGGER trg_carriers_updated_at
BEFORE UPDATE ON public.carriers
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Block archiving of default carriers via trigger (defence in depth)
CREATE OR REPLACE FUNCTION public.protect_default_carriers()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.is_default = true AND NEW.archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Default carriers cannot be archived';
  END IF;
  IF OLD.is_default = true AND NEW.code <> OLD.code THEN
    RAISE EXCEPTION 'Default carrier code cannot be changed';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_default_carriers
BEFORE UPDATE ON public.carriers
FOR EACH ROW EXECUTE FUNCTION public.protect_default_carriers();

-- Seed the 5 existing carriers
INSERT INTO public.carriers (code, name, supported_modes, is_default) VALUES
  ('fedex',         'FedEx',         ARRAY['courier']::shipment_mode[],                                                           true),
  ('ups',           'UPS',           ARRAY['courier']::shipment_mode[],                                                           true),
  ('clasquin',      'Clasquin',      ARRAY['ltl','ftl','air','sea_fcl','sea_lcl']::shipment_mode[],                               true),
  ('transport_bti', 'Transport BTI', ARRAY['ltl','ftl','air','sea_fcl','sea_lcl']::shipment_mode[],                               true),
  ('other',         'Other',         ARRAY['courier','ltl','ftl','air','sea_fcl','sea_lcl']::shipment_mode[],                     true);
