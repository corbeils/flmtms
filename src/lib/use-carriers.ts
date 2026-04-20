import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { ShipmentMode } from "./shipment-meta";

export interface CarrierEntry {
  code: string;
  name: string;
  supported_modes: ShipmentMode[];
  is_default: boolean;
  archived_at: string | null;
}

/**
 * Loads the carrier catalog from the DB.
 * `includeArchived = false` (default) hides archived carriers — used in selection UIs.
 * Pass `true` to keep them, useful when displaying an existing shipment whose carrier
 * was archived after creation.
 */
export function useCarriers(includeArchived = false) {
  const [carriers, setCarriers] = useState<CarrierEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("carriers")
        .select("code, name, supported_modes, is_default, archived_at")
        .order("is_default", { ascending: false })
        .order("name", { ascending: true });
      if (cancelled) return;
      const all = (data ?? []) as CarrierEntry[];
      setCarriers(includeArchived ? all : all.filter((c) => !c.archived_at));
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [includeArchived]);

  const labelMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const c of carriers) m[c.code] = c.name;
    return m;
  }, [carriers]);

  const options = useMemo(() => carriers.map((c) => [c.code, c.name] as [string, string]), [carriers]);

  return { carriers, options, labelMap, loading };
}
