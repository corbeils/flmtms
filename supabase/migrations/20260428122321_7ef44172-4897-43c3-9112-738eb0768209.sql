-- Replace hardcoded super admin UUID with a data-driven lookup table
CREATE TABLE IF NOT EXISTS public.super_admin_users (
  user_id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);

ALTER TABLE public.super_admin_users ENABLE ROW LEVEL SECURITY;

-- Only existing super admins (looked up via the table) can manage entries.
-- Read access: only super admins can see the list.
CREATE POLICY "Super admins read super admin list"
ON public.super_admin_users
FOR SELECT
TO authenticated
USING (EXISTS (SELECT 1 FROM public.super_admin_users s WHERE s.user_id = auth.uid()));

CREATE POLICY "Super admins manage super admin list"
ON public.super_admin_users
FOR ALL
TO authenticated
USING (EXISTS (SELECT 1 FROM public.super_admin_users s WHERE s.user_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.super_admin_users s WHERE s.user_id = auth.uid()));

-- Seed the current super admin so privileges are preserved
INSERT INTO public.super_admin_users (user_id)
VALUES ('bd5b4853-b21a-4d3d-a043-e0954bbe739f')
ON CONFLICT (user_id) DO NOTHING;

-- Rewrite is_super_admin to look up the table instead of comparing a hardcoded UUID.
-- Must be SECURITY DEFINER so RLS on super_admin_users doesn't recurse.
-- Changed from IMMUTABLE to STABLE because it now reads a table.
CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.super_admin_users WHERE user_id = _user_id
  )
$$;