-- Create direction enum
CREATE TYPE public.shipment_direction AS ENUM ('inbound', 'outbound');

-- Add direction column to shipments
ALTER TABLE public.shipments
ADD COLUMN direction public.shipment_direction NOT NULL DEFAULT 'outbound';

-- Index for sorting/filtering
CREATE INDEX idx_shipments_direction ON public.shipments(direction);