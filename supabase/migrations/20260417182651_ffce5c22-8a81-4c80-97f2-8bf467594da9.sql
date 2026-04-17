-- Add is_active to profiles for soft-disable functionality
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

-- Allow admins to view, update and delete any profile
CREATE POLICY "Admins update any profile"
ON public.profiles
FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete profiles"
ON public.profiles
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Promote the bootstrap user (first registered account) to admin
INSERT INTO public.user_roles (user_id, role)
VALUES ('bd5b4853-b21a-4d3d-a043-e0954bbe739f', 'admin')
ON CONFLICT DO NOTHING;