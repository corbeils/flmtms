-- =====================================================================
-- Dynamic Role Permissions System
-- =====================================================================

-- 1. Catalog of available permissions
CREATE TABLE IF NOT EXISTS public.permissions (
  code text PRIMARY KEY,
  module text NOT NULL,
  action text NOT NULL,
  label text NOT NULL,
  description text,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated read permissions"
  ON public.permissions FOR SELECT TO authenticated USING (true);

CREATE POLICY "Super admin manage permissions catalog"
  ON public.permissions FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid()))
  WITH CHECK (public.is_super_admin(auth.uid()));

-- 2. Role -> Permission assignments
CREATE TABLE IF NOT EXISTS public.role_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role public.app_role NOT NULL,
  permission_code text NOT NULL REFERENCES public.permissions(code) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  UNIQUE(role, permission_code)
);

ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

-- Everyone authenticated can read role->perm mapping (needed by has_permission and UI)
CREATE POLICY "Authenticated read role permissions"
  ON public.role_permissions FOR SELECT TO authenticated USING (true);

-- Only admins can manage role permissions; the 'admin' role itself is locked (super admin only)
CREATE POLICY "Admins manage role permissions"
  ON public.role_permissions FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::app_role)
    AND (role <> 'admin'::app_role OR public.is_super_admin(auth.uid()))
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin'::app_role)
    AND (role <> 'admin'::app_role OR public.is_super_admin(auth.uid()))
  );

-- 3. has_permission helper: super admin gets everything; otherwise check mapping
CREATE OR REPLACE FUNCTION public.has_permission(_user_id uuid, _code text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_super_admin(_user_id)
    OR EXISTS (
      SELECT 1
      FROM public.user_roles ur
      JOIN public.role_permissions rp ON rp.role = ur.role
      WHERE ur.user_id = _user_id
        AND rp.permission_code = _code
    )
$$;

-- 4. Seed permission catalog
INSERT INTO public.permissions (code, module, action, label, description, sort_order) VALUES
  -- Shipments
  ('shipments.view',    'shipments', 'view',   'View shipments',           'Browse and read shipment list and details', 10),
  ('shipments.create',  'shipments', 'create', 'Create shipments',         'Create new shipments',                       11),
  ('shipments.update',  'shipments', 'update', 'Edit shipments',           'Modify shipment data and status',            12),
  ('shipments.delete',  'shipments', 'delete', 'Delete shipments',         'Permanently delete shipments',               13),
  ('shipments.events.create', 'shipments', 'events_create', 'Add tracking events', 'Add manual tracking events to shipments', 14),
  -- Carriers
  ('carriers.view',     'carriers',  'view',   'View carriers',            'View carrier list',                          20),
  ('carriers.manage',   'carriers',  'manage', 'Manage carriers',          'Create, edit, archive carriers',             21),
  -- News
  ('news.view',         'news',      'view',   'View news',                'Read published news posts',                  30),
  ('news.manage',       'news',      'manage', 'Manage news',              'Create, edit, publish, delete news',         31),
  -- Users
  ('users.view',        'users',     'view',   'View users',               'See user list',                              40),
  ('users.manage',      'users',     'manage', 'Manage users',             'Invite, edit, deactivate, delete users',     41),
  -- Roles & permissions
  ('roles.manage',      'roles',     'manage', 'Manage role permissions',  'Edit which permissions each role has',       50)
ON CONFLICT (code) DO NOTHING;

-- 5. Seed default role -> permission assignments
-- ADMIN: everything
INSERT INTO public.role_permissions (role, permission_code)
SELECT 'admin'::app_role, code FROM public.permissions
ON CONFLICT DO NOTHING;

-- FIVES: read-only
INSERT INTO public.role_permissions (role, permission_code) VALUES
  ('fives'::app_role, 'shipments.view'),
  ('fives'::app_role, 'carriers.view'),
  ('fives'::app_role, 'news.view')
ON CONFLICT DO NOTHING;

-- CARRIER: view shipments + add tracking events for their carriers, view news
INSERT INTO public.role_permissions (role, permission_code) VALUES
  ('carrier'::app_role, 'shipments.view'),
  ('carrier'::app_role, 'shipments.events.create'),
  ('carrier'::app_role, 'news.view')
ON CONFLICT DO NOTHING;

-- 6. updated_at trigger for permissions catalog (for completeness — none today)
-- (skipped: no updated_at column on permissions)
