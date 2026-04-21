-- ============================================================
-- SHIPMENTS: restrict writes to admin/dispatcher/carrier-only-with-access
-- ============================================================

CREATE POLICY "Restrict shipment inserts"
ON public.shipments
AS RESTRICTIVE
FOR INSERT
TO authenticated
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'dispatcher'::public.app_role)
  OR (public.is_carrier_only_user(auth.uid()) AND public.has_carrier_access(auth.uid(), carrier))
);

CREATE POLICY "Restrict shipment updates"
ON public.shipments
AS RESTRICTIVE
FOR UPDATE
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'dispatcher'::public.app_role)
  OR (public.is_carrier_only_user(auth.uid()) AND public.has_carrier_access(auth.uid(), carrier))
)
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'dispatcher'::public.app_role)
  OR (public.is_carrier_only_user(auth.uid()) AND public.has_carrier_access(auth.uid(), carrier))
);

CREATE POLICY "Restrict shipment deletes"
ON public.shipments
AS RESTRICTIVE
FOR DELETE
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'dispatcher'::public.app_role)
  OR (public.is_carrier_only_user(auth.uid()) AND public.has_carrier_access(auth.uid(), carrier))
);

-- ============================================================
-- SHIPMENT_EVENTS: restrict writes
-- ============================================================

CREATE POLICY "Restrict event inserts"
ON public.shipment_events
AS RESTRICTIVE
FOR INSERT
TO authenticated
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'dispatcher'::public.app_role)
  OR (public.is_carrier_only_user(auth.uid()) AND EXISTS (
    SELECT 1 FROM public.shipments s
    WHERE s.id = shipment_events.shipment_id
      AND public.has_carrier_access(auth.uid(), s.carrier)
  ))
);

-- ============================================================
-- CARRIERS: restrict writes to admins only
-- ============================================================

CREATE POLICY "Restrict carrier inserts"
ON public.carriers
AS RESTRICTIVE
FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE POLICY "Restrict carrier updates"
ON public.carriers
AS RESTRICTIVE
FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE POLICY "Restrict carrier deletes"
ON public.carriers
AS RESTRICTIVE
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));

-- ============================================================
-- PROFILES: restrict writes to admin or self
-- ============================================================

CREATE POLICY "Restrict profile inserts"
ON public.profiles
AS RESTRICTIVE
FOR INSERT
TO authenticated
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR auth.uid() = user_id
);

CREATE POLICY "Restrict profile updates"
ON public.profiles
AS RESTRICTIVE
FOR UPDATE
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR auth.uid() = user_id
)
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR auth.uid() = user_id
);

CREATE POLICY "Restrict profile deletes"
ON public.profiles
AS RESTRICTIVE
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));

-- ============================================================
-- USER_CARRIER_ACCESS: restrict writes to admins only
-- ============================================================

CREATE POLICY "Restrict carrier access inserts"
ON public.user_carrier_access
AS RESTRICTIVE
FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE POLICY "Restrict carrier access updates"
ON public.user_carrier_access
AS RESTRICTIVE
FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE POLICY "Restrict carrier access deletes"
ON public.user_carrier_access
AS RESTRICTIVE
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));