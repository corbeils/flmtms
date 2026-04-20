-- Enable required extensions for scheduled HTTP calls
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Remove any prior schedule if it exists, so this migration is idempotent
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'tms-refresh-tracking-4h') THEN
    PERFORM cron.unschedule('tms-refresh-tracking-4h');
  END IF;
END $$;

-- Schedule a job to refresh UPS + FedEx tracking every 4 hours
SELECT cron.schedule(
  'tms-refresh-tracking-4h',
  '0 */4 * * *',
  $$
  SELECT net.http_post(
    url:='https://flmtms.lovable.app/hooks/refresh-tracking',
    headers:='{"Content-Type": "application/json", "Lovable-Context": "cron", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlqZHNheXhha2dhbXNzZ3l0d3ZzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYzNzM1MjgsImV4cCI6MjA5MTk0OTUyOH0.r0AMp8lYAb28fFnLWp-5Q_4JM3k3S238IQM-nNuTGlo"}'::jsonb,
    body:='{}'::jsonb
  ) AS request_id;
  $$
);