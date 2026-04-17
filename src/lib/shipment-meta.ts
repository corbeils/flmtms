import type { Database } from "@/integrations/supabase/types";

export type Carrier = Database["public"]["Enums"]["carrier"];
export type ShipmentMode = Database["public"]["Enums"]["shipment_mode"];
export type ShipmentStatus = Database["public"]["Enums"]["shipment_status"];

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
  lcl: "LCL",
  fcl: "FCL",
};

export const MODE_DESCRIPTION: Record<ShipmentMode, string> = {
  courier: "Parcel / Express",
  ltl: "Less than truckload",
  ftl: "Full truckload",
  lcl: "Less than container",
  fcl: "Full container",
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
  clasquin: ["ltl", "ftl", "lcl", "fcl"],
  transport_bti: ["ltl", "ftl", "lcl", "fcl"],
  other: ["courier", "ltl", "ftl", "lcl", "fcl"],
};
