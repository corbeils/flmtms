import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";
import { useIsAdmin, useUserRoles } from "@/lib/use-is-admin";
import { SopEditor } from "@/components/sop-editor";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { SopAttachments } from "@/components/sop-attachments";

export const Route = createFileRoute("/sop/$sopId")({
  component: SopDetail,
  head: () => ({ meta: [{ title: "SOP" }] }),
});

interface SopFull {
  id: string;
  title: string;
  excerpt: string | null;
  content: string;
  created_at: string;
  updated_at: string;
  author_id: string;
}

function SopDetail() {
  const { sopId } = Route.useParams();
  const navigate = useNavigate();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { roles, loading: rolesLoading } = useUserRoles();
  const isFives = roles.includes("fives");
  const canView = isAdmin || isFives;
  const [doc, setDoc] = useState<SopFull | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!adminLoading && !rolesLoading && !canView) navigate({ to: "/" });
  }, [canView, adminLoading, rolesLoading, navigate]);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("sop_documents")
      .select("*")
      .eq("id", sopId)
      .maybeSingle();
    setDoc(data as SopFull | null);
    setLoading(false);
  };

  useEffect(() => {
    if (canView) load();
  }, [sopId, canView]);

  const onDelete = async () => {
    if (!doc) return;
    const { error } = await supabase.from("sop_documents").delete().eq("id", doc.id);
    if (error) { toast.error(error.message); return; }
    toast.success("SOP deleted");
    navigate({ to: "/sop" });
  };

  if (adminLoading || rolesLoading || !canView || loading) {
    return <div className="p-12 text-center text-sm text-muted-foreground">Loading…</div>;
  }
  if (!doc) {
    return (
      <div className="px-6 md:px-10 py-8 max-w-[900px] mx-auto">
        <Card className="p-12 text-center">
          <h2 className="font-semibold">SOP not found</h2>
          <Button asChild variant="ghost" className="mt-4">
            <Link to="/sop"><ArrowLeft className="h-4 w-4 mr-2" />Back to SOP</Link>
          </Button>
        </Card>
      </div>
    );
  }

  if (editing) {
    return (
      <SopEditor
        sop={doc}
        onSaved={() => { setEditing(false); load(); }}
        onCancel={() => setEditing(false)}
      />
    );
  }

  return (
    <article className="px-6 md:px-10 py-8 max-w-[900px] mx-auto space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link to="/sop"><ArrowLeft className="h-4 w-4 mr-2" />All SOP</Link>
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
                  <AlertDialogTitle>Delete this SOP?</AlertDialogTitle>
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
          <span>Updated {new Date(doc.updated_at).toLocaleDateString()}</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-semibold tracking-tight font-display">{doc.title}</h1>
        {doc.excerpt && <p className="text-lg text-muted-foreground">{doc.excerpt}</p>}
      </header>

      <div className="prose prose-sm md:prose-base max-w-none whitespace-pre-wrap text-foreground leading-relaxed">
        {doc.content}
      </div>

      <Card className="p-6">
        <SopAttachments sopId={doc.id} canEdit={isAdmin} />
      </Card>
    </article>
  );
}
