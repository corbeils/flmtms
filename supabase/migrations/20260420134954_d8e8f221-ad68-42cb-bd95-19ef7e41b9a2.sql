ALTER TABLE public.carriers ADD COLUMN IF NOT EXISTS tracking_url_template text;

UPDATE public.carriers SET tracking_url_template = 'https://www.fedex.com/fedextrack/?trknbr={tracking_number}' WHERE code = 'fedex' AND tracking_url_template IS NULL;
UPDATE public.carriers SET tracking_url_template = 'https://www.ups.com/track?tracknum={tracking_number}' WHERE code = 'ups' AND tracking_url_template IS NULL;
UPDATE public.carriers SET tracking_url_template = 'https://www.dhl.com/en/express/tracking.html?AWB={tracking_number}' WHERE code = 'dhl' AND tracking_url_template IS NULL;