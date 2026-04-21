import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Search, RefreshCw } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { syncAllUpsTracking } from "@/lib/ups.functions";
import { toast } from "sonner";
import { useIsAdmin, useIsFives, useUserRoles } from "@/lib/use-is-admin";
import {
  carrierLabel, carrierBadgeStyle, MODE_LABEL, STATUS_LABEL, STATUS_TONE,
  MODE_OPTIONS, STATUS_OPTIONS,
  DIRECTION_LABEL, DIRECTION_TONE, DIRECTION_OPTIONS,
  API_TRACKED_CARRIERS, formatRelativeTime,
  type Carrier, type ShipmentMode, type ShipmentStatus, type ShipmentDirection,
} from "@/lib/shipment-meta";
import { useCarriers } from "@/lib/use-carriers";
import { ArrowDownUp } from "lucide-react";

export const Route = createFileRoute("/shipments/")({
  component: ShipmentsList,
  head: () => ({ meta: [{ title: "Shipments — FIVES LINÉ TMS" }] }),
});

interface Row {
  id: string;
  reference: string;
  customer_name: string | null;
  po_number: string | null;
  tracking_number: string | null;
  carrier: Carrier;
  mode: ShipmentMode;
  status: ShipmentStatus;
  direction: ShipmentDirection;
  origin_city: string | null;
  destination_city: string | null;
  ship_date: string | null;
  estimated_delivery: string | null;
  last_tracked_at: string | null;
  last_tracking_error: string | null;
}

function ShipmentsList() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [carrier, setCarrier] = useState<string>("all");
  const [mode, setMode] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const [direction, setDirection] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"none" | "direction" | "carrier">("none");
  const [refreshing, setRefreshing] = useState(false);
  const refreshAll = useServerFn(syncAllUpsTracking);
  const { isAdmin } = useIsAdmin();
  const { isFives, loading: fivesLoading } = useIsFives();
  const { roles } = useUserRoles();
  const { options: carrierOptions, labelMap: carrierMap } = useCarriers();
  const isDispatcher = roles.includes("dispatcher");
  const canSeeAllCarriers = isAdmin || isDispatcher;
  const visibleCarrierOptions = useMemo(
    () => (canSeeAllCarriers ? carrierOptions : carrierOptions.filter(([v]) => v === "transport_bti")),
    [canSeeAllCarriers, carrierOptions],
  );

  async function reload() {
    const { data } = await supabase
      .from("shipments")
      .select("id, reference, customer_name, po_number, tracking_number, carrier, mode, status, direction, origin_city, destination_city, ship_date, estimated_delivery, last_tracked_at, last_tracking_error")
      .order("created_at", { ascending: false });
    setRows((data ?? []) as Row[]);
  }

  useEffect(() => {
    let mounted = true;
    (async () => {
      await reload();
      if (mounted) setLoading(false);
    })();
    return () => { mounted = false; };
  }, []);

  async function handleSyncAll() {
    setRefreshing(true);
    try {
      const res = await refreshAll({ data: undefined });
      toast.success(`Synced ${res.ok}/${res.total} shipments — ${res.newEvents} new event${res.newEvents === 1 ? "" : "s"}`);
      if (res.failed > 0) toast.warning(`${res.failed} failed to sync`);
      await reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Sync failed");
    } finally {
      setRefreshing(false);
    }
  }

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    const out = rows.filter((r) => {
      if (carrier !== "all" && r.carrier !== carrier) return false;
      if (mode !== "all" && r.mode !== mode) return false;
      if (status !== "all" && r.status !== status) return false;
      if (direction !== "all" && r.direction !== direction) return false;
      if (!term) return true;
      return (
        r.reference.toLowerCase().includes(term) ||
        r.customer_name?.toLowerCase().includes(term) ||
        r.po_number?.toLowerCase().includes(term) ||
        r.tracking_number?.toLowerCase().includes(term) ||
        r.origin_city?.toLowerCase().includes(term) ||
        r.destination_city?.toLowerCase().includes(term)
      );
    });
    if (sortBy === "direction") {
      return [...out].sort((a, b) => a.direction.localeCompare(b.direction));
    }
    if (sortBy === "carrier") {
      return [...out].sort((a, b) =>
        carrierLabel(a.carrier, carrierMap).localeCompare(carrierLabel(b.carrier, carrierMap))
      );
    }
    return out;
  }, [rows, q, carrier, mode, status, direction, sortBy]);

  return (
    <div className="px-6 md:px-10 py-8 space-y-6 max-w-[1400px] mx-auto">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Shipments</h1>
          <p className="text-muted-foreground text-sm mt-1">{rows.length} total · {filtered.length} shown</p>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Button variant="outline" onClick={handleSyncAll} disabled={refreshing} title="Refresh every UPS + FedEx shipment now">
              <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "Syncing…" : "Sync all"}
            </Button>
          )}
          {!fivesLoading && !isFives && (
            <Button asChild>
              <Link to="/shipments/new"><Plus className="h-4 w-4 mr-2" />New shipment</Link>
            </Button>
          )}
        </div>
      </header>

      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-12 lg:col-span-4 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ref, PO, tracking, city…" className="pl-9" />
          </div>
          <FilterSelect value={direction} onChange={setDirection} options={DIRECTION_OPTIONS} labels={DIRECTION_LABEL} placeholder="All directions" />
          <FilterSelect value={carrier} onChange={setCarrier} options={visibleCarrierOptions} labels={carrierMap} placeholder="All carriers" />
          <FilterSelect value={mode} onChange={setMode} options={MODE_OPTIONS} labels={MODE_LABEL} placeholder="All modes" />
          <FilterSelect value={status} onChange={setStatus} options={STATUS_OPTIONS} labels={STATUS_LABEL} placeholder="All statuses" />
        </div>
      </Card>

      <Card className="p-0 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-muted-foreground">Loading…</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-muted-foreground">No shipments match your filters.</p>
          </div>
        ) : (
          <>
            <div className="hidden lg:grid grid-cols-12 px-6 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground border-b bg-muted/40">
              <div className="col-span-1">
                <button
                  type="button"
                  onClick={() => setSortBy((s) => (s === "direction" ? "none" : "direction"))}
                  className={`inline-flex items-center gap-1 hover:text-foreground transition-colors ${sortBy === "direction" ? "text-foreground" : ""}`}
                  title="Sort by direction"
                >
                  Dir <ArrowDownUp className="h-3 w-3" />
                </button>
              </div>
              <div className="col-span-2">Reference</div>
              <div className="col-span-2">Customer / PO</div>
              <div className="col-span-2">
                <button
                  type="button"
                  onClick={() => setSortBy((s) => (s === "carrier" ? "none" : "carrier"))}
                  className={`inline-flex items-center gap-1 hover:text-foreground transition-colors ${sortBy === "carrier" ? "text-foreground" : ""}`}
                  title="Sort by carrier"
                >
                  Carrier · Mode <ArrowDownUp className="h-3 w-3" />
                </button>
              </div>
              <div className="col-span-2">Route</div>
              <div className="col-span-1">Dates</div>
              <div className="col-span-1">Synced</div>
              <div className="col-span-1 text-right">Status</div>
            </div>
            <div className="divide-y">
              {filtered.map((r) => {
                const apiTracked = API_TRACKED_CARRIERS.has(r.carrier) && !!r.tracking_number;
                return (
                  <Link key={r.id} to="/shipments/$shipmentId" params={{ shipmentId: r.id }} className="block hover:bg-muted/40 transition-colors">
                    <div className="px-6 py-4 grid grid-cols-12 gap-3 items-center text-sm">
                      <div className="col-span-12 lg:col-span-1">
                        <Badge variant={DIRECTION_TONE[r.direction]}>{DIRECTION_LABEL[r.direction]}</Badge>
                      </div>
                      <div className="col-span-12 lg:col-span-2">
                        <div className="font-mono font-medium">{r.reference}</div>
                        {r.tracking_number && <div className="text-xs text-muted-foreground font-mono truncate">{r.tracking_number}</div>}
                      </div>
                      <div className="col-span-6 lg:col-span-2">
                        <div className="truncate">{r.customer_name ?? "—"}</div>
                        <div className="text-xs text-muted-foreground truncate">{r.po_number ? `PO ${r.po_number}` : ""}</div>
                      </div>
                      <div className="col-span-6 lg:col-span-2">
                        <Badge variant="muted" style={carrierBadgeStyle(r.carrier)}>{carrierLabel(r.carrier, carrierMap)}</Badge>
                        <div className="text-xs text-muted-foreground mt-1">{MODE_LABEL[r.mode]}</div>
                      </div>
                      <div className="col-span-6 lg:col-span-2 truncate">
                        {r.origin_city ?? "—"} → {r.destination_city ?? "—"}
                      </div>
                      <div className="col-span-3 lg:col-span-1 text-xs text-muted-foreground">
                        <div>Ship: {r.ship_date ? new Date(r.ship_date).toLocaleDateString() : "—"}</div>
                        <div>ETA: {r.estimated_delivery ? new Date(r.estimated_delivery).toLocaleDateString() : "—"}</div>
                      </div>
                      <div className="col-span-6 lg:col-span-1">
                        {apiTracked ? (
                          r.last_tracking_error ? (
                            <Badge variant="destructive" title={r.last_tracking_error}>Sync error</Badge>
                          ) : r.last_tracked_at ? (
                            <div>
                              <Badge variant="info">Auto</Badge>
                              <div className="text-xs text-muted-foreground mt-1">{formatRelativeTime(r.last_tracked_at)}</div>
                            </div>
                          ) : (
                            <Badge variant="muted">Pending</Badge>
                          )
                        ) : (
                          <Badge variant="muted">Manual</Badge>
                        )}
                      </div>
                      <div className="col-span-3 lg:col-span-1 flex lg:justify-end">
                        <Badge variant={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

function FilterSelect<T extends string>({
  value, onChange, options, labels, placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  options: [T, string][];
  labels: Record<T, string>;
  placeholder: string;
}) {
  return (
    <div className="md:col-span-2">
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger><SelectValue placeholder={placeholder} /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{placeholder}</SelectItem>
          {options.map(([v]) => (
            <SelectItem key={v} value={v}>{labels[v]}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
