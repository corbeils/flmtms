-- Add purolator_api to event_source enum
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum
    WHERE enumlabel = 'purolator_api'
      AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'event_source')
  ) THEN
    ALTER TYPE public.event_source ADD VALUE 'purolator_api';
  END IF;
END$$;

-- Insert Purolator carrier if not exists
INSERT INTO public.carriers (code, name, supported_modes, tracking_url_template)
SELECT
  'purolator',
  'Purolator',
  ARRAY['courier']::shipment_mode[],
  'https://www.purolator.com/en/shipping/tracker?pin={tracking_number}'
WHERE NOT EXISTS (SELECT 1 FROM public.carriers WHERE code = 'purolator');