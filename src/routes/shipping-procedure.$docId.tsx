import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";
import { useIsAdmin, useUserRoles } from "@/lib/use-is-admin";
import { ShippingProcedureEditor } from "@/components/shipping-procedure-editor";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { ShippingProcedureAttachments } from "@/components/shipping-procedure-attachments";
import { RichContentView } from "@/components/rich-editor";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ProjectStatusBadge, PROJECT_STATUSES, getProjectStatusMeta, type ProjectStatus } from "@/lib/project-status";

export const Route = createFileRoute("/shipping-procedure/$docId")({
  component: ProjectDetail,
  head: () => ({ meta: [{ title: "Project" }] }),
});

interface DocFull {
  id: string;
  title: string;
  excerpt: string | null;
  content: string;
  status: ProjectStatus;
  created_at: string;
  updated_at: string;
  author_id: string;
}

function ProjectDetail() {
  const { docId } = Route.useParams();
  const navigate = useNavigate();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { roles, loading: rolesLoading } = useUserRoles();
  const isFives = roles.includes("fives");
  const canView = isAdmin || isFives;
  const [doc, setDoc] = useState<DocFull | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!adminLoading && !rolesLoading && !canView) navigate({ to: "/" });
  }, [canView, adminLoading, rolesLoading, navigate]);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("shipping_procedure_documents")
      .select("*")
      .eq("id", docId)
      .maybeSingle();
    setDoc(data as DocFull | null);
    setLoading(false);
  };

  useEffect(() => {
    if (canView) load();
  }, [docId, canView]);

  const onDelete = async () => {
    if (!doc) return;
    const { error } = await supabase.from("shipping_procedure_documents").delete().eq("id", doc.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Project deleted");
    navigate({ to: "/shipping-procedure" });
  };

  const onChangeStatus = async (next: ProjectStatus) => {
    if (!doc || next === doc.status) return;
    const { error } = await supabase
      .from("shipping_procedure_documents")
      .update({ status: next })
      .eq("id", doc.id);
    if (error) { toast.error(error.message); return; }
    toast.success(`Status set to ${getProjectStatusMeta(next).label}`);
    load();
  };

  if (adminLoading || rolesLoading || !canView || loading) {
    return <div className="p-12 text-center text-sm text-muted-foreground">Loading…</div>;
  }
  if (!doc) {
    return (
      <div className="px-6 md:px-10 py-8 max-w-[900px] mx-auto">
        <Card className="p-12 text-center">
          <h2 className="font-semibold">Project not found</h2>
          <Button asChild variant="ghost" className="mt-4">
            <Link to="/shipping-procedure"><ArrowLeft className="h-4 w-4 mr-2" />Back</Link>
          </Button>
        </Card>
      </div>
    );
  }

  if (editing) {
    return (
      <ShippingProcedureEditor
        doc={doc}
        onSaved={() => { setEditing(false); load(); }}
        onCancel={() => setEditing(false)}
      />
    );
  }

  return (
    <article className="px-6 md:px-10 py-8 max-w-[900px] mx-auto space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link to="/shipping-procedure"><ArrowLeft className="h-4 w-4 mr-2" />All projects</Link>
        </Button>
        {isAdmin && (
          <div className="flex items-center gap-2 flex-wrap">
            <Select value={doc.status} onValueChange={(v) => onChangeStatus(v as ProjectStatus)}>
              <SelectTrigger className="w-[160px] h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {PROJECT_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>{getProjectStatusMeta(s).label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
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
                  <AlertDialogTitle>Delete this project?</AlertDialogTitle>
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
          <ProjectStatusBadge status={doc.status} />
          <span>Updated {new Date(doc.updated_at).toLocaleDateString()}</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-semibold tracking-tight font-display">{doc.title}</h1>
        {doc.excerpt && <p className="text-lg text-muted-foreground">{doc.excerpt}</p>}
      </header>

      <RichContentView html={doc.content} />

      <Card className="p-6">
        <ShippingProcedureAttachments shippingProcedureId={doc.id} canEdit={isAdmin} />
      </Card>
    </article>
  );
}
