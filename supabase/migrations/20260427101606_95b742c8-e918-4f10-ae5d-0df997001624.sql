-- Add DHL API as a tracked event source
ALTER TYPE public.event_source ADD VALUE IF NOT EXISTS 'dhl_api';

-- Update DHL carrier display name and ensure it has a tracking URL template + courier mode
UPDATE public.carriers
SET name = 'DHL Express',
    tracking_url_template = COALESCE(
      tracking_url_template,
      'https://www.dhl.com/global-en/home/tracking/tracking-express.html?submit=1&tracking-id={tracking_number}'
    ),
    supported_modes = CASE
      WHEN 'courier'::shipment_mode = ANY(supported_modes) THEN supported_modes
      ELSE array_append(supported_modes, 'courier'::shipment_mode)
    END
WHERE code = 'dhl';