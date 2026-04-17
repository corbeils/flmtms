import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { syncUpsShipment, syncAllActiveUpsShipments } from "@/lib/ups-sync.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const syncShipmentTracking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { shipmentId: string }) => {
    if (!input?.shipmentId || typeof input.shipmentId !== "string") {
      throw new Error("shipmentId required");
    }
    return { shipmentId: input.shipmentId };
  })
  .handler(async ({ data }) => {
    const { data: shipment, error } = await supabaseAdmin
      .from("shipments")
      .select("id, reference, tracking_number, carrier")
      .eq("id", data.shipmentId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!shipment) throw new Error("Shipment not found");
    const result = await syncUpsShipment(shipment as { id: string; reference: string; tracking_number: string | null; carrier: string });
    return result;
  });

export const syncAllUpsTracking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const results = await syncAllActiveUpsShipments();
    return {
      total: results.length,
      ok: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      newEvents: results.reduce((s, r) => s + r.newEvents, 0),
    };
  });
