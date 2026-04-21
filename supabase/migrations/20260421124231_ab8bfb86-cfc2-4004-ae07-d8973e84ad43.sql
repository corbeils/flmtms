-- 2. Migrate existing 'viewer' rows to 'carrier'
UPDATE public.user_roles SET role = 'carrier' WHERE role = 'viewer';

-- 3. Update handle_new_user to assign 'carrier' to new signups
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (user_id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    NEW.email
  );
  -- New users default to read-only 'carrier' role.
  -- Admins must explicitly promote them to 'dispatcher' to allow writes.
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'carrier');
  RETURN NEW;
END;
$function$;

-- 4. Update is_carrier_only_user to check 'carrier' role instead of 'viewer'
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
    AND NOT public.has_role(_user_id, 'carrier'::app_role)
    AND NOT public.has_role(_user_id, 'fives'::app_role)
$function$;

-- 5. Update SELECT policy on shipments to use 'carrier' instead of 'viewer'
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
      OR has_role(auth.uid(), 'carrier'::app_role)
      OR has_role(auth.uid(), 'fives'::app_role)
    )
  END
);

-- 6. Update SELECT policy on shipment_events
DROP POLICY IF EXISTS "View shipment events by role" ON public.shipment_events;
CREATE POLICY "View shipment events by role"
ON public.shipment_events
FOR SELECT
TO authenticated
USING (
  CASE
    WHEN is_carrier_only_user(auth.uid()) THEN (
      EXISTS (
        SELECT 1 FROM public.shipments s
        WHERE s.id = shipment_events.shipment_id
          AND has_carrier_access(auth.uid(), s.carrier)
      )
    )
    ELSE (
      has_role(auth.uid(), 'admin'::app_role)
      OR has_role(auth.uid(), 'dispatcher'::app_role)
      OR has_role(auth.uid(), 'carrier'::app_role)
      OR has_role(auth.uid(), 'fives'::app_role)
    )
  END
);