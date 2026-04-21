
-- 1. New table: user_carrier_access
CREATE TABLE IF NOT EXISTS public.user_carrier_access (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  carrier_code TEXT NOT NULL REFERENCES public.carriers(code) ON DELETE CASCADE ON UPDATE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  UNIQUE (user_id, carrier_code)
);

CREATE INDEX IF NOT EXISTS idx_uca_user ON public.user_carrier_access(user_id);
CREATE INDEX IF NOT EXISTS idx_uca_carrier ON public.user_carrier_access(carrier_code);

ALTER TABLE public.user_carrier_access ENABLE ROW LEVEL SECURITY;

-- 2. Helper functions
CREATE OR REPLACE FUNCTION public.has_carrier_access(_user_id uuid, _carrier_code text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_carrier_access
    WHERE user_id = _user_id AND carrier_code = _carrier_code
  )
$$;

-- "Carrier-only" = has at least one carrier access AND no broader app role
-- (admin / dispatcher / viewer). The legacy 'bti' role is ignored on purpose.
CREATE OR REPLACE FUNCTION public.is_carrier_only_user(_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT
    EXISTS (SELECT 1 FROM public.user_carrier_access WHERE user_id = _user_id)
    AND NOT public.has_role(_user_id, 'admin'::app_role)
    AND NOT public.has_role(_user_id, 'dispatcher'::app_role)
    AND NOT public.has_role(_user_id, 'viewer'::app_role)
$$;

-- 3. RLS on user_carrier_access
DROP POLICY IF EXISTS "Users view own carrier access" ON public.user_carrier_access;
CREATE POLICY "Users view own carrier access"
ON public.user_carrier_access FOR SELECT TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Admins manage carrier access" ON public.user_carrier_access;
CREATE POLICY "Admins manage carrier access"
ON public.user_carrier_access FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

-- 4. Migrate existing 'bti' role users to carrier access for 'transport_bti'
INSERT INTO public.user_carrier_access (user_id, carrier_code)
SELECT DISTINCT ur.user_id, 'transport_bti'
FROM public.user_roles ur
WHERE ur.role = 'bti'
ON CONFLICT (user_id, carrier_code) DO NOTHING;

-- 5. Replace shipment & event policies with the new carrier-access logic
DROP POLICY IF EXISTS "Users view shipments by role" ON public.shipments;
CREATE POLICY "Users view shipments by role"
ON public.shipments FOR SELECT TO authenticated
USING (
  CASE
    WHEN public.is_carrier_only_user(auth.uid())
      THEN public.has_carrier_access(auth.uid(), carrier)
    ELSE true
  END
);

DROP POLICY IF EXISTS "Users create shipments by role" ON public.shipments;
CREATE POLICY "Users create shipments by role"
ON public.shipments FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = created_by
  AND (
    NOT public.is_carrier_only_user(auth.uid())
    OR public.has_carrier_access(auth.uid(), carrier)
  )
);

DROP POLICY IF EXISTS "Update shipments by role" ON public.shipments;
CREATE POLICY "Update shipments by role"
ON public.shipments FOR UPDATE TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR public.has_role(auth.uid(), 'dispatcher'::app_role)
  OR (public.is_carrier_only_user(auth.uid()) AND public.has_carrier_access(auth.uid(), carrier))
  OR (auth.uid() = created_by AND NOT public.is_carrier_only_user(auth.uid()))
)
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR public.has_role(auth.uid(), 'dispatcher'::app_role)
  OR (public.is_carrier_only_user(auth.uid()) AND public.has_carrier_access(auth.uid(), carrier))
  OR (auth.uid() = created_by AND NOT public.is_carrier_only_user(auth.uid()))
);

DROP POLICY IF EXISTS "View shipment events by role" ON public.shipment_events;
CREATE POLICY "View shipment events by role"
ON public.shipment_events FOR SELECT TO authenticated
USING (
  CASE
    WHEN public.is_carrier_only_user(auth.uid())
      THEN EXISTS (
        SELECT 1 FROM public.shipments s
        WHERE s.id = shipment_events.shipment_id
          AND public.has_carrier_access(auth.uid(), s.carrier)
      )
    ELSE true
  END
);

DROP POLICY IF EXISTS "Insert shipment events by role" ON public.shipment_events;
CREATE POLICY "Insert shipment events by role"
ON public.shipment_events FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = created_by
  AND (
    NOT public.is_carrier_only_user(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_events.shipment_id
        AND public.has_carrier_access(auth.uid(), s.carrier)
    )
  )
);

-- 6. Remove now-redundant 'bti' role rows (their access is preserved via user_carrier_access)
DELETE FROM public.user_roles WHERE role = 'bti';
