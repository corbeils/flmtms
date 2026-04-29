import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Paperclip, Upload, Download, Trash2, FileText, FileSpreadsheet, File as FileIcon, Loader2 } from "lucide-react";

interface Attachment {
  id: string;
  file_name: string;
  file_path: string;
  file_size: number | null;
  mime_type: string | null;
  created_at: string;
}

interface Props {
  shippingProcedureId?: string | null;
  canEdit?: boolean;
  title?: string;
  emptyHint?: string;
}

const MAX_SIZE = 25 * 1024 * 1024; // 25 MB
const BUCKET = "shipping-procedure-attachments";

function formatBytes(bytes: number | null): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileIcon(mime: string | null, name: string) {
  const n = name.toLowerCase();
  if (mime?.includes("pdf") || n.endsWith(".pdf")) return <FileText className="h-4 w-4 text-red-500" />;
  if (mime?.includes("sheet") || n.endsWith(".xlsx") || n.endsWith(".xls") || n.endsWith(".csv"))
    return <FileSpreadsheet className="h-4 w-4 text-green-600" />;
  if (mime?.includes("word") || n.endsWith(".docx") || n.endsWith(".doc"))
    return <FileText className="h-4 w-4 text-blue-600" />;
  return <FileIcon className="h-4 w-4 text-muted-foreground" />;
}

export function ShippingProcedureAttachments({ shippingProcedureId, canEdit = true, title = "Attachments", emptyHint }: Props) {
  const { user } = useAuth();
  const [items, setItems] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    setLoading(true);
    let q = supabase
      .from("shipping_procedure_attachments")
      .select("id, file_name, file_path, file_size, mime_type, created_at")
      .order("created_at", { ascending: false });
    q = shippingProcedureId ? q.eq("shipping_procedure_id", shippingProcedureId) : q.is("shipping_procedure_id", null);
    const { data, error } = await q;
    if (error) toast.error(error.message);
    setItems((data as Attachment[]) ?? []);
    setLoading(false);
  };

  useEffect(() => { load(); }, [shippingProcedureId]);

  const onPick = () => inputRef.current?.click();

  const onFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (e.target) e.target.value = "";
    if (!files.length || !user) return;

    setUploading(true);
    for (const file of files) {
      if (file.size > MAX_SIZE) {
        toast.error(`${file.name}: file too large (max 25 MB)`);
        continue;
      }
      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const folder = shippingProcedureId ?? "_general";
      const path = `${folder}/${Date.now()}-${safe}`;
      const { error: upErr } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, { contentType: file.type || "application/octet-stream" });
      if (upErr) { toast.error(`${file.name}: ${upErr.message}`); continue; }

      const { error: insErr } = await supabase.from("shipping_procedure_attachments").insert({
        shipping_procedure_id: shippingProcedureId ?? null,
        file_name: file.name,
        file_path: path,
        file_size: file.size,
        mime_type: file.type || null,
        uploaded_by: user.id,
      });
      if (insErr) {
        await supabase.storage.from(BUCKET).remove([path]);
        toast.error(`${file.name}: ${insErr.message}`);
        continue;
      }
      toast.success(`${file.name} uploaded`);
    }
    setUploading(false);
    load();
  };

  const onDownload = async (a: Attachment) => {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(a.file_path, 60, { download: a.file_name });
    if (error || !data) { toast.error(error?.message ?? "Download failed"); return; }
    window.open(data.signedUrl, "_blank");
  };

  const onDelete = async (a: Attachment) => {
    if (!confirm(`Delete "${a.file_name}"?`)) return;
    const { error: dbErr } = await supabase.from("shipping_procedure_attachments").delete().eq("id", a.id);
    if (dbErr) { toast.error(dbErr.message); return; }
    await supabase.storage.from(BUCKET).remove([a.file_path]);
    toast.success("Attachment removed");
    load();
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold tracking-tight flex items-center gap-2">
          <Paperclip className="h-4 w-4" />
          {title} {items.length > 0 && <span className="text-muted-foreground font-normal">({items.length})</span>}
        </h2>
        {canEdit && (
          <>
            <input
              ref={inputRef}
              type="file"
              multiple
              className="hidden"
              accept=".pdf,.xlsx,.xls,.csv,.doc,.docx,.txt,.png,.jpg,.jpeg,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={onFiles}
            />
            <Button size="sm" variant="outline" onClick={onPick} disabled={uploading}>
              {uploading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
              {uploading ? "Uploading…" : "Upload file"}
            </Button>
          </>
        )}
      </div>

      {loading ? (
        <div className="text-xs text-muted-foreground">Loading…</div>
      ) : items.length === 0 ? (
        <div className="text-xs text-muted-foreground rounded-md border border-dashed px-4 py-6 text-center">
          {emptyHint ?? `No attachments yet.${canEdit ? " Upload PDF, XLSX, DOCX or other files." : ""}`}
        </div>
      ) : (
        <ul className="divide-y rounded-md border">
          {items.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-3 py-2.5">
              {fileIcon(a.mime_type, a.file_name)}
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium truncate">{a.file_name}</div>
                <div className="text-xs text-muted-foreground">
                  {formatBytes(a.file_size)} · {new Date(a.created_at).toLocaleDateString()}
                </div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => onDownload(a)}>
                <Download className="h-4 w-4" />
              </Button>
              {canEdit && (
                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => onDelete(a)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
