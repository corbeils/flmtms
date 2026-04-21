-- 1) shipments: SELECT
DROP POLICY IF EXISTS "Users view shipments by role" ON public.shipments;
CREATE POLICY "Users view shipments by role" ON public.shipments
FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR has_role(auth.uid(), 'fives'::app_role)
  OR (has_role(auth.uid(), 'carrier'::app_role) AND has_carrier_access(auth.uid(), carrier))
  OR (is_carrier_only_user(auth.uid()) AND has_carrier_access(auth.uid(), carrier))
);

-- 2) shipments: INSERT (permissive)
DROP POLICY IF EXISTS "Users create shipments by role" ON public.shipments;
CREATE POLICY "Users create shipments by role" ON public.shipments
FOR INSERT TO authenticated
WITH CHECK (
  (auth.uid() = created_by)
  AND (
    NOT is_carrier_only_user(auth.uid())
    OR has_carrier_access(auth.uid(), carrier)
  )
);

-- 3) shipments: INSERT (restrictive)
DROP POLICY IF EXISTS "Restrict shipment inserts" ON public.shipments;
CREATE POLICY "Restrict shipment inserts" ON public.shipments
AS RESTRICTIVE
FOR INSERT TO authenticated
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  OR (is_carrier_only_user(auth.uid()) AND has_carrier_access(auth.uid(), carrier))
);

-- 4) shipments: UPDATE (permissive)
DROP POLICY IF EXISTS "Update shipments by role" ON public.shipments;
CREATE POLICY "Update shipments by role" ON public.shipments
FOR UPDATE TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR (is_carrier_only_user(auth.uid()) AND has_carrier_access(auth.uid(), carrier))
  OR ((auth.uid() = created_by) AND NOT is_carrier_only_user(auth.uid()))
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  OR (is_carrier_only_user(auth.uid()) AND has_carrier_access(auth.uid(), carrier))
  OR ((auth.uid() = created_by) AND NOT is_carrier_only_user(auth.uid()))
);

-- 5) shipments: UPDATE (restrictive)
DROP POLICY IF EXISTS "Restrict shipment updates" ON public.shipments;
CREATE POLICY "Restrict shipment updates" ON public.shipments
AS RESTRICTIVE
FOR UPDATE TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR (is_carrier_only_user(auth.uid()) AND has_carrier_access(auth.uid(), carrier))
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  OR (is_carrier_only_user(auth.uid()) AND has_carrier_access(auth.uid(), carrier))
);

-- 6) shipments: DELETE (restrictive)
DROP POLICY IF EXISTS "Restrict shipment deletes" ON public.shipments;
CREATE POLICY "Restrict shipment deletes" ON public.shipments
AS RESTRICTIVE
FOR DELETE TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR (is_carrier_only_user(auth.uid()) AND has_carrier_access(auth.uid(), carrier))
);

-- 7) shipment_events: SELECT
DROP POLICY IF EXISTS "View shipment events by role" ON public.shipment_events;
CREATE POLICY "View shipment events by role" ON public.shipment_events
FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR has_role(auth.uid(), 'fives'::app_role)
  OR (
    (has_role(auth.uid(), 'carrier'::app_role) OR is_carrier_only_user(auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_events.shipment_id
        AND has_carrier_access(auth.uid(), s.carrier)
    )
  )
);

-- 8) shipment_events: INSERT (restrictive)
DROP POLICY IF EXISTS "Restrict event inserts" ON public.shipment_events;
CREATE POLICY "Restrict event inserts" ON public.shipment_events
AS RESTRICTIVE
FOR INSERT TO authenticated
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  OR (
    is_carrier_only_user(auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_events.shipment_id
        AND has_carrier_access(auth.uid(), s.carrier)
    )
  )
);

-- 9) Update is_carrier_only_user (no longer references dispatcher meaningfully but already excludes it via has_role)
-- Already excludes dispatcher; no change needed but rewriting without it for clarity.
CREATE OR REPLACE FUNCTION public.is_carrier_only_user(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    EXISTS (SELECT 1 FROM public.user_carrier_access WHERE user_id = _user_id)
    AND NOT public.has_role(_user_id, 'admin'::app_role)
    AND NOT public.has_role(_user_id, 'carrier'::app_role)
    AND NOT public.has_role(_user_id, 'fives'::app_role)
$function$;