-- Helper function to identify the super-admin account
CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _user_id = 'bd5b4853-b21a-4d3d-a043-e0954bbe739f'::uuid
$$;

-- ============ profiles ============
-- Restrict admin's ability to update the super admin's profile
DROP POLICY IF EXISTS "Admins update any profile" ON public.profiles;
CREATE POLICY "Admins update any profile" ON public.profiles
FOR UPDATE TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND NOT public.is_super_admin(user_id)
);

DROP POLICY IF EXISTS "Restrict profile updates" ON public.profiles;
CREATE POLICY "Restrict profile updates" ON public.profiles
AS RESTRICTIVE
FOR UPDATE TO authenticated
USING (
  (auth.uid() = user_id)
  OR (has_role(auth.uid(), 'admin'::app_role) AND NOT public.is_super_admin(user_id))
)
WITH CHECK (
  (auth.uid() = user_id)
  OR (has_role(auth.uid(), 'admin'::app_role) AND NOT public.is_super_admin(user_id))
);

-- Restrict deletion of the super admin profile
DROP POLICY IF EXISTS "Admins delete profiles" ON public.profiles;
CREATE POLICY "Admins delete profiles" ON public.profiles
FOR DELETE TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND NOT public.is_super_admin(user_id)
);

DROP POLICY IF EXISTS "Restrict profile deletes" ON public.profiles;
CREATE POLICY "Restrict profile deletes" ON public.profiles
AS RESTRICTIVE
FOR DELETE TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND NOT public.is_super_admin(user_id)
);

-- ============ user_roles ============
-- Prevent any admin (other than super admin themselves) from changing super admin's roles
DROP POLICY IF EXISTS "Admins manage roles" ON public.user_roles;
CREATE POLICY "Admins manage roles" ON public.user_roles
FOR ALL TO public
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND (NOT public.is_super_admin(user_id) OR auth.uid() = user_id)
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND (NOT public.is_super_admin(user_id) OR auth.uid() = user_id)
);

DROP POLICY IF EXISTS "Restrict role inserts to admins" ON public.user_roles;
CREATE POLICY "Restrict role inserts to admins" ON public.user_roles
AS RESTRICTIVE
FOR INSERT TO authenticated
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND (NOT public.is_super_admin(user_id) OR auth.uid() = user_id)
);

DROP POLICY IF EXISTS "Restrict role updates to admins" ON public.user_roles;
CREATE POLICY "Restrict role updates to admins" ON public.user_roles
AS RESTRICTIVE
FOR UPDATE TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND (NOT public.is_super_admin(user_id) OR auth.uid() = user_id)
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND (NOT public.is_super_admin(user_id) OR auth.uid() = user_id)
);

DROP POLICY IF EXISTS "Restrict role deletes to admins" ON public.user_roles;
CREATE POLICY "Restrict role deletes to admins" ON public.user_roles
AS RESTRICTIVE
FOR DELETE TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND (NOT public.is_super_admin(user_id) OR auth.uid() = user_id)
);

-- ============ user_carrier_access ============
-- Prevent admins from changing super admin's carrier access (super admin keeps everything)
DROP POLICY IF EXISTS "Admins manage carrier access" ON public.user_carrier_access;
CREATE POLICY "Admins manage carrier access" ON public.user_carrier_access
FOR ALL TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND (NOT public.is_super_admin(user_id) OR auth.uid() = user_id)
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND (NOT public.is_super_admin(user_id) OR auth.uid() = user_id)
);

DROP POLICY IF EXISTS "Restrict carrier access inserts" ON public.user_carrier_access;
CREATE POLICY "Restrict carrier access inserts" ON public.user_carrier_access
AS RESTRICTIVE
FOR INSERT TO authenticated
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND (NOT public.is_super_admin(user_id) OR auth.uid() = user_id)
);

DROP POLICY IF EXISTS "Restrict carrier access updates" ON public.user_carrier_access;
CREATE POLICY "Restrict carrier access updates" ON public.user_carrier_access
AS RESTRICTIVE
FOR UPDATE TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND (NOT public.is_super_admin(user_id) OR auth.uid() = user_id)
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND (NOT public.is_super_admin(user_id) OR auth.uid() = user_id)
);

DROP POLICY IF EXISTS "Restrict carrier access deletes" ON public.user_carrier_access;
CREATE POLICY "Restrict carrier access deletes" ON public.user_carrier_access
AS RESTRICTIVE
FOR DELETE TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND (NOT public.is_super_admin(user_id) OR auth.uid() = user_id)
);