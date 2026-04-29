import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Save, X, Send, FileEdit, Check, Loader2 } from "lucide-react";
import { SopAttachments } from "@/components/sop-attachments";
import { RichEditor } from "@/components/rich-editor";

type SopStatus = "draft" | "published" | "archived";

interface ExistingSop {
  id: string;
  title: string;
  excerpt: string | null;
  content: string;
  status?: SopStatus;
}

interface Props {
  sop?: ExistingSop;
  onSaved: (id: string) => void;
  onCancel?: () => void;
}

const AUTOSAVE_INTERVAL_MS = 5000;

export function SopEditor({ sop, onSaved, onCancel }: Props) {
  const { user } = useAuth();
  const [title, setTitle] = useState(sop?.title ?? "");
  const [excerpt, setExcerpt] = useState(sop?.excerpt ?? "");
  const [content, setContent] = useState(sop?.content ?? "");
  const [status, setStatus] = useState<SopStatus>(sop?.status ?? "draft");
  const [saving, setSaving] = useState(false);
  const [autoSaving, setAutoSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  // Track the current SOP id (created on first auto-save for new SOPs).
  const sopIdRef = useRef<string | null>(sop?.id ?? null);
  // Snapshot of the last successfully saved payload to avoid useless writes.
  const lastSavedPayloadRef = useRef<string>(
    JSON.stringify({
      title: sop?.title ?? "",
      excerpt: sop?.excerpt ?? "",
      content: sop?.content ?? "",
    }),
  );
  const isSavingRef = useRef(false);

  /** Persist current state. If `nextStatus` is provided, also flips draft → published. */
  const persist = async (
    opts: { nextStatus?: SopStatus; manual?: boolean } = {},
  ): Promise<string | null> => {
    if (!user) return null;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      if (opts.manual) toast.error("Title is required");
      return null;
    }
    if (isSavingRef.current) return sopIdRef.current;
    isSavingRef.current = true;

    const payload = {
      title: trimmedTitle,
      excerpt: excerpt.trim() || null,
      content,
      ...(opts.nextStatus ? { status: opts.nextStatus } : {}),
    };

    try {
      if (sopIdRef.current) {
        const { error } = await supabase
          .from("sop_documents")
          .update(payload)
          .eq("id", sopIdRef.current);
        if (error) {
          if (opts.manual) toast.error(error.message);
          return null;
        }
      } else {
        const { data, error } = await supabase
          .from("sop_documents")
          .insert({
            ...payload,
            status: opts.nextStatus ?? "draft",
            author_id: user.id,
          })
          .select("id")
          .single();
        if (error || !data) {
          if (opts.manual) toast.error(error?.message ?? "Failed to create SOP");
          return null;
        }
        sopIdRef.current = data.id;
      }

      lastSavedPayloadRef.current = JSON.stringify({
        title: payload.title,
        excerpt: payload.excerpt ?? "",
        content: payload.content,
      });
      setLastSavedAt(new Date());
      if (opts.nextStatus) setStatus(opts.nextStatus);
      return sopIdRef.current;
    } finally {
      isSavingRef.current = false;
    }
  };

  // Auto-save loop: every AUTOSAVE_INTERVAL_MS, if title is set and content changed.
  useEffect(() => {
    const interval = window.setInterval(async () => {
      if (!user) return;
      if (!title.trim()) return;
      const current = JSON.stringify({
        title: title.trim(),
        excerpt: excerpt.trim() || "",
        content,
      });
      if (current === lastSavedPayloadRef.current) return;
      setAutoSaving(true);
      await persist();
      setAutoSaving(false);
    }, AUTOSAVE_INTERVAL_MS);
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, title, excerpt, content]);

  const onSaveDraft = async () => {
    setSaving(true);
    const id = await persist({ manual: true });
    setSaving(false);
    if (id) {
      toast.success(sop ? "Draft updated" : "Draft saved");
      onSaved(id);
    }
  };

  const onPublish = async () => {
    setSaving(true);
    const id = await persist({ nextStatus: "published", manual: true });
    setSaving(false);
    if (id) {
      toast.success("SOP published");
      onSaved(id);
    }
  };

  const savedLabel = (() => {
    if (autoSaving) return "Saving…";
    if (!lastSavedAt) return null;
    return `Saved at ${lastSavedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  })();

  return (
    <div className="px-6 md:px-10 py-8 max-w-[900px] mx-auto space-y-6">
      <header className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{sop ? "Edit SOP" : "New SOP"}</h1>
          <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
            {status === "draft" ? (
              <Badge variant="secondary" className="gap-1"><FileEdit className="h-3 w-3" />Draft</Badge>
            ) : (
              <Badge className="gap-1"><Check className="h-3 w-3" />Published</Badge>
            )}
            {savedLabel && (
              <span className="inline-flex items-center gap-1">
                {autoSaving && <Loader2 className="h-3 w-3 animate-spin" />}
                {savedLabel}
              </span>
            )}
          </div>
        </div>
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

        <div className="flex items-center justify-end gap-2 border-t pt-4 flex-wrap">
          {onCancel && (
            <Button variant="ghost" onClick={onCancel} disabled={saving}>
              <X className="h-4 w-4 mr-2" />Cancel
            </Button>
          )}
          <Button variant="outline" onClick={onSaveDraft} disabled={saving}>
            <Save className="h-4 w-4 mr-2" />
            {saving ? "Saving…" : status === "published" ? "Save changes" : "Save draft"}
          </Button>
          {status === "draft" && (
            <Button onClick={onPublish} disabled={saving}>
              <Send className="h-4 w-4 mr-2" />
              {saving ? "Publishing…" : "Publish"}
            </Button>
          )}
        </div>
      </Card>

      {sopIdRef.current && (
        <Card className="p-6">
          <SopAttachments sopId={sopIdRef.current} canEdit />
        </Card>
      )}
    </div>
  );
}
