import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { SopEditor } from "@/components/sop-editor";
import { useIsAdmin } from "@/lib/use-is-admin";

export const Route = createFileRoute("/sop/new")({
  component: NewSopPage,
  head: () => ({ meta: [{ title: "New SOP" }] }),
});

function NewSopPage() {
  const navigate = useNavigate();
  const { isAdmin, loading } = useIsAdmin();

  useEffect(() => {
    if (!loading && !isAdmin) navigate({ to: "/" });
  }, [isAdmin, loading, navigate]);

  if (loading || !isAdmin) {
    return <div className="p-12 text-center text-sm text-muted-foreground">Loading…</div>;
  }
  return <SopEditor onSaved={(id) => navigate({ to: "/sop/$sopId", params: { sopId: id } })} />;
}
