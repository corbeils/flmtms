import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, FileText, ArrowRight, FileEdit, Check } from "lucide-react";
import { useIsAdmin, useUserRoles } from "@/lib/use-is-admin";
import { ShippingProcedureAttachments } from "@/components/shipping-procedure-attachments";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/shipping-procedure/")({
  component: ShippingProcedureList,
  head: () => ({ meta: [{ title: "Shipping Procedure — FIVES LINÉ TMS" }] }),
});

interface Row {
  id: string;
  title: string;
  excerpt: string | null;
  status: "draft" | "published";
  created_at: string;
  updated_at: string;
}

type Filter = "all" | "published" | "draft";

function ShippingProcedureList() {
  const [docs, setDocs] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { roles, loading: rolesLoading } = useUserRoles();
  const isFives = roles.includes("fives");
  const canView = isAdmin || isFives;
  const navigate = useNavigate();

  useEffect(() => {
    if (!adminLoading && !rolesLoading && !canView) {
      navigate({ to: "/" });
    }
  }, [canView, adminLoading, rolesLoading, navigate]);

  useEffect(() => {
    if (!canView) return;
    let mounted = true;
    (async () => {
      const { data } = await supabase
        .from("shipping_procedure_documents")
        .select("id, title, excerpt, status, created_at, updated_at")
        .order("created_at", { ascending: false });
      if (mounted) {
        setDocs((data as Row[]) ?? []);
        setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [canView]);

  if (adminLoading || rolesLoading || !canView) {
    return <div className="p-12 text-center text-sm text-muted-foreground">Loading…</div>;
  }

  return (
    <div className="px-6 md:px-10 py-8 space-y-8 max-w-[1200px] mx-auto">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Shipping Procedure</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Shipping procedures{isAdmin ? " — admin only." : " — read only."}
          </p>
        </div>
        {isAdmin && (
          <Button asChild>
            <Link to="/shipping-procedure/new"><Plus className="h-4 w-4 mr-2" />New procedure</Link>
          </Button>
        )}
      </header>

      {isAdmin && (
        <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
          <TabsList>
            <TabsTrigger value="all">All ({docs.length})</TabsTrigger>
            <TabsTrigger value="published">
              Published ({docs.filter((d) => d.status === "published").length})
            </TabsTrigger>
            <TabsTrigger value="draft">
              Drafts ({docs.filter((d) => d.status === "draft").length})
            </TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      {(() => {
        const visible = isAdmin && filter !== "all" ? docs.filter((d) => d.status === filter) : docs;
        return loading ? (
          <div className="p-12 text-center text-sm text-muted-foreground">Loading…</div>
        ) : visible.length === 0 ? (
        <Card className="p-12 text-center">
          <div className="mx-auto h-12 w-12 rounded-full bg-primary-soft text-primary flex items-center justify-center">
            <FileText className="h-6 w-6" />
          </div>
          <h3 className="mt-4 font-semibold">No shipping procedure yet</h3>
          <p className="text-sm text-muted-foreground mt-1">
            Create your first procedure to document a workflow.
          </p>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {visible.map((d) => (
            <Link key={d.id} to="/shipping-procedure/$docId" params={{ docId: d.id }} className="group">
              <Card className="overflow-hidden h-full transition-shadow hover:shadow-md">
                <div className="p-5 space-y-2">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <FileText className="h-3.5 w-3.5" />
                    <span>Updated {new Date(d.updated_at).toLocaleDateString()}</span>
                    {isAdmin && (
                      d.status === "draft" ? (
                        <Badge variant="secondary" className="ml-auto gap-1"><FileEdit className="h-3 w-3" />Draft</Badge>
                      ) : (
                        <Badge className="ml-auto gap-1"><Check className="h-3 w-3" />Published</Badge>
                      )
                    )}
                  </div>
                  <h2 className="text-lg font-semibold tracking-tight group-hover:text-primary transition-colors">{d.title}</h2>
                  {d.excerpt && <p className="text-sm text-muted-foreground line-clamp-3">{d.excerpt}</p>}
                  <div className="text-xs text-primary font-medium inline-flex items-center pt-1">
                    Open <ArrowRight className="h-3 w-3 ml-1" />
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      );
      })()}

      <section className="pt-6 border-t">
        <div className="mb-4">
          <h2 className="text-xl font-semibold tracking-tight">General shipping procedure files</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Shared documents that don't belong to a specific procedure (templates, references, forms…).
          </p>
        </div>
        <Card className="p-6">
          <ShippingProcedureAttachments
            canEdit={isAdmin}
            title="General files"
            emptyHint="No general shipping procedure files yet."
          />
        </Card>
      </section>
    </div>
  );
}
