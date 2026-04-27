import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Save, X } from "lucide-react";
import { SopAttachments } from "@/components/sop-attachments";
import { RichEditor } from "@/components/rich-editor";

interface ExistingSop {
  id: string;
  title: string;
  excerpt: string | null;
  content: string;
}

interface Props {
  sop?: ExistingSop;
  onSaved: (id: string) => void;
  onCancel?: () => void;
}

export function SopEditor({ sop, onSaved, onCancel }: Props) {
  const { user } = useAuth();
  const [title, setTitle] = useState(sop?.title ?? "");
  const [excerpt, setExcerpt] = useState(sop?.excerpt ?? "");
  const [content, setContent] = useState(sop?.content ?? "");
  const [saving, setSaving] = useState(false);

  const onSave = async () => {
    if (!user) return;
    if (!title.trim()) { toast.error("Title is required"); return; }
    setSaving(true);

    const payload = {
      title: title.trim(),
      excerpt: excerpt.trim() || null,
      content,
    };

    if (sop) {
      const { error } = await supabase.from("sop_documents").update(payload).eq("id", sop.id);
      setSaving(false);
      if (error) { toast.error(error.message); return; }
      toast.success("SOP updated");
      onSaved(sop.id);
    } else {
      const { data, error } = await supabase
        .from("sop_documents")
        .insert({ ...payload, author_id: user.id })
        .select("id")
        .single();
      setSaving(false);
      if (error || !data) { toast.error(error?.message ?? "Failed to create SOP"); return; }
      toast.success("SOP created");
      onSaved(data.id);
    }
  };

  return (
    <div className="px-6 md:px-10 py-8 max-w-[900px] mx-auto space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{sop ? "Edit SOP" : "New SOP"}</h1>
      </header>

      <Card className="p-6 space-y-5">
        <div className="space-y-2">
          <Label htmlFor="title">Title</Label>
          <Input
            id="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Procedure title"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="excerpt">Excerpt</Label>
          <Textarea id="excerpt" value={excerpt} onChange={(e) => setExcerpt(e.target.value)} placeholder="Short summary shown in the list" rows={2} />
        </div>

        <div className="space-y-2">
          <Label>Content</Label>
          <RichEditor
            value={content}
            onChange={setContent}
            placeholder="Write the full procedure here…"
          />
        </div>

        <div className="flex items-center justify-end gap-2 border-t pt-4">
          {onCancel && (
            <Button variant="ghost" onClick={onCancel} disabled={saving}>
              <X className="h-4 w-4 mr-2" />Cancel
            </Button>
          )}
          <Button onClick={onSave} disabled={saving}>
            <Save className="h-4 w-4 mr-2" />{saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </Card>

      {sop && (
        <Card className="p-6">
          <SopAttachments sopId={sop.id} canEdit />
        </Card>
      )}
    </div>
  );
}
