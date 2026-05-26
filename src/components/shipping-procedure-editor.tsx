import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Save, X, Loader2 } from "lucide-react";
import { ShippingProcedureAttachments } from "@/components/shipping-procedure-attachments";
import { RichEditor } from "@/components/rich-editor";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ProjectStatusBadge, PROJECT_STATUSES, getProjectStatusMeta, type ProjectStatus } from "@/lib/project-status";

interface ExistingDoc {
  id: string;
  title: string;
  excerpt: string | null;
  content: string;
  status?: ProjectStatus;
}

interface Props {
  doc?: ExistingDoc;
  onSaved: (id: string) => void;
  onCancel?: () => void;
}

const AUTOSAVE_INTERVAL_MS = 5000;

export function ShippingProcedureEditor({ doc, onSaved, onCancel }: Props) {
  const { user } = useAuth();
  const [title, setTitle] = useState(doc?.title ?? "");
  const [excerpt, setExcerpt] = useState(doc?.excerpt ?? "");
  const [content, setContent] = useState(doc?.content ?? "");
  const [status, setStatus] = useState<ProjectStatus>(doc?.status ?? "planned");
  const [saving, setSaving] = useState(false);
  const [autoSaving, setAutoSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  const idRef = useRef<string | null>(doc?.id ?? null);
  const lastSavedPayloadRef = useRef<string>(
    JSON.stringify({
      title: doc?.title ?? "",
      excerpt: doc?.excerpt ?? "",
      content: doc?.content ?? "",
      status: doc?.status ?? "planned",
    }),
  );
  const isSavingRef = useRef(false);

  const persist = async (opts: { manual?: boolean } = {}): Promise<string | null> => {
    if (!user) return null;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      if (opts.manual) toast.error("Title is required");
      return null;
    }
    if (isSavingRef.current) return idRef.current;
    isSavingRef.current = true;

    const payload = {
      title: trimmedTitle,
      excerpt: excerpt.trim() || null,
      content,
      status,
    };

    try {
      if (idRef.current) {
        const { error } = await supabase
          .from("shipping_procedure_documents")
          .update(payload)
          .eq("id", idRef.current);
        if (error) {
          if (opts.manual) toast.error(error.message);
          return null;
        }
      } else {
        const { data, error } = await supabase
          .from("shipping_procedure_documents")
          .insert({ ...payload, author_id: user.id })
          .select("id")
          .single();
        if (error || !data) {
          if (opts.manual) toast.error(error?.message ?? "Failed to create project");
          return null;
        }
        idRef.current = data.id;
      }

      lastSavedPayloadRef.current = JSON.stringify({
        title: payload.title,
        excerpt: payload.excerpt ?? "",
        content: payload.content,
        status: payload.status,
      });
      setLastSavedAt(new Date());
      return idRef.current;
    } finally {
      isSavingRef.current = false;
    }
  };

  useEffect(() => {
    const interval = window.setInterval(async () => {
      if (!user) return;
      if (!title.trim()) return;
      const current = JSON.stringify({
        title: title.trim(),
        excerpt: excerpt.trim() || "",
        content,
        status,
      });
      if (current === lastSavedPayloadRef.current) return;
      setAutoSaving(true);
      await persist();
      setAutoSaving(false);
    }, AUTOSAVE_INTERVAL_MS);
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, title, excerpt, content, status]);

  const onSave = async () => {
    setSaving(true);
    const id = await persist({ manual: true });
    setSaving(false);
    if (id) {
      toast.success(doc ? "Project updated" : "Project saved");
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
          <h1 className="text-2xl font-semibold tracking-tight">
            {doc ? "Edit project" : "New project"}
          </h1>
          <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
            <ProjectStatusBadge status={status} />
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
        <div className="grid gap-5 md:grid-cols-[1fr_200px]">
          <div className="space-y-2">
            <Label htmlFor="title">Title</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Project title"
            />
          </div>
          <div className="space-y-2">
            <Label>Status</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as ProjectStatus)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {PROJECT_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>{getProjectStatusMeta(s).label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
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
            placeholder="Write the full project details here…"
          />
        </div>

        <div className="flex items-center justify-end gap-2 border-t pt-4 flex-wrap">
          {onCancel && (
            <Button variant="ghost" onClick={onCancel} disabled={saving}>
              <X className="h-4 w-4 mr-2" />Cancel
            </Button>
          )}
          <Button onClick={onSave} disabled={saving}>
            <Save className="h-4 w-4 mr-2" />
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </Card>

      {idRef.current && (
        <Card className="p-6">
          <ShippingProcedureAttachments shippingProcedureId={idRef.current} canEdit />
        </Card>
      )}
    </div>
  );
}
