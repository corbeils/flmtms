import type { Database } from "@/integrations/supabase/types";

export type Carrier = Database["public"]["Enums"]["carrier"];
export type ShipmentMode = Database["public"]["Enums"]["shipment_mode"];
export type ShipmentStatus = Database["public"]["Enums"]["shipment_status"];
export type ShipmentDirection = "inbound" | "outbound";
export type EventSource = "manual" | "fedex_api" | "ups_api" | "system";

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
  system: "System",
};

export const SOURCE_TONE: Record<EventSource, "muted" | "info" | "warning" | "success" | "destructive"> = {
  manual: "muted",
  fedex_api: "info",
  ups_api: "info",
  system: "muted",
};

// Carriers whose tracking will be auto-synced via API
export const API_TRACKED_CARRIERS: ReadonlySet<string> = new Set(["fedex", "ups", "fedex_freight"]);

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

export const CARRIER_LABEL: Record<Carrier, string> = {
  fedex: "FedEx",
  ups: "UPS",
  fedex_freight: "FedEx Freight",
  clasquin: "Clasquin",
  transport_bti: "Transport BTI",
  other: "Other",
};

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

// Maps status -> visual tone (used by Badge variant)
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

export const CARRIER_OPTIONS = Object.entries(CARRIER_LABEL) as [Carrier, string][];
export const MODE_OPTIONS = Object.entries(MODE_LABEL) as [ShipmentMode, string][];
export const STATUS_OPTIONS = Object.entries(STATUS_LABEL) as [ShipmentStatus, string][];

// Default carrier/mode pairings hint
export const CARRIER_MODES: Record<Carrier, ShipmentMode[]> = {
  fedex: ["courier"],
  ups: ["courier"],
  fedex_freight: ["ltl", "ftl"],
  clasquin: ["ltl", "ftl", "air", "sea_fcl", "sea_lcl"],
  transport_bti: ["ltl", "ftl", "air", "sea_fcl", "sea_lcl"],
  other: ["courier", "ltl", "ftl", "air", "sea_fcl", "sea_lcl"],
};
