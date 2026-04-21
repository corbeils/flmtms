import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Save, X } from "lucide-react";

interface ExistingPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  cover_image_url: string | null;
  published: boolean;
  published_at: string | null;
}

interface Props {
  post?: ExistingPost;
  onSaved: (slug: string) => void;
  onCancel?: () => void;
}

function slugify(input: string) {
  return input
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || `post-${Date.now()}`;
}

export function NewsEditor({ post, onSaved, onCancel }: Props) {
  const { user } = useAuth();
  const [title, setTitle] = useState(post?.title ?? "");
  const [slug, setSlug] = useState(post?.slug ?? "");
  const [excerpt, setExcerpt] = useState(post?.excerpt ?? "");
  const [content, setContent] = useState(post?.content ?? "");
  const [coverUrl, setCoverUrl] = useState(post?.cover_image_url ?? "");
  const [published, setPublished] = useState(post?.published ?? false);
  const [saving, setSaving] = useState(false);

  const onSave = async () => {
    if (!user) return;
    if (!title.trim()) { toast.error("Title is required"); return; }
    setSaving(true);
    const finalSlug = (slug.trim() || slugify(title));

    const payload = {
      title: title.trim(),
      slug: finalSlug,
      excerpt: excerpt.trim() || null,
      content,
      cover_image_url: coverUrl.trim() || null,
      published,
      published_at: published ? (post?.published_at ?? new Date().toISOString()) : null,
    };

    if (post) {
      const { error } = await supabase.from("news_posts").update(payload).eq("id", post.id);
      setSaving(false);
      if (error) { toast.error(error.message); return; }
      toast.success("Post updated");
      onSaved(finalSlug);
    } else {
      const { error } = await supabase.from("news_posts").insert({ ...payload, author_id: user.id });
      setSaving(false);
      if (error) { toast.error(error.message); return; }
      toast.success("Post created");
      onSaved(finalSlug);
    }
  };

  return (
    <div className="px-6 md:px-10 py-8 max-w-[900px] mx-auto space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{post ? "Edit post" : "New post"}</h1>
      </header>

      <Card className="p-6 space-y-5">
        <div className="space-y-2">
          <Label htmlFor="title">Title</Label>
          <Input
            id="title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (!post && !slug) setSlug(slugify(e.target.value));
            }}
            placeholder="Announcement title"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="slug">Slug</Label>
          <Input id="slug" value={slug} onChange={(e) => setSlug(slugify(e.target.value))} placeholder="auto-generated" />
        </div>

        <div className="space-y-2">
          <Label htmlFor="cover">Cover image URL (optional)</Label>
          <Input id="cover" value={coverUrl} onChange={(e) => setCoverUrl(e.target.value)} placeholder="https://…" />
        </div>

        <div className="space-y-2">
          <Label htmlFor="excerpt">Excerpt</Label>
          <Textarea id="excerpt" value={excerpt} onChange={(e) => setExcerpt(e.target.value)} placeholder="Short summary shown in cards" rows={2} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="content">Content</Label>
          <Textarea id="content" value={content} onChange={(e) => setContent(e.target.value)} rows={14} className="resize-y" placeholder="Write the full post here…" />
        </div>

        <div className="flex items-center justify-between border-t pt-4">
          <div className="flex items-center gap-3">
            <Switch id="published" checked={published} onCheckedChange={setPublished} />
            <Label htmlFor="published" className="cursor-pointer">{published ? "Published" : "Draft"}</Label>
          </div>
          <div className="flex items-center gap-2">
            {onCancel && (
              <Button variant="ghost" onClick={onCancel} disabled={saving}>
                <X className="h-4 w-4 mr-2" />Cancel
              </Button>
            )}
            <Button onClick={onSave} disabled={saving}>
              <Save className="h-4 w-4 mr-2" />{saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
