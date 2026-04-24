-- Restrict permissive policies on user_roles from {public} to {authenticated}
DROP POLICY IF EXISTS "Admins manage roles" ON public.user_roles;
DROP POLICY IF EXISTS "Users view their own roles" ON public.user_roles;

CREATE POLICY "Admins manage roles"
ON public.user_roles
FOR ALL
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND ((NOT is_super_admin(user_id)) OR (auth.uid() = user_id))
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND ((NOT is_super_admin(user_id)) OR (auth.uid() = user_id))
);

CREATE POLICY "Users view their own roles"
ON public.user_roles
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);