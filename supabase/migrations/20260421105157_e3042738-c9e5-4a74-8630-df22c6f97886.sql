
-- Drop the broad SELECT policy that let everyone see published posts
DROP POLICY IF EXISTS "Authenticated users view published news" ON public.news_posts;

-- Only admins can SELECT directly from news_posts
CREATE POLICY "Admins view all news"
ON public.news_posts FOR SELECT TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- Security definer function to expose only the latest published post to all authenticated users
CREATE OR REPLACE FUNCTION public.get_latest_news()
RETURNS TABLE (
  id uuid,
  title text,
  slug text,
  excerpt text,
  cover_image_url text,
  published_at timestamp with time zone,
  created_at timestamp with time zone
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, title, slug, excerpt, cover_image_url, published_at, created_at
  FROM public.news_posts
  WHERE published = true
  ORDER BY published_at DESC NULLS LAST, created_at DESC
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.get_latest_news() FROM public;
GRANT EXECUTE ON FUNCTION public.get_latest_news() TO authenticated;
