-- Revoke EXECUTE on trigger-only SECURITY DEFINER functions from anon/authenticated.
-- These are invoked by Postgres triggers internally and should never be called via the API.
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated, public;