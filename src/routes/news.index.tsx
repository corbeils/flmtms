import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Newspaper, ArrowRight } from "lucide-react";
import { useIsAdmin } from "@/lib/use-is-admin";

export const Route = createFileRoute("/news/")({
  component: NewsList,
  head: () => ({ meta: [{ title: "News — FIVES LINÉ TMS" }] }),
});

interface NewsRow {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  cover_image_url: string | null;
  published: boolean;
  published_at: string | null;
  created_at: string;
}

function NewsList() {
  const [posts, setPosts] = useState<NewsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const { isAdmin, loading: roleLoading } = useIsAdmin();
  const navigate = useNavigate();

  useEffect(() => {
    if (!roleLoading && !isAdmin) {
      navigate({ to: "/" });
    }
  }, [isAdmin, roleLoading, navigate]);

  useEffect(() => {
    if (!isAdmin) return;
    let mounted = true;
    (async () => {
      const { data } = await supabase
        .from("news_posts")
        .select("id, title, slug, excerpt, cover_image_url, published, published_at, created_at")
        .order("published_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false });
      if (mounted) {
        setPosts(data ?? []);
        setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [isAdmin]);

  if (roleLoading || !isAdmin) {
    return <div className="p-12 text-center text-sm text-muted-foreground">Loading…</div>;
  }

  return (
    <div className="px-6 md:px-10 py-8 space-y-8 max-w-[1200px] mx-auto">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">News</h1>
          <p className="text-muted-foreground text-sm mt-1">Latest announcements and updates from the team.</p>
        </div>
        {isAdmin && (
          <Button asChild>
            <Link to="/news/new"><Plus className="h-4 w-4 mr-2" />New post</Link>
          </Button>
        )}
      </header>

      {loading ? (
        <div className="p-12 text-center text-sm text-muted-foreground">Loading…</div>
      ) : posts.length === 0 ? (
        <Card className="p-12 text-center">
          <div className="mx-auto h-12 w-12 rounded-full bg-primary-soft text-primary flex items-center justify-center">
            <Newspaper className="h-6 w-6" />
          </div>
          <h3 className="mt-4 font-semibold">No news yet</h3>
          <p className="text-sm text-muted-foreground mt-1">
            {isAdmin ? "Create your first post to share an update." : "Check back soon for updates."}
          </p>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {posts.map((p) => (
            <Link key={p.id} to="/news/$slug" params={{ slug: p.slug }} className="group">
              <Card className="overflow-hidden h-full transition-shadow hover:shadow-md">
                {p.cover_image_url && (
                  <div className="aspect-[16/9] bg-muted overflow-hidden">
                    <img src={p.cover_image_url} alt={p.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                  </div>
                )}
                <div className="p-5 space-y-2">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{p.published_at ? new Date(p.published_at).toLocaleDateString() : new Date(p.created_at).toLocaleDateString()}</span>
                    {!p.published && <Badge variant="muted">Draft</Badge>}
                  </div>
                  <h2 className="text-lg font-semibold tracking-tight group-hover:text-primary transition-colors">{p.title}</h2>
                  {p.excerpt && <p className="text-sm text-muted-foreground line-clamp-3">{p.excerpt}</p>}
                  <div className="text-xs text-primary font-medium inline-flex items-center pt-1">
                    Read more <ArrowRight className="h-3 w-3 ml-1" />
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
