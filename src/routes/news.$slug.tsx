import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";
import { useIsAdmin } from "@/lib/use-is-admin";
import { NewsEditor } from "@/components/news-editor";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/news/$slug")({
  component: NewsDetail,
  head: () => ({ meta: [{ title: "Post — News" }] }),
});

interface PostFull {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  cover_image_url: string | null;
  published: boolean;
  published_at: string | null;
  created_at: string;
  author_id: string;
}

function NewsDetail() {
  const { slug } = Route.useParams();
  const navigate = useNavigate();
  const { isAdmin, loading: roleLoading } = useIsAdmin();
  const [post, setPost] = useState<PostFull | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!roleLoading && !isAdmin) navigate({ to: "/" });
  }, [isAdmin, roleLoading, navigate]);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("news_posts")
      .select("*")
      .eq("slug", slug)
      .maybeSingle();
    setPost(data as PostFull | null);
    setLoading(false);
  };

  useEffect(() => { if (isAdmin) load(); }, [slug, isAdmin]);

  const onDelete = async () => {
    if (!post) return;
    const { error } = await supabase.from("news_posts").delete().eq("id", post.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Post deleted");
    navigate({ to: "/news" });
  };

  if (roleLoading || !isAdmin || loading) {
    return <div className="p-12 text-center text-sm text-muted-foreground">Loading…</div>;
  }
  if (!post) {
    return (
      <div className="px-6 md:px-10 py-8 max-w-[900px] mx-auto">
        <Card className="p-12 text-center">
          <h2 className="font-semibold">Post not found</h2>
          <Button asChild variant="ghost" className="mt-4">
            <Link to="/news"><ArrowLeft className="h-4 w-4 mr-2" />Back to news</Link>
          </Button>
        </Card>
      </div>
    );
  }

  if (editing && isAdmin) {
    return (
      <NewsEditor
        post={post}
        onSaved={(newSlug) => {
          setEditing(false);
          if (newSlug !== slug) navigate({ to: "/news/$slug", params: { slug: newSlug } });
          else load();
        }}
        onCancel={() => setEditing(false)}
      />
    );
  }

  return (
    <article className="px-6 md:px-10 py-8 max-w-[900px] mx-auto space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link to="/news"><ArrowLeft className="h-4 w-4 mr-2" />All news</Link>
        </Button>
        {isAdmin && (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4 mr-2" />Edit
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="text-destructive">
                  <Trash2 className="h-4 w-4 mr-2" />Delete
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete this post?</AlertDialogTitle>
                  <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={onDelete}>Delete</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
      </div>

      <header className="space-y-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{post.published_at ? new Date(post.published_at).toLocaleDateString() : new Date(post.created_at).toLocaleDateString()}</span>
          {!post.published && <Badge variant="muted">Draft</Badge>}
        </div>
        <h1 className="text-3xl md:text-4xl font-semibold tracking-tight font-display">{post.title}</h1>
        {post.excerpt && <p className="text-lg text-muted-foreground">{post.excerpt}</p>}
      </header>

      {post.cover_image_url && (
        <div className="rounded-lg overflow-hidden bg-muted">
          <img src={post.cover_image_url} alt={post.title} className="w-full h-auto" />
        </div>
      )}

      <div className="prose prose-sm md:prose-base max-w-none whitespace-pre-wrap text-foreground leading-relaxed">
        {post.content}
      </div>
    </article>
  );
}
