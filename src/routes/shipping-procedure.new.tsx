import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { ShippingProcedureEditor } from "@/components/shipping-procedure-editor";
import { useIsAdmin } from "@/lib/use-is-admin";

export const Route = createFileRoute("/shipping-procedure/new")({
  component: NewShippingProcedurePage,
  head: () => ({ meta: [{ title: "New shipping procedure" }] }),
});

function NewShippingProcedurePage() {
  const navigate = useNavigate();
  const { isAdmin, loading } = useIsAdmin();

  useEffect(() => {
    if (!loading && !isAdmin) navigate({ to: "/" });
  }, [isAdmin, loading, navigate]);

  if (loading || !isAdmin) {
    return <div className="p-12 text-center text-sm text-muted-foreground">Loading…</div>;
  }
  return <ShippingProcedureEditor onSaved={(id) => navigate({ to: "/shipping-procedure/$docId", params: { docId: id } })} />;
}
