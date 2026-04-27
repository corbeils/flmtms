// Server-only Purolator E-Ship tracking sync helpers (Tracking Web Service v2).
// Do NOT import from client code.
//
// Purolator uses SOAP/XML with WS-Security UsernameToken auth.
// We construct the SOAP envelope manually and parse the XML response with
// regex/targeted extraction (no SOAP library available in the Worker runtime).
//
// Required secrets:
//   PUROLATOR_KEY              — API username (looks like a UUID)
//   PUROLATOR_PASSWORD         — API password
//   PUROLATOR_ACCOUNT_NUMBER   — 10-digit Purolator account (e.g. 9000005790)
//   PUROLATOR_ENVIRONMENT      — "sandbox" (default) or "production"
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";

type ShipmentStatus = Database["public"]["Enums"]["shipment_status"];

function purolatorBaseUrl(): string {
  const env = (process.env.PUROLATOR_ENVIRONMENT || "sandbox").toLowerCase();
  // Tracking Web Service v2 endpoints
  return env.startsWith("prod")
    ? "https://webservices.purolator.com/PWS/V2/Tracking/TrackingService.asmx"
    : "https://devwebservices.purolator.com/PWS/V2/Tracking/TrackingService.asmx";
}

function getCreds() {
  const key = process.env.PUROLATOR_KEY;
  const password = process.env.PUROLATOR_PASSWORD;
  const account = process.env.PUROLATOR_ACCOUNT_NUMBER;
  if (!key || !password || !account) {
    throw new Error(
      "PUROLATOR_KEY / PUROLATOR_PASSWORD / PUROLATOR_ACCOUNT_NUMBER not configured",
    );
  }
  return { key, password, account };
}

// Escape XML special characters in user-provided values
function xmlEscape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// Build the SOAP envelope for TrackPackagesByPin
// Reference: https://eshiponline.purolator.com/SilverStream/Pages/PWS_TrackingV2.aspx
function buildTrackByPinEnvelope(pin: string): string {
  const { key, password, account } = getCreds();
  return `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"
               xmlns:v2="http://purolator.com/pws/datatypes/v2">
  <soap:Header>
    <wsse:Security soap:mustUnderstand="1"
                   xmlns:wsse="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd">
      <wsse:UsernameToken>
        <wsse:Username>${xmlEscape(key)}</wsse:Username>
        <wsse:Password Type="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordText">${xmlEscape(password)}</wsse:Password>
      </wsse:UsernameToken>
    </wsse:Security>
    <v2:RequestContext>
      <v2:Version>2.1</v2:Version>
      <v2:Language>en</v2:Language>
      <v2:GroupID>xxx</v2:GroupID>
      <v2:RequestReference>Track-${Date.now()}</v2:RequestReference>
      <v2:UserToken>${xmlEscape(account)}</v2:UserToken>
    </v2:RequestContext>
  </soap:Header>
  <soap:Body>
    <v2:TrackPackagesByPinRequest>
      <v2:PINs>
        <v2:PIN>
          <v2:Value>${xmlEscape(pin)}</v2:Value>
        </v2:PIN>
      </v2:PINs>
    </v2:TrackPackagesByPinRequest>
  </soap:Body>
</soap:Envelope>`;
}

// Extract all <TrackingInformation>...</TrackingInformation> blocks
// (each block contains scan history for one PIN).
function extractScans(xml: string): Array<{
  scanType?: string;
  description?: string;
  date?: string;
  time?: string;
  location?: string;
}> {
  const scans: Array<{ scanType?: string; description?: string; date?: string; time?: string; location?: string }> = [];
  // Each scan event is wrapped in <Scan>...</Scan>
  const scanRe = /<Scan>([\s\S]*?)<\/Scan>/g;
  let m: RegExpExecArray | null;
  while ((m = scanRe.exec(xml))) {
    const block = m[1];
    scans.push({
      scanType: pick(block, "ScanType"),
      description: pick(block, "Description"),
      date: pick(block, "ScanDate"),
      time: pick(block, "ScanTime"),
      location: pick(block, "Depot") || pick(block, "Location") || pick(block, "Terminal"),
    });
  }
  return scans;
}

function pick(xml: string, tag: string): string | undefined {
  // Match <Tag>value</Tag> or <ns:Tag>value</ns:Tag>
  const re = new RegExp(`<(?:[a-zA-Z0-9]+:)?${tag}>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9]+:)?${tag}>`);
  const m = xml.match(re);
  return m ? decodeXml(m[1].trim()) : undefined;
}

function decodeXml(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractError(xml: string): string | null {
  const errBlock = xml.match(/<Error>([\s\S]*?)<\/Error>/);
  if (!errBlock) return null;
  const code = pick(errBlock[1], "Code") || "";
  const desc = pick(errBlock[1], "Description") || "";
  return [code, desc].filter(Boolean).join(": ") || null;
}

// Map Purolator scan types to internal status.
// Common Purolator scan types: PIK (pickup), DEL (delivered), OFD (out for delivery),
// EXC (exception), OND (on dock), IMP (import), EXP (export), CCH (customs cleared)
function mapPurolatorStatus(scanType: string | undefined, description: string | undefined): ShipmentStatus {
  const t = (scanType || "").toUpperCase();
  const d = (description || "").toLowerCase();
  if (t === "DEL" || d.includes("delivered")) return "delivered";
  if (t === "OFD" || d.includes("out for delivery")) return "out_for_delivery";
  if (t === "PIK" || d.includes("picked up") || d.includes("pickup")) return "picked_up";
  if (t === "CCH" || d.includes("customs") || d.includes("clearance")) return "customs";
  if (t === "EXC" || d.includes("exception") || d.includes("undelivered") || d.includes("delay") || d.includes("hold")) {
    return "exception";
  }
  if (
    t === "OND" || t === "IMP" || t === "EXP" || t === "ARR" || t === "DEP" ||
    d.includes("in transit") || d.includes("arrived") || d.includes("departed") || d.includes("on dock")
  ) {
    return "in_transit";
  }
  return "in_transit";
}

export interface PurolatorSyncResult {
  shipmentId: string;
  reference: string;
  ok: boolean;
  newEvents: number;
  status?: ShipmentStatus;
  error?: string;
}

export async function syncPurolatorShipment(shipment: {
  id: string;
  reference: string;
  tracking_number: string | null;
  carrier: string;
}): Promise<PurolatorSyncResult> {
  if (!shipment.tracking_number) {
    return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: "No tracking number" };
  }
  if (shipment.carrier !== "purolator") {
    return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: "Not a Purolator shipment" };
  }

  try {
    const pin = shipment.tracking_number.trim().replace(/\s+/g, "");
    const envelope = buildTrackByPinEnvelope(pin);

    const res = await fetch(purolatorBaseUrl(), {
      method: "POST",
      headers: {
        "Content-Type": "text/xml; charset=utf-8",
        SOAPAction: "http://purolator.com/pws/service/v2/TrackPackagesByPin",
      },
      body: envelope,
    });

    const bodyText = await res.text();
    if (!res.ok) {
      const errMsg = `Purolator API ${res.status}: ${bodyText.slice(0, 300)}`;
      await supabaseAdmin
        .from("shipments")
        .update({ last_tracked_at: new Date().toISOString(), last_tracking_error: errMsg })
        .eq("id", shipment.id);
      return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: errMsg };
    }

    // Check for SOAP-level errors first
    const apiErr = extractError(bodyText);
    if (apiErr) {
      await supabaseAdmin
        .from("shipments")
        .update({ last_tracked_at: new Date().toISOString(), last_tracking_error: apiErr })
        .eq("id", shipment.id);
      return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: apiErr };
    }

    const scans = extractScans(bodyText);
    if (scans.length === 0) {
      const msg = "No tracking scans returned by Purolator";
      await supabaseAdmin
        .from("shipments")
        .update({ last_tracked_at: new Date().toISOString(), last_tracking_error: msg })
        .eq("id", shipment.id);
      return { shipmentId: shipment.id, reference: shipment.reference, ok: false, newEvents: 0, error: msg };
    }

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
    let latestDescription: string | null = null;
    const inserts: Array<{
      shipment_id: string;
      status: ShipmentStatus;
      location: string | null;
      description: string | null;
      occurred_at: string;
      source: "purolator_api";
      external_event_id: string;
    }> = [];

    for (const ev of scans) {
      // Purolator returns date as YYYY-MM-DD and time as HH:MM:SS (local Eastern).
      // Treat as UTC — close enough for ordering and display.
      const dateStr = ev.date && /^\d{4}-\d{2}-\d{2}$/.test(ev.date)
        ? ev.date
        : new Date().toISOString().slice(0, 10);
      const rawTime = ev.time || "00:00:00";
      const timeStr = /^\d{2}:\d{2}/.test(rawTime) ? (rawTime.length === 5 ? `${rawTime}:00` : rawTime) : "00:00:00";
      const occurred_at = new Date(`${dateStr}T${timeStr}Z`).toISOString();

      const status = mapPurolatorStatus(ev.scanType, ev.description);
      const description = ev.description || null;
      const location = ev.location || null;
      const ext = `purolator:${pin}:${dateStr}:${timeStr}:${ev.scanType || ""}`;
      if (seen.has(ext)) continue;

      inserts.push({
        shipment_id: shipment.id,
        status,
        location,
        description,
        occurred_at,
        source: "purolator_api",
        external_event_id: ext,
      });
      const ts = new Date(occurred_at).getTime();
      if (ts > latestOccurredAt) {
        latestOccurredAt = ts;
        latestStatus = status;
        latestDescription = description;
        if (status === "delivered") actualDelivery = occurred_at.slice(0, 10);
      }
    }

    if (inserts.length) {
      const { error: insErr } = await supabaseAdmin.from("shipment_events").insert(inserts);
      if (insErr) throw new Error(`Insert events failed: ${insErr.message}`);
    }

    const update: Database["public"]["Tables"]["shipments"]["Update"] = {
      last_tracked_at: new Date().toISOString(),
      last_tracking_error: null,
      last_tracking_status: latestDescription || latestStatus || null,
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

export async function syncAllActivePurolatorShipments(): Promise<PurolatorSyncResult[]> {
  // Skip entirely if credentials are missing — avoids noisy errors before
  // the user has configured Purolator API keys.
  if (!process.env.PUROLATOR_KEY || !process.env.PUROLATOR_PASSWORD || !process.env.PUROLATOR_ACCOUNT_NUMBER) {
    return [];
  }

  // Same window as UPS/FedEx/DHL: active + recently delivered (5 days), skip cancelled.
  const cutoff = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data, error } = await supabaseAdmin
    .from("shipments")
    .select("id, reference, tracking_number, carrier, status, actual_delivery")
    .eq("carrier", "purolator")
    .not("tracking_number", "is", null)
    .neq("status", "cancelled")
    .or(`status.neq.delivered,actual_delivery.gte.${cutoff}`)
    .limit(200);

  if (error) throw new Error(error.message);
  const results: PurolatorSyncResult[] = [];
  // Sequential to respect Purolator rate limits.
  for (const s of data || []) {
    results.push(
      await syncPurolatorShipment(s as { id: string; reference: string; tracking_number: string | null; carrier: string }),
    );
  }
  return results;
}
