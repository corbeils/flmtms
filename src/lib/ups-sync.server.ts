// Server-only UPS tracking sync helpers.
// Do NOT import from client code.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";

type ShipmentStatus = Database["public"]["Enums"]["shipment_status"];

const TOKEN_CACHE: { token: string | null; expiresAt: number } = { token: null, expiresAt: 0 };

function upsBaseUrl() {
  const env = (process.env.UPS_ENVIRONMENT || "production").toLowerCase();
  return env.startsWith("test") || env.startsWith("sandbox") || env === "cie"
    ? "https://wwwcie.ups.com"
    : "https://onlinetools.ups.com";
}

async function getUpsToken(): Promise<string> {
  const now = Date.now();
  if (TOKEN_CACHE.token && TOKEN_CACHE.expiresAt > now + 60_000) return TOKEN_CACHE.token;

  const id = process.env.UPS_CLIENT_ID;
  const secret = process.env.UPS_CLIENT_SECRET;
  if (!id || !secret) throw new Error("UPS_CLIENT_ID / UPS_CLIENT_SECRET not configured");

  const res = await fetch(`${upsBaseUrl()}/security/v1/oauth/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${id}:${secret}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) throw new Error(`UPS OAuth failed: ${res.status} ${await res.text()}`);
  const json = (await res.json()) as { access_token: string; expires_in: string | number };
  const ttl = Number(json.expires_in) || 3600;
  TOKEN_CACHE.token = json.access_token;
  TOKEN_CACHE.expiresAt = now + ttl * 1000;
  return json.access_token;
}

// Map UPS package status type/code to our enum.
// UPS packageStatus.type is one of: I (in transit), D (delivered), M (manifest/billing), X (exception), P (pickup), O (out for delivery), RS (returned)
function mapUpsStatus(type: string | undefined, code: string | undefined, description: string | undefined): ShipmentStatus {
  const t = (type || "").toUpperCase();
  const d = (description || "").toLowerCase();
  if (t === "D" || d.includes("delivered")) return "delivered";
  if (t === "O" || d.includes("out for delivery")) return "out_for_delivery";
  if (t === "X" || d.includes("exception")) return "exception";
  if (t === "P" || d.includes("pickup") || d.includes("picked up")) return "picked_up";
  if (t === "M" || d.includes("billing") || d.includes("label created") || d.includes("order processed")) return "booked";
  if (d.includes("customs") || d.includes("clearance")) return "customs";
  if (t === "I") return "in_transit";
  if (code) {
    // numeric codes: 011 delivered, 005 in transit, etc — fall back to in_transit
    if (code === "011") return "delivered";
  }
  return "in_transit";
}

function formatLocation(addr: { city?: string; stateProvince?: string; countryCode?: string; country?: string } | undefined): string | null {
  if (!addr) return null;
  const parts = [addr.city, addr.stateProvince, addr.countryCode || addr.country].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

function parseUpsDateTime(date: string | undefined, time: string | undefined): string {
  // UPS gives date as YYYYMMDD and time as HHMMSS (24h)
  if (!date || date.length !== 8) return new Date().toISOString();
  const y = date.slice(0, 4), m = date.slice(4, 6), d = date.slice(6, 8);
  const hh = time && time.length >= 6 ? time.slice(0, 2) : "00";
  const mm = time && time.length >= 6 ? time.slice(2, 4) : "00";
  const ss = time && time.length >= 6 ? time.slice(4, 6) : "00";
  // Treat as UTC — UPS doesn't return offset; close enough for ordering
  return new Date(`${y}-${m}-${d}T${hh}:${mm}:${ss}Z`).toISOString();
}

export interface SyncResult {
  shipmentId: string;
  reference: string;
  ok: boolean;
  newEvents: number;
  status?: ShipmentStatus;
  error?: string;
}

export async function syncUpsShipment(shipment: {
  id: string;
  reference: string;
  tracking_number: string | null;
  carrier: string;
}): Promise<SyncResult> {
  if (!shipment.tracking_number) {
    return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: "No tracking number" };
  }
  if (shipment.carrier !== "ups") {
    return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: "Not a UPS shipment" };
  }

  try {
    const token = await getUpsToken();
    const tn = encodeURIComponent(shipment.tracking_number);
    const txnId = `tms-${shipment.id.slice(0, 8)}-${Date.now()}`;
    const res = await fetch(`${upsBaseUrl()}/api/track/v1/details/${tn}?locale=en_US&returnSignature=false`, {
      headers: {
        Authorization: `Bearer ${token}`,
        transId: txnId,
        transactionSrc: "FivesLineTMS",
        Accept: "application/json",
      },
    });

    const bodyText = await res.text();
    if (!res.ok) {
      const errMsg = `UPS API ${res.status}: ${bodyText.slice(0, 300)}`;
      await supabaseAdmin
        .from("shipments")
        .update({ last_tracked_at: new Date().toISOString(), last_tracking_error: errMsg })
        .eq("id", shipment.id);
      return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: errMsg };
    }

    const json = JSON.parse(bodyText);
    const trackResponse = json?.trackResponse?.shipment?.[0];
    const pkg = trackResponse?.package?.[0];
    if (!pkg) {
      const msg = "No package data in UPS response";
      await supabaseAdmin
        .from("shipments")
        .update({ last_tracked_at: new Date().toISOString(), last_tracking_error: msg })
        .eq("id", shipment.id);
      return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: msg };
    }

    const activities: Array<{
      status?: { type?: string; code?: string; description?: string };
      date?: string;
      time?: string;
      location?: { address?: { city?: string; stateProvince?: string; countryCode?: string; country?: string } };
    }> = pkg.activity || [];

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
      source: "ups_api";
      external_event_id: string;
    }> = [];

    for (const act of activities) {
      const occurred_at = parseUpsDateTime(act.date, act.time);
      const status = mapUpsStatus(act.status?.type, act.status?.code, act.status?.description);
      const description = act.status?.description || null;
      const location = formatLocation(act.location?.address);
      const ext = `ups:${shipment.tracking_number}:${act.date || ""}:${act.time || ""}:${act.status?.code || ""}`;
      if (seen.has(ext)) continue;
      inserts.push({
        shipment_id: shipment.id,
        status,
        location,
        description,
        occurred_at,
        source: "ups_api",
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

    // Always also derive latest from currentStatus if no activities
    if (!latestStatus && pkg.currentStatus) {
      latestStatus = mapUpsStatus(pkg.currentStatus.type, pkg.currentStatus.code, pkg.currentStatus.description);
    }

    const update: Database["public"]["Tables"]["shipments"]["Update"] = {
      last_tracked_at: new Date().toISOString(),
      last_tracking_error: null,
      last_tracking_status: pkg.currentStatus?.description || latestStatus || null,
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

export async function syncAllActiveUpsShipments(): Promise<SyncResult[]> {
  // Include active shipments + recently delivered (within 5 days) for final tracking updates.
  // Skip cancelled and shipments delivered more than 5 days ago to save API quota.
  const cutoff = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data, error } = await supabaseAdmin
    .from("shipments")
    .select("id, reference, tracking_number, carrier, status, actual_delivery")
    .eq("carrier", "ups")
    .not("tracking_number", "is", null)
    .neq("status", "cancelled")
    .or(`status.neq.delivered,actual_delivery.gte.${cutoff}`)
    .limit(200);

  if (error) throw new Error(error.message);
  const results: SyncResult[] = [];
  // Sequential to be polite to UPS rate limits
  for (const s of data || []) {
    results.push(await syncUpsShipment(s as { id: string; reference: string; tracking_number: string | null; carrier: string }));
  }
  return results;
}
