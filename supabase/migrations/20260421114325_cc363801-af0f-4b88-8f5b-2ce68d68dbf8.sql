-- Update SELECT policy on shipments to include fives role
DROP POLICY IF EXISTS "Users view shipments by role" ON public.shipments;
CREATE POLICY "Users view shipments by role"
ON public.shipments
FOR SELECT
TO authenticated
USING (
  CASE
    WHEN is_carrier_only_user(auth.uid()) THEN has_carrier_access(auth.uid(), carrier)
    ELSE (
      has_role(auth.uid(), 'admin'::app_role)
      OR has_role(auth.uid(), 'dispatcher'::app_role)
      OR has_role(auth.uid(), 'viewer'::app_role)
      OR has_role(auth.uid(), 'fives'::app_role)
    )
  END
);

-- Update SELECT policy on shipment_events to include fives role
DROP POLICY IF EXISTS "View shipment events by role" ON public.shipment_events;
CREATE POLICY "View shipment events by role"
ON public.shipment_events
FOR SELECT
TO authenticated
USING (
  CASE
    WHEN is_carrier_only_user(auth.uid()) THEN (
      EXISTS (
        SELECT 1 FROM shipments s
        WHERE s.id = shipment_events.shipment_id
          AND has_carrier_access(auth.uid(), s.carrier)
      )
    )
    ELSE (
      has_role(auth.uid(), 'admin'::app_role)
      OR has_role(auth.uid(), 'dispatcher'::app_role)
      OR has_role(auth.uid(), 'viewer'::app_role)
      OR has_role(auth.uid(), 'fives'::app_role)
    )
  END
);

-- Update is_carrier_only_user to also exclude fives role (so fives users see all shipments, not carrier-filtered)
CREATE OR REPLACE FUNCTION public.is_carrier_only_user(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    EXISTS (SELECT 1 FROM public.user_carrier_access WHERE user_id = _user_id)
    AND NOT public.has_role(_user_id, 'admin'::app_role)
    AND NOT public.has_role(_user_id, 'dispatcher'::app_role)
    AND NOT public.has_role(_user_id, 'viewer'::app_role)
    AND NOT public.has_role(_user_id, 'fives'::app_role)
$function$;