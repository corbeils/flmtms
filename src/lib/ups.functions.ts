import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { syncUpsShipment, syncAllActiveUpsShipments } from "@/lib/ups-sync.server";
import { syncFedexShipment, syncAllActiveFedexShipments } from "@/lib/fedex-sync.server";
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
    const s = shipment as { id: string; reference: string; tracking_number: string | null; carrier: string };
    if (s.carrier === "ups") return await syncUpsShipment(s);
    if (s.carrier === "fedex" || s.carrier === "fedex_freight") return await syncFedexShipment(s);
    return { shipmentId: s.id, reference: s.reference, ok: false, newEvents: 0, error: `Carrier ${s.carrier} is not auto-tracked` };
  });

export const syncAllUpsTracking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const [ups, fedex] = await Promise.all([
      syncAllActiveUpsShipments(),
      syncAllActiveFedexShipments(),
    ]);
    const results = [...ups, ...fedex];
    return {
      total: results.length,
      ok: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      newEvents: results.reduce((s, r) => s + r.newEvents, 0),
    };
  });
