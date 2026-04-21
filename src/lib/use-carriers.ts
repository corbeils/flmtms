import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { ShipmentMode } from "./shipment-meta";
import { useUserRoles, useCarrierAccess } from "./use-is-admin";

export interface CarrierEntry {
  code: string;
  name: string;
  supported_modes: ShipmentMode[];
  is_default: boolean;
  archived_at: string | null;
  tracking_url_template: string | null;
}

/**
 * Loads the carrier catalog from the DB.
 * `includeArchived = false` (default) hides archived carriers — used in selection UIs.
 * Pass `true` to keep them, useful when displaying an existing shipment whose carrier
 * was archived after creation.
 *
 * The list is automatically restricted to carriers the current user has access to
 * (via `user_carrier_access`) when they have the `carrier` role or are carrier-only.
 * Admins, dispatchers and fives always see the full catalog (subject to includeArchived).
 */
export function useCarriers(includeArchived = false) {
  const [carriers, setCarriers] = useState<CarrierEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const { roles } = useUserRoles();
  const { carriers: accessibleCodes } = useCarrierAccess();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("carriers")
        .select("code, name, supported_modes, is_default, archived_at, tracking_url_template")
        .order("is_default", { ascending: false })
        .order("name", { ascending: true });
      if (cancelled) return;
      const all = (data ?? []) as CarrierEntry[];
      setCarriers(includeArchived ? all : all.filter((c) => !c.archived_at));
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [includeArchived]);

  // Restrict the visible list for users who only have access to specific carriers.
  // Admin / dispatcher / fives see everything; the 'carrier' role and carrier-only
  // users see only the carriers explicitly granted to them.
  const isPrivileged =
    roles.includes("admin") || roles.includes("dispatcher") || roles.includes("fives");
  const restrict = !isPrivileged && (roles.includes("carrier") || accessibleCodes.length > 0);

  const visibleCarriers = useMemo(() => {
    if (!restrict) return carriers;
    const allow = new Set(accessibleCodes);
    return carriers.filter((c) => allow.has(c.code));
  }, [carriers, restrict, accessibleCodes]);

  // labelMap and trackingUrlMap keep the FULL catalog so existing shipments
  // (potentially on a carrier the user can't pick anymore) still render properly.
  const labelMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const c of carriers) m[c.code] = c.name;
    return m;
  }, [carriers]);

  const trackingUrlMap = useMemo(() => {
    const m: Record<string, string | null> = {};
    for (const c of carriers) m[c.code] = c.tracking_url_template;
    return m;
  }, [carriers]);

  const options = useMemo(
    () => visibleCarriers.map((c) => [c.code, c.name] as [string, string]),
    [visibleCarriers],
  );

  return { carriers: visibleCarriers, options, labelMap, trackingUrlMap, loading };
}

/** Build a final tracking URL by substituting {tracking_number} into a template. */
export function buildTrackingUrl(
  template: string | null | undefined,
  trackingNumber: string | null | undefined,
): string | null {
  if (!template || !trackingNumber) return null;
  return template.replace(/\{tracking_number\}/gi, encodeURIComponent(trackingNumber));
}
