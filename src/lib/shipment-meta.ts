import type { CSSProperties } from "react";
import type { Database } from "@/integrations/supabase/types";

// Carrier is now a free-form text referencing carriers.code (was an enum).
export type Carrier = string;
export type ShipmentMode = Database["public"]["Enums"]["shipment_mode"];
export type ShipmentStatus = Database["public"]["Enums"]["shipment_status"];
export type ShipmentDirection = "inbound" | "outbound";
export type EventSource = "manual" | "fedex_api" | "ups_api" | "dhl_api" | "purolator_api" | "system";

export const DIRECTION_LABEL: Record<ShipmentDirection, string> = {
  inbound: "Inbound",
  outbound: "Outbound",
};

export const DIRECTION_TONE: Record<ShipmentDirection, "info" | "warning"> = {
  inbound: "info",
  outbound: "warning",
};

export const DIRECTION_OPTIONS: [ShipmentDirection, string][] = [
  ["inbound", "Inbound"],
  ["outbound", "Outbound"],
];

export const SOURCE_LABEL: Record<EventSource, string> = {
  manual: "Manual",
  fedex_api: "FedEx API",
  ups_api: "UPS API",
  dhl_api: "DHL API",
  purolator_api: "Purolator API",
  system: "System",
};

export const SOURCE_TONE: Record<EventSource, "muted" | "info" | "warning" | "success" | "destructive"> = {
  manual: "muted",
  fedex_api: "info",
  ups_api: "info",
  dhl_api: "info",
  purolator_api: "info",
  system: "muted",
};

// Carriers whose tracking will be auto-synced via API (matches carriers.code).
export const API_TRACKED_CARRIERS: ReadonlySet<string> = new Set(["fedex", "ups", "dhl", "purolator"]);

// Compact "5 min ago" / "2 h ago" formatter for sync timestamps
export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  if (diff < 0) return "Just now";
  const min = Math.floor(diff / 60000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day} d ago`;
  return new Date(iso).toLocaleDateString();
}

// Fallback labels for the 5 default carriers (used when the catalog hasn't loaded yet
// or a code is unknown). The carriers table is the source of truth at runtime.
export const CARRIER_LABEL_FALLBACK: Record<string, string> = {
  fedex: "FedEx",
  ups: "UPS",
  dhl: "DHL Express",
  purolator: "Purolator",
  clasquin: "Clasquin",
  transport_bti: "Transport BTI",
  other: "Other",
};

export function carrierLabel(code: string | null | undefined, catalog?: Record<string, string>): string {
  if (!code) return "—";
  return catalog?.[code] ?? CARRIER_LABEL_FALLBACK[code] ?? code;
}

// Brand-tinted background/text for the carrier badge. Returns inline style
// for known carriers, or null to keep the default "muted" badge variant.
const CARRIER_BADGE_COLORS: Record<string, { bg: string; fg: string }> = {
  ups: { bg: "#5a3a1b", fg: "#ffffff" },           // UPS brown
  fedex: { bg: "#ff6600", fg: "#ffffff" },         // FedEx orange
  dhl: { bg: "#ffcc00", fg: "#1a1a1a" },           // DHL yellow
  purolator: { bg: "#e30613", fg: "#ffffff" },     // Purolator red
  transport_bti: { bg: "#0a2540", fg: "#ffffff" }, // BTI dark blue
};

export function carrierBadgeStyle(code: string | null | undefined): CSSProperties | undefined {
  if (!code) return undefined;
  const c = CARRIER_BADGE_COLORS[code];
  return c ? { backgroundColor: c.bg, color: c.fg, borderColor: "transparent" } : undefined;
}

export const MODE_LABEL: Record<ShipmentMode, string> = {
  courier: "Courier",
  ltl: "LTL",
  ftl: "FTL",
  air: "AIR",
  sea_fcl: "SEA (FCL)",
  sea_lcl: "SEA (LCL)",
};

export const MODE_DESCRIPTION: Record<ShipmentMode, string> = {
  courier: "Parcel / Express",
  ltl: "Less than truckload",
  ftl: "Full truckload",
  air: "Air freight",
  sea_fcl: "Sea — full container",
  sea_lcl: "Sea — less than container",
};

export const STATUS_LABEL: Record<ShipmentStatus, string> = {
  draft: "Draft",
  booked: "Booked",
  picked_up: "Picked up",
  in_transit: "In transit",
  customs: "Customs",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  exception: "Exception",
  cancelled: "Cancelled",
};

export const STATUS_TONE: Record<ShipmentStatus, "muted" | "info" | "warning" | "success" | "destructive"> = {
  draft: "muted",
  booked: "info",
  picked_up: "info",
  in_transit: "info",
  customs: "warning",
  out_for_delivery: "info",
  delivered: "success",
  exception: "destructive",
  cancelled: "muted",
};

export const MODE_OPTIONS = Object.entries(MODE_LABEL) as [ShipmentMode, string][];
export const STATUS_OPTIONS = Object.entries(STATUS_LABEL) as [ShipmentStatus, string][];
