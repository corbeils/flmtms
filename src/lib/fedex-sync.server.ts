// Server-only FedEx tracking sync helpers.
// Do NOT import from client code.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";

type ShipmentStatus = Database["public"]["Enums"]["shipment_status"];

const TOKEN_CACHE: { token: string | null; expiresAt: number } = { token: null, expiresAt: 0 };

function fedexBaseUrl() {
  const env = (process.env.FEDEX_ENVIRONMENT || "production").toLowerCase();
  return env.startsWith("sandbox") || env.startsWith("test")
    ? "https://apis-sandbox.fedex.com"
    : "https://apis.fedex.com";
}

async function getFedexToken(): Promise<string> {
  const now = Date.now();
  if (TOKEN_CACHE.token && TOKEN_CACHE.expiresAt > now + 60_000) return TOKEN_CACHE.token;

  const id = process.env.FEDEX_CLIENT_ID;
  const secret = process.env.FEDEX_CLIENT_SECRET;
  if (!id || !secret) throw new Error("FEDEX_CLIENT_ID / FEDEX_CLIENT_SECRET not configured");

  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: id,
    client_secret: secret,
  }).toString();

  const res = await fetch(`${fedexBaseUrl()}/oauth/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body,
  });
  if (!res.ok) throw new Error(`FedEx OAuth failed: ${res.status} ${await res.text()}`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  const ttl = Number(json.expires_in) || 3600;
  TOKEN_CACHE.token = json.access_token;
  TOKEN_CACHE.expiresAt = now + ttl * 1000;
  return json.access_token;
}

// FedEx scanEvents have an eventType (e.g. "PU","OC","IT","DL","OD","DE","CA","HL")
// and a derivedStatusCode on the latest tracking summary.
function mapFedexStatus(eventType: string | undefined, description: string | undefined): ShipmentStatus {
  const t = (eventType || "").toUpperCase();
  const d = (description || "").toLowerCase();
  if (t === "DL" || d.includes("delivered")) return "delivered";
  if (t === "OD" || d.includes("out for delivery")) return "out_for_delivery";
  if (t === "DE" || t === "CA" || d.includes("exception") || d.includes("delay")) return "exception";
  if (t === "PU" || d.includes("picked up") || d.includes("pickup")) return "picked_up";
  if (t === "OC" || d.includes("label") || d.includes("shipment information sent") || d.includes("order")) return "booked";
  if (d.includes("customs") || d.includes("clearance")) return "customs";
  if (t === "HL" || d.includes("hold")) return "exception";
  if (t === "IT" || t === "AR" || t === "DP" || d.includes("in transit") || d.includes("arrived") || d.includes("departed")) return "in_transit";
  return "in_transit";
}

function formatFedexLocation(loc: {
  city?: string;
  stateOrProvinceCode?: string;
  countryCode?: string;
  countryName?: string;
} | undefined): string | null {
  if (!loc) return null;
  const parts = [loc.city, loc.stateOrProvinceCode, loc.countryCode || loc.countryName].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

export interface FedexSyncResult {
  shipmentId: string;
  reference: string;
  ok: boolean;
  newEvents: number;
  status?: ShipmentStatus;
  error?: string;
}

export async function syncFedexShipment(shipment: {
  id: string;
  reference: string;
  tracking_number: string | null;
  carrier: string;
}): Promise<FedexSyncResult> {
  if (!shipment.tracking_number) {
    return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: "No tracking number" };
  }
  if (shipment.carrier !== "fedex") {
    return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: "Not a FedEx shipment" };
  }

  try {
    const token = await getFedexToken();
    // Do NOT hardcode carrierCode — FedEx auto-detects the service (Express,
    // Ground, Freight, International) from the tracking number when omitted.
    // Forcing "FDXE" makes Ground/Freight numbers return "not found".
    const payload = {
      includeDetailedScans: true,
      trackingInfo: [
        {
          trackingNumberInfo: {
            trackingNumber: shipment.tracking_number.trim(),
          },
        },
      ],
    };

    const res = await fetch(`${fedexBaseUrl()}/track/v1/trackingnumbers`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "X-locale": "en_US",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    });

    const bodyText = await res.text();
    if (!res.ok) {
      const errMsg = `FedEx API ${res.status}: ${bodyText.slice(0, 300)}`;
      await supabaseAdmin
        .from("shipments")
        .update({ last_tracked_at: new Date().toISOString(), last_tracking_error: errMsg })
        .eq("id", shipment.id);
      return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: errMsg };
    }

    const json = JSON.parse(bodyText);
    const completeResult = json?.output?.completeTrackResults?.[0];
    const trackResult = completeResult?.trackResults?.[0];
    if (!trackResult) {
      const msg = "No tracking data in FedEx response";
      await supabaseAdmin
        .from("shipments")
        .update({ last_tracked_at: new Date().toISOString(), last_tracking_error: msg })
        .eq("id", shipment.id);
      return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: msg };
    }

    // Surface FedEx-side errors (e.g. "Tracking number not found")
    const fxErrors = trackResult?.error;
    if (fxErrors?.code) {
      const errMsg = `FedEx: ${fxErrors.message || fxErrors.code}`;
      await supabaseAdmin
        .from("shipments")
        .update({ last_tracked_at: new Date().toISOString(), last_tracking_error: errMsg })
        .eq("id", shipment.id);
      return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: errMsg };
    }

    const scanEvents: Array<{
      date?: string;
      eventType?: string;
      eventDescription?: string;
      scanLocation?: { city?: string; stateOrProvinceCode?: string; countryCode?: string; countryName?: string };
    }> = trackResult.scanEvents || [];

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
      source: "fedex_api";
      external_event_id: string;
    }> = [];

    for (const ev of scanEvents) {
      const occurred_at = ev.date ? new Date(ev.date).toISOString() : new Date().toISOString();
      const status = mapFedexStatus(ev.eventType, ev.eventDescription);
      const description = ev.eventDescription || null;
      const location = formatFedexLocation(ev.scanLocation);
      const ext = `fedex:${shipment.tracking_number}:${ev.date || ""}:${ev.eventType || ""}`;
      if (seen.has(ext)) continue;
      inserts.push({
        shipment_id: shipment.id,
        status,
        location,
        description,
        occurred_at,
        source: "fedex_api",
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

    // Fall back to the latestStatusDetail if no scan events drove a status
    const latestDetail = trackResult.latestStatusDetail;
    if (!latestStatus && latestDetail) {
      latestStatus = mapFedexStatus(latestDetail.code, latestDetail.description);
    }

    const update: Database["public"]["Tables"]["shipments"]["Update"] = {
      last_tracked_at: new Date().toISOString(),
      last_tracking_error: null,
      last_tracking_status: latestDetail?.description || latestStatus || null,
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

export async function syncAllActiveFedexShipments(): Promise<FedexSyncResult[]> {
  // Include active shipments + recently delivered (within 5 days) for final tracking updates.
  // Skip cancelled and shipments delivered more than 5 days ago to save API quota.
  const cutoff = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data, error } = await supabaseAdmin
    .from("shipments")
    .select("id, reference, tracking_number, carrier, status, actual_delivery")
    .eq("carrier", "fedex")
    .not("tracking_number", "is", null)
    .neq("status", "cancelled")
    .or(`status.neq.delivered,actual_delivery.gte.${cutoff}`)
    .limit(200);

  if (error) throw new Error(error.message);
  const results: FedexSyncResult[] = [];
  for (const s of data || []) {
    results.push(await syncFedexShipment(s as { id: string; reference: string; tracking_number: string | null; carrier: string }));
  }
  return results;
}