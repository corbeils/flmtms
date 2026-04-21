-- Allow all authenticated users to view published news posts
-- Admins can still see everything (drafts included)

DROP POLICY IF EXISTS "Admins view all news" ON public.news_posts;

CREATE POLICY "Authenticated view published news"
ON public.news_posts FOR SELECT TO authenticated
USING (published = true OR has_role(auth.uid(), 'admin'::app_role));
