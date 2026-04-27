// Server-only DHL Express tracking sync helpers (MyDHL API).
// Do NOT import from client code.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";

type ShipmentStatus = Database["public"]["Enums"]["shipment_status"];

function dhlBaseUrl() {
  const env = (process.env.DHL_ENVIRONMENT || "production").toLowerCase();
  // MyDHL API: https://express.api.dhl.com/mydhlapi          (production)
  //           https://express.api.dhl.com/mydhlapi/test     (sandbox)
  return env.startsWith("sandbox") || env.startsWith("test")
    ? "https://express.api.dhl.com/mydhlapi/test"
    : "https://express.api.dhl.com/mydhlapi";
}

function getDhlAuthHeader(): string {
  const key = process.env.DHL_API_KEY;
  const secret = process.env.DHL_API_SECRET;
  if (!key || !secret) throw new Error("DHL_API_KEY / DHL_API_SECRET not configured");
  return `Basic ${btoa(`${key}:${secret}`)}`;
}

// Generate a UUID v4 for the Message-Reference header (required by MyDHL API,
// must be 28..36 chars). crypto.randomUUID is available in the Worker runtime.
function newMessageReference(): string {
  return crypto.randomUUID();
}

// Map DHL Express event typeCode + description to our internal ShipmentStatus.
// MyDHL API typeCode reference: PU pickup, OK delivered, WC with courier,
// PL planned, AF arrived facility, DF departed facility, PD processed,
// CC clearance, BA bad address, MC missed courier, OH on hold, etc.
function mapDhlStatus(typeCode: string | undefined, description: string | undefined): ShipmentStatus {
  const t = (typeCode || "").toUpperCase();
  const d = (description || "").toLowerCase();
  if (t === "OK" || d.includes("delivered")) return "delivered";
  if (t === "WC" || d.includes("with delivery courier") || d.includes("out for delivery")) return "out_for_delivery";
  if (t === "PU" || d.includes("picked up") || d.includes("shipment picked up")) return "picked_up";
  if (t === "PL" || d.includes("shipment information received") || d.includes("data received")) return "booked";
  if (t === "CC" || d.includes("clearance") || d.includes("customs")) return "customs";
  if (
    t === "BA" || t === "MC" || t === "OH" || t === "DM" ||
    d.includes("exception") || d.includes("missed") || d.includes("on hold") ||
    d.includes("delay") || d.includes("undelivered")
  ) return "exception";
  if (
    t === "AF" || t === "DF" || t === "PD" || t === "AR" || t === "DP" || t === "IT" ||
    d.includes("arrived") || d.includes("departed") || d.includes("processed") || d.includes("in transit")
  ) return "in_transit";
  return "in_transit";
}

function formatDhlLocation(serviceArea: Array<{ description?: string; code?: string }> | undefined,
                           address: { addressLocality?: string; countryCode?: string } | undefined): string | null {
  // Prefer the human-readable serviceArea description (e.g. "Paris - France")
  const sa = serviceArea?.[0]?.description;
  if (sa) return sa;
  if (address) {
    const parts = [address.addressLocality, address.countryCode].filter(Boolean);
    if (parts.length) return parts.join(", ");
  }
  return null;
}

export interface DhlSyncResult {
  shipmentId: string;
  reference: string;
  ok: boolean;
  newEvents: number;
  status?: ShipmentStatus;
  error?: string;
}

export async function syncDhlShipment(shipment: {
  id: string;
  reference: string;
  tracking_number: string | null;
  carrier: string;
}): Promise<DhlSyncResult> {
  if (!shipment.tracking_number) {
    return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: "No tracking number" };
  }
  if (shipment.carrier !== "dhl") {
    return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: "Not a DHL shipment" };
  }

  try {
    const tn = encodeURIComponent(shipment.tracking_number.trim());
    // trackingView=all-checkpoints returns full event history
    // levelOfDetail=all   gives addresses + service area + every checkpoint
    const url = `${dhlBaseUrl()}/tracking?shipmentTrackingNumber=${tn}&trackingView=all-checkpoints&levelOfDetail=all`;

    const res = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: getDhlAuthHeader(),
        "Message-Reference": newMessageReference(),
        Accept: "application/json",
      },
    });

    const bodyText = await res.text();
    if (!res.ok) {
      const errMsg = `DHL API ${res.status}: ${bodyText.slice(0, 300)}`;
      await supabaseAdmin
        .from("shipments")
        .update({ last_tracked_at: new Date().toISOString(), last_tracking_error: errMsg })
        .eq("id", shipment.id);
      return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: errMsg };
    }

    const json = JSON.parse(bodyText);
    const trackedShipment = json?.shipments?.[0];
    if (!trackedShipment) {
      const msg = "No shipment data in DHL response";
      await supabaseAdmin
        .from("shipments")
        .update({ last_tracked_at: new Date().toISOString(), last_tracking_error: msg })
        .eq("id", shipment.id);
      return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: msg };
    }

    const events: Array<{
      date?: string;       // YYYY-MM-DD
      time?: string;       // HH:MM:SS
      typeCode?: string;
      description?: string;
      serviceArea?: Array<{ code?: string; description?: string }>;
      signedBy?: string;
    }> = trackedShipment.events || [];

    // Existing external_event_ids to dedupe
    const { data: existing } = await supabaseAdmin
      .from("shipment_events")
      .select("external_event_id")
      .eq("shipment_id", shipment.id)
      .not("external_event_id", "is", null);
    const seen = new Set((existing || []).map((e) => e.external_event_id as string));

    let latestStatus: ShipmentStatus | undefined;
    let latestOccurredAt = 0;
    let actualDelivery: string | null = null;
    const inserts: Array<{
      shipment_id: string;
      status: ShipmentStatus;
      location: string | null;
      description: string | null;
      occurred_at: string;
      source: "dhl_api";
      external_event_id: string;
    }> = [];

    for (const ev of events) {
      // DHL returns date + time in shipment-local timezone with no offset.
      // Treat as UTC — close enough for ordering and display.
      const dateStr = ev.date || new Date().toISOString().slice(0, 10);
      const timeStr = ev.time && ev.time.length >= 5 ? ev.time : "00:00:00";
      const occurred_at = new Date(`${dateStr}T${timeStr}Z`).toISOString();

      const status = mapDhlStatus(ev.typeCode, ev.description);
      const description = ev.description || null;
      const location = formatDhlLocation(ev.serviceArea, undefined);
      const ext = `dhl:${shipment.tracking_number}:${ev.date || ""}:${ev.time || ""}:${ev.typeCode || ""}`;
      if (seen.has(ext)) continue;

      inserts.push({
        shipment_id: shipment.id,
        status,
        location,
        description,
        occurred_at,
        source: "dhl_api",
        external_event_id: ext,
      });
      const ts = new Date(occurred_at).getTime();
      if (ts > latestOccurredAt) {
        latestOccurredAt = ts;
        latestStatus = status;
        if (status === "delivered") actualDelivery = occurred_at.slice(0, 10);
      }
    }

    if (inserts.length) {
      const { error: insErr } = await supabaseAdmin.from("shipment_events").insert(inserts);
      if (insErr) throw new Error(`Insert events failed: ${insErr.message}`);
    }

    // Fall back to status field on the shipment if no events drove a status
    if (!latestStatus && trackedShipment.status) {
      latestStatus = mapDhlStatus(
        trackedShipment.status?.statusCode,
        trackedShipment.status?.description || trackedShipment.status?.status,
      );
    }

    const update: Database["public"]["Tables"]["shipments"]["Update"] = {
      last_tracked_at: new Date().toISOString(),
      last_tracking_error: null,
      last_tracking_status:
        trackedShipment.status?.description ||
        trackedShipment.status?.status ||
        latestStatus ||
        null,
    };
    if (latestStatus) update.status = latestStatus;
    if (actualDelivery) update.actual_delivery = actualDelivery;

    await supabaseAdmin.from("shipments").update(update).eq("id", shipment.id);

    return {
      shipmentId: shipment.id,
      reference: shipment.reference,
      ok: true,
      newEvents: inserts.length,
      status: latestStatus,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await supabaseAdmin
      .from("shipments")
      .update({ last_tracked_at: new Date().toISOString(), last_tracking_error: msg })
      .eq("id", shipment.id);
    return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: msg };
  }
}

export async function syncAllActiveDhlShipments(): Promise<DhlSyncResult[]> {
  // Same window as UPS/FedEx: active + recently delivered (5 days), skip cancelled.
  const cutoff = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data, error } = await supabaseAdmin
    .from("shipments")
    .select("id, reference, tracking_number, carrier, status, actual_delivery")
    .eq("carrier", "dhl")
    .not("tracking_number", "is", null)
    .neq("status", "cancelled")
    .or(`status.neq.delivered,actual_delivery.gte.${cutoff}`)
    .limit(200);

  if (error) throw new Error(error.message);
  const results: DhlSyncResult[] = [];
  // Sequential to respect DHL rate limits (250/min prod, 50/min sandbox).
  for (const s of data || []) {
    results.push(
      await syncDhlShipment(s as { id: string; reference: string; tracking_number: string | null; carrier: string }),
    );
  }
  return results;
}
