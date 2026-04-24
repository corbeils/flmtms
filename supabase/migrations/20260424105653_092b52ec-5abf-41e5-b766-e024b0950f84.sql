-- pg_net does not support SET SCHEMA, so we drop and recreate it in the
-- dedicated `extensions` schema. We unschedule and re-schedule the cron
-- job that depends on it so nothing dangles.

CREATE SCHEMA IF NOT EXISTS extensions;
GRANT USAGE ON SCHEMA extensions TO postgres, anon, authenticated, service_role;

DO $$
DECLARE
  v_jobid bigint;
  v_schedule text;
  v_command text;
BEGIN
  -- Capture any existing tracking-refresh cron job so we can recreate it.
  SELECT jobid, schedule, command
    INTO v_jobid, v_schedule, v_command
    FROM cron.job
   WHERE jobname = 'refresh_tracking_every_15_min'
   LIMIT 1;

  IF v_jobid IS NOT NULL THEN
    PERFORM cron.unschedule(v_jobid);
  END IF;

  -- Recreate pg_net in the extensions schema.
  DROP EXTENSION IF EXISTS pg_net;
  CREATE EXTENSION pg_net WITH SCHEMA extensions;

  -- Re-schedule the cron job with the same command, if it existed.
  IF v_schedule IS NOT NULL THEN
    PERFORM cron.schedule('refresh_tracking_every_15_min', v_schedule, v_command);
  END IF;
END $$;