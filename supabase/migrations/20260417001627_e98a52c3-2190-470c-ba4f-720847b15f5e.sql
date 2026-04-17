
-- User roles enum and table for RBAC
CREATE TYPE public.app_role AS ENUM ('admin', 'dispatcher', 'viewer');

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL DEFAULT 'dispatcher',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE POLICY "Users view their own roles" ON public.user_roles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins manage roles" ON public.user_roles FOR ALL USING (public.has_role(auth.uid(), 'admin'));

-- Profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users view profiles" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = user_id);

-- updated_at trigger function
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- handle new user
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    NEW.email
  );
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'dispatcher');
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Enums for shipments
CREATE TYPE public.carrier AS ENUM ('fedex', 'ups', 'fedex_freight', 'clasquin', 'transport_bti', 'other');
CREATE TYPE public.shipment_mode AS ENUM ('courier', 'ltl', 'ftl', 'lcl', 'fcl');
CREATE TYPE public.shipment_status AS ENUM ('draft', 'booked', 'picked_up', 'in_transit', 'customs', 'out_for_delivery', 'delivered', 'exception', 'cancelled');

-- Shipments table
CREATE TABLE public.shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL,

  -- Reference
  reference TEXT NOT NULL UNIQUE,
  customer_name TEXT,
  po_number TEXT,
  internal_order_ref TEXT,
  customer_contact TEXT,

  -- Carrier & mode
  carrier carrier NOT NULL,
  mode shipment_mode NOT NULL,
  service_level TEXT,
  tracking_number TEXT,

  -- Origin
  origin_company TEXT,
  origin_address TEXT,
  origin_city TEXT,
  origin_postal_code TEXT,
  origin_country TEXT,

  -- Destination
  destination_company TEXT,
  destination_address TEXT,
  destination_city TEXT,
  destination_postal_code TEXT,
  destination_country TEXT,

  -- Dates
  ship_date DATE,
  estimated_delivery DATE,
  actual_delivery DATE,

  -- Cargo
  weight_kg NUMERIC,
  volume_m3 NUMERIC,
  package_count INTEGER,
  pallet_count INTEGER,
  length_cm NUMERIC,
  width_cm NUMERIC,
  height_cm NUMERIC,
  hs_code TEXT,
  incoterms TEXT,
  cargo_description TEXT,

  -- Status
  status shipment_status NOT NULL DEFAULT 'draft',
  notes TEXT,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users view all shipments" ON public.shipments FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users create shipments" ON public.shipments FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Authenticated users update shipments" ON public.shipments FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Admins delete shipments" ON public.shipments FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin') OR auth.uid() = created_by);

CREATE TRIGGER update_shipments_updated_at BEFORE UPDATE ON public.shipments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_shipments_status ON public.shipments(status);
CREATE INDEX idx_shipments_carrier ON public.shipments(carrier);
CREATE INDEX idx_shipments_mode ON public.shipments(mode);
CREATE INDEX idx_shipments_created_at ON public.shipments(created_at DESC);

-- Status events for shipment timeline
CREATE TABLE public.shipment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  status shipment_status NOT NULL,
  location TEXT,
  description TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.shipment_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated view shipment events" ON public.shipment_events FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated insert shipment events" ON public.shipment_events FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);

CREATE INDEX idx_shipment_events_shipment_id ON public.shipment_events(shipment_id, occurred_at DESC);
