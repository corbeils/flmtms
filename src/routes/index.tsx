import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowRight, Package, Truck, AlertTriangle, CheckCircle2, Plus, Newspaper } from "lucide-react";
import { carrierLabel, carrierBadgeStyle, MODE_LABEL, STATUS_LABEL, STATUS_TONE, type ShipmentStatus, type Carrier, type ShipmentMode } from "@/lib/shipment-meta";
import { useCarriers } from "@/lib/use-carriers";
import { useIsAdmin } from "@/lib/use-is-admin";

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

interface LatestNews {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  cover_image_url: string | null;
  published_at: string | null;
  created_at: string;
}

function Dashboard() {
  const [shipments, setShipments] = useState<ShipmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [latestNews, setLatestNews] = useState<LatestNews | null>(null);
  const { labelMap: carrierMap } = useCarriers(true);
  const { isAdmin } = useIsAdmin();

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [shipRes, newsRes] = await Promise.all([
        supabase
          .from("shipments")
          .select("id, reference, customer_name, carrier, mode, status, origin_city, destination_city, ship_date, estimated_delivery, created_at")
          .order("created_at", { ascending: false })
          .limit(100),
        supabase.rpc("get_latest_news"),
      ]);
      if (mounted) {
        setShipments(shipRes.data ?? []);
        const newsRow = Array.isArray(newsRes.data) && newsRes.data.length > 0 ? (newsRes.data[0] as LatestNews) : null;
        setLatestNews(newsRow);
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
        <Button asChild>
          <Link to="/shipments/new"><Plus className="h-4 w-4 mr-2" />New shipment</Link>
        </Button>
      </header>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Total shipments" value={total} icon={<Package className="h-4 w-4" />} tone="primary" />
        <KpiCard label="In transit" value={inTransit} icon={<Truck className="h-4 w-4" />} tone="info" />
        <KpiCard label="Delivered" value={delivered} icon={<CheckCircle2 className="h-4 w-4" />} tone="success" />
        <KpiCard label="Exceptions" value={exceptions} icon={<AlertTriangle className="h-4 w-4" />} tone="destructive" />
      </div>

      {latestNews && (() => {
        const cardInner = (
          <Card className="p-0 overflow-hidden transition-shadow hover:shadow-md">
            <div className="grid md:grid-cols-[260px_1fr]">
              {latestNews.cover_image_url ? (
                <div className="aspect-[16/9] md:aspect-auto bg-muted overflow-hidden">
                  <img src={latestNews.cover_image_url} alt={latestNews.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                </div>
              ) : (
                <div className="hidden md:flex items-center justify-center bg-primary-soft text-primary">
                  <Newspaper className="h-10 w-10" />
                </div>
              )}
              <div className="p-5 md:p-6 flex flex-col justify-center gap-2">
                <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
                  <Newspaper className="h-3 w-3" />
                  <span>Latest news</span>
                  <span>·</span>
                  <span>{new Date(latestNews.published_at ?? latestNews.created_at).toLocaleDateString()}</span>
                </div>
                <h2 className="text-xl font-semibold tracking-tight group-hover:text-primary transition-colors">{latestNews.title}</h2>
                {latestNews.excerpt && <p className="text-sm text-muted-foreground line-clamp-2">{latestNews.excerpt}</p>}
                {isAdmin && (
                  <div className="text-xs text-primary font-medium inline-flex items-center pt-1">
                    Read more <ArrowRight className="h-3 w-3 ml-1" />
                  </div>
                )}
              </div>
            </div>
          </Card>
        );
        return isAdmin ? (
          <Link to="/news/$slug" params={{ slug: latestNews.slug }} className="block group">{cardInner}</Link>
        ) : (
          <div className="block group">{cardInner}</div>
        );
      })()}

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
      <p className="text-sm text-muted-foreground mt-1">Create your first shipment to start tracking.</p>
      <Button asChild className="mt-4">
        <Link to="/shipments/new"><Plus className="h-4 w-4 mr-2" />New shipment</Link>
      </Button>
    </div>
  );
}
