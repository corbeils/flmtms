import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { syncUpsShipment, syncAllActiveUpsShipments } from "@/lib/ups-sync.server";
import { syncFedexShipment, syncAllActiveFedexShipments } from "@/lib/fedex-sync.server";
import { syncDhlShipment, syncAllActiveDhlShipments } from "@/lib/dhl-sync.server";

async function assertAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "admin",
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin role required");
}

export const syncShipmentTracking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { shipmentId: string }) => {
    if (!input?.shipmentId || typeof input.shipmentId !== "string") {
      throw new Error("shipmentId required");
    }
    return { shipmentId: input.shipmentId };
  })
  .handler(async ({ data, context }) => {
    // Use user-scoped client so RLS enforces carrier access / role visibility.
    // If the user cannot see this shipment, the query returns no row and we 403.
    const { supabase } = context;
    const { data: shipment, error } = await supabase
      .from("shipments")
      .select("id, reference, tracking_number, carrier")
      .eq("id", data.shipmentId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!shipment) throw new Error("Forbidden or shipment not found");
    const s = shipment as { id: string; reference: string; tracking_number: string | null; carrier: string };
    if (s.carrier === "ups") return await syncUpsShipment(s);
    if (s.carrier === "fedex") return await syncFedexShipment(s);
    if (s.carrier === "dhl") return await syncDhlShipment(s);
    return { shipmentId: s.id, reference: s.reference, ok: false, newEvents: 0, error: `Carrier ${s.carrier} is not auto-tracked` };
  });

export const syncAllUpsTracking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // Mass sync is admin-only — UI hides the button but the server function
    // must enforce this independently to prevent direct RPC abuse.
    await assertAdmin(context.supabase, context.userId);
    const [ups, fedex, dhl] = await Promise.all([
      syncAllActiveUpsShipments(),
      syncAllActiveFedexShipments(),
      syncAllActiveDhlShipments(),
    ]);
    const results = [...ups, ...fedex, ...dhl];
    return {
      total: results.length,
      ok: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      newEvents: results.reduce((s, r) => s + r.newEvents, 0),
    };
  });
