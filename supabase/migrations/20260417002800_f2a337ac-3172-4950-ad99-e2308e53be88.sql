-- Add tracking sync metadata to shipments
ALTER TABLE public.shipments
  ADD COLUMN IF NOT EXISTS last_tracked_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_tracking_status text,
  ADD COLUMN IF NOT EXISTS last_tracking_error text;

-- Track the source of each shipment event (manual entry vs carrier API)
DO $$ BEGIN
  CREATE TYPE public.event_source AS ENUM ('manual', 'fedex_api', 'ups_api', 'system');
EXCEPTION WHEN duplicate_object THEN null; END $$;

ALTER TABLE public.shipment_events
  ADD COLUMN IF NOT EXISTS source public.event_source NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS external_event_id text;

-- Prevent duplicate carrier events on re-sync
CREATE UNIQUE INDEX IF NOT EXISTS shipment_events_external_unique
  ON public.shipment_events (shipment_id, source, external_event_id)
  WHERE external_event_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS shipments_last_tracked_at_idx
  ON public.shipments (last_tracked_at);