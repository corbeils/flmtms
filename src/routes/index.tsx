import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowRight, Package, Truck, AlertTriangle, CheckCircle2, Plus } from "lucide-react";
import { carrierLabel, carrierBadgeStyle, MODE_LABEL, STATUS_LABEL, STATUS_TONE, type ShipmentStatus, type Carrier, type ShipmentMode } from "@/lib/shipment-meta";
import { useCarriers } from "@/lib/use-carriers";
import { useIsFives } from "@/lib/use-is-admin";

export const Route = createFileRoute("/")({
  component: Dashboard,
  head: () => ({ meta: [{ title: "Dashboard — FIVES LINÉ TMS" }] }),
});

interface ShipmentRow {
  id: string;
  reference: string;
  customer_name: string | null;
  carrier: Carrier;
  mode: ShipmentMode;
  status: ShipmentStatus;
  origin_city: string | null;
  destination_city: string | null;
  ship_date: string | null;
  estimated_delivery: string | null;
  created_at: string;
}

function Dashboard() {
  const [shipments, setShipments] = useState<ShipmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const { labelMap: carrierMap } = useCarriers(true);
  const { isFives, loading: fivesLoading } = useIsFives();

  useEffect(() => {
    let mounted = true;
    (async () => {
      const shipRes = await supabase
        .from("shipments")
        .select("id, reference, customer_name, carrier, mode, status, origin_city, destination_city, ship_date, estimated_delivery, created_at")
        .order("created_at", { ascending: false })
        .limit(100);
      if (mounted) {
        setShipments(shipRes.data ?? []);
        setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const total = shipments.length;
  const inTransit = shipments.filter((s) => ["picked_up", "in_transit", "out_for_delivery", "customs"].includes(s.status)).length;
  const delivered = shipments.filter((s) => s.status === "delivered").length;
  const exceptions = shipments.filter((s) => s.status === "exception").length;
  const active = shipments.filter((s) => s.status !== "delivered" && s.status !== "cancelled");

  return (
    <div className="px-6 md:px-10 py-8 space-y-8 max-w-[1400px] mx-auto">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Operations dashboard</h1>
          <p className="text-muted-foreground text-sm mt-1">Live view of all your shipments across carriers and modes.</p>
        </div>
        {!fivesLoading && !isFives && (
          <Button asChild>
            <Link to="/shipments/new"><Plus className="h-4 w-4 mr-2" />New shipment</Link>
          </Button>
        )}
      </header>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Total shipments" value={total} icon={<Package className="h-4 w-4" />} tone="primary" />
        <KpiCard label="In transit" value={inTransit} icon={<Truck className="h-4 w-4" />} tone="info" />
        <KpiCard label="Delivered" value={delivered} icon={<CheckCircle2 className="h-4 w-4" />} tone="success" />
        <KpiCard label="Exceptions" value={exceptions} icon={<AlertTriangle className="h-4 w-4" />} tone="destructive" />
      </div>

      <Card className="p-6 md:p-8 bg-primary-soft/40 border-primary/10">
        <h2 className="text-xl font-semibold tracking-tight">Welcome to FIVES LINÉ TMS</h2>
        <div className="mt-3 space-y-3 text-sm text-muted-foreground leading-relaxed">
          <p>
            We are pleased to introduce our new Transport Management System, designed to streamline our logistics operations and enhance supply chain visibility. This platform serves as your central hub for real-time tracking of all our active shipment.
          </p>
          <p>
            Our goal is to empower our teams with better data and more efficient workflows. Thank you for being part of this digital transformation.
          </p>
        </div>
      </Card>

      <Card className="p-0 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Active shipments</h2>
            <p className="text-xs text-muted-foreground">All shipments not yet delivered ({active.length})</p>
          </div>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/shipments">All shipments <ArrowRight className="h-4 w-4 ml-1" /></Link>
          </Button>
        </div>
        {loading ? (
          <div className="p-12 text-center text-sm text-muted-foreground">Loading…</div>
        ) : active.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="divide-y max-h-[600px] overflow-y-auto">
            {active.map((s) => (
              <Link key={s.id} to="/shipments/$shipmentId" params={{ shipmentId: s.id }} className="block hover:bg-muted/40 transition-colors">
                <div className="px-6 py-4 grid grid-cols-12 gap-3 items-center">
                  <div className="col-span-12 md:col-span-3">
                    <div className="font-mono text-sm font-medium">{s.reference}</div>
                    <div className="text-xs text-muted-foreground truncate">{s.customer_name ?? "—"}</div>
                  </div>
                  <div className="col-span-6 md:col-span-3 text-sm">
                    <div className="text-foreground truncate">{s.origin_city ?? "—"} → {s.destination_city ?? "—"}</div>
                    <div className="text-xs text-muted-foreground">{s.ship_date ? new Date(s.ship_date).toLocaleDateString() : "No date"}</div>
                  </div>
                  <div className="col-span-3 md:col-span-2 text-xs">
                    <Badge variant="muted" style={carrierBadgeStyle(s.carrier)}>{carrierLabel(s.carrier, carrierMap)}</Badge>
                    <div className="text-muted-foreground mt-1">{MODE_LABEL[s.mode]}</div>
                  </div>
                  <div className="col-span-3 md:col-span-4 flex justify-end">
                    <Badge variant={STATUS_TONE[s.status]}>{STATUS_LABEL[s.status]}</Badge>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function KpiCard({ label, value, icon, tone }: { label: string; value: number; icon: React.ReactNode; tone: "primary" | "info" | "success" | "destructive" }) {
  const toneClass = {
    primary: "bg-primary-soft text-primary",
    info: "bg-info/15 text-info",
    success: "bg-success/15 text-success",
    destructive: "bg-destructive/15 text-destructive",
  }[tone];
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</span>
        <div className={`flex h-8 w-8 items-center justify-center rounded-md ${toneClass}`}>{icon}</div>
      </div>
      <div className="mt-3 text-3xl font-semibold tracking-tight font-display">{value}</div>
    </Card>
  );
}

function EmptyState() {
  return (
    <div className="px-6 py-16 text-center">
      <div className="mx-auto h-12 w-12 rounded-full bg-primary-soft text-primary flex items-center justify-center">
        <Package className="h-6 w-6" />
      </div>
      <h3 className="mt-4 font-semibold">No shipments yet</h3>
      <p className="text-sm text-muted-foreground mt-1">Shipments will appear here once created.</p>
    </div>
  );
}
