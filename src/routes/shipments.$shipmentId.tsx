import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Trash2, ExternalLink, MapPin, Package, Calendar, Truck, RefreshCw, Pencil } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { syncShipmentTracking } from "@/lib/ups.functions";
import { useIsAdmin, useUserRoles, useCarrierAccess } from "@/lib/use-is-admin";
import {
  carrierLabel, MODE_LABEL, MODE_DESCRIPTION, STATUS_LABEL, STATUS_TONE, STATUS_OPTIONS,
  SOURCE_LABEL, SOURCE_TONE, API_TRACKED_CARRIERS, formatRelativeTime,
  type Carrier, type ShipmentMode, type ShipmentStatus, type EventSource,
} from "@/lib/shipment-meta";
import { useCarriers, buildTrackingUrl } from "@/lib/use-carriers";

export const Route = createFileRoute("/shipments/$shipmentId")({
  component: ShipmentDetail,
  head: ({ params }) => ({ meta: [{ title: `Shipment ${params.shipmentId.slice(0, 8)} — FIVES LINÉ TMS` }] }),
});

interface Shipment {
  id: string;
  reference: string;
  customer_name: string | null;
  po_number: string | null;
  internal_order_ref: string | null;
  customer_contact: string | null;
  carrier: Carrier;
  mode: ShipmentMode;
  service_level: string | null;
  tracking_number: string | null;
  status: ShipmentStatus;
  origin_company: string | null;
  origin_address: string | null;
  origin_city: string | null;
  origin_postal_code: string | null;
  origin_country: string | null;
  destination_company: string | null;
  destination_address: string | null;
  destination_city: string | null;
  destination_postal_code: string | null;
  destination_country: string | null;
  ship_date: string | null;
  estimated_delivery: string | null;
  actual_delivery: string | null;
  weight_kg: number | null;
  package_count: number | null;
  pallet_count: number | null;
  incoterms: string | null;
  hs_code: string | null;
  cargo_description: string | null;
  notes: string | null;
  created_at: string;
  created_by: string;
  last_tracked_at: string | null;
  last_tracking_status: string | null;
  last_tracking_error: string | null;
}

interface Event {
  id: string;
  status: ShipmentStatus;
  location: string | null;
  description: string | null;
  occurred_at: string;
  source: EventSource;
}

function fallbackTrackingUrl(carrier: Carrier, tn: string | null) {
  if (!tn) return null;
  const t = encodeURIComponent(tn);
  switch (carrier) {
    case "fedex": return `https://www.fedex.com/fedextrack/?trknbr=${t}`;
    case "ups": return `https://www.ups.com/track?tracknum=${t}`;
    default: return null;
  }
}

function ShipmentDetail() {
  const { shipmentId } = Route.useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [eventLocation, setEventLocation] = useState("");
  const [eventDescription, setEventDescription] = useState("");
  const [eventStatus, setEventStatus] = useState<ShipmentStatus>("in_transit");
  const [savingEvent, setSavingEvent] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [notesDraft, setNotesDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const syncFn = useServerFn(syncShipmentTracking);
  const { isAdmin } = useIsAdmin();
  const { roles } = useUserRoles();
  const { carriers: accessibleCarriers } = useCarrierAccess();
  const { labelMap: carrierMap, trackingUrlMap } = useCarriers(true);
  const isDispatcher = roles.includes("dispatcher");
  const isFives = roles.includes("fives");
  const isCarrierUser = !!shipment && accessibleCarriers.includes(shipment.carrier);
  const canEdit =
    !!shipment &&
    !isFives &&
    (isAdmin ||
      isDispatcher ||
      isCarrierUser ||
      shipment.created_by === user?.id);
  const canDelete = !!shipment && (isAdmin || isDispatcher || isCarrierUser);
  const canChangeStatus = canEdit;

  async function load() {
    const [{ data: s }, { data: e }] = await Promise.all([
      supabase.from("shipments").select("*").eq("id", shipmentId).maybeSingle(),
      supabase.from("shipment_events").select("id, status, location, description, occurred_at, source").eq("shipment_id", shipmentId).order("occurred_at", { ascending: false }),
    ]);
    setShipment(s as Shipment | null);
    setEvents((e ?? []) as Event[]);
    setNotesDraft((s as Shipment | null)?.notes ?? "");
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shipmentId]);

  async function changeStatus(newStatus: ShipmentStatus) {
    if (!shipment) return;
    setUpdatingStatus(true);
    const { error } = await supabase.from("shipments").update({ status: newStatus }).eq("id", shipment.id);
    setUpdatingStatus(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Status updated");
    setShipment({ ...shipment, status: newStatus });
  }

  async function addEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !shipment) return;
    setSavingEvent(true);
    const { error } = await supabase.from("shipment_events").insert({
      shipment_id: shipment.id,
      status: eventStatus,
      location: eventLocation || null,
      description: eventDescription || null,
      created_by: user.id,
    });
    if (!error) {
      // Also bump the shipment status
      await supabase.from("shipments").update({ status: eventStatus }).eq("id", shipment.id);
    }
    setSavingEvent(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setEventLocation("");
    setEventDescription("");
    toast.success("Event added");
    load();
  }

  async function remove() {
    if (!shipment) return;
    if (!confirm("Delete this shipment? This cannot be undone.")) return;
    const { error } = await supabase.from("shipments").delete().eq("id", shipment.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Shipment deleted");
    navigate({ to: "/shipments" });
  }

  async function syncNow() {
    if (!shipment) return;
    setSyncing(true);
    try {
      const res = await syncFn({ data: { shipmentId: shipment.id } });
      if (res.ok) {
        toast.success(`Synced — ${res.newEvents} new event${res.newEvents === 1 ? "" : "s"}`);
        load();
      } else {
        toast.error(res.error || "Sync failed");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  async function saveNotes() {
    if (!shipment) return;
    setSavingNotes(true);
    const { error } = await supabase
      .from("shipments")
      .update({ notes: notesDraft || null })
      .eq("id", shipment.id);
    setSavingNotes(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Notes saved");
    setShipment({ ...shipment, notes: notesDraft || null });
  }

  if (loading) return <div className="p-12 text-center text-sm text-muted-foreground">Loading…</div>;
  if (!shipment) return (
    <div className="p-12 text-center">
      <p className="text-sm text-muted-foreground">Shipment not found.</p>
      <Button asChild variant="ghost" className="mt-4"><Link to="/shipments">Back to shipments</Link></Button>
    </div>
  );

  const trackUrl =
    buildTrackingUrl(trackingUrlMap[shipment.carrier], shipment.tracking_number) ??
    fallbackTrackingUrl(shipment.carrier, shipment.tracking_number);
  const apiTracked = API_TRACKED_CARRIERS.has(shipment.carrier) && !!shipment.tracking_number;
  // Hide manual Sync button for shipments delivered more than 5 days ago
  const deliveredDaysAgo = shipment.status === "delivered" && shipment.actual_delivery
    ? Math.floor((Date.now() - new Date(shipment.actual_delivery).getTime()) / (24 * 60 * 60 * 1000))
    : 0;
  const syncable = apiTracked && !(shipment.status === "delivered" && deliveredDaysAgo > 5);

  return (
    <div className="px-6 md:px-10 py-8 space-y-6 max-w-6xl mx-auto">
      <Button variant="ghost" size="sm" onClick={() => navigate({ to: "/shipments" })}>
        <ArrowLeft className="h-4 w-4 mr-2" />Back to shipments
      </Button>

      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-3xl font-semibold tracking-tight font-mono">{shipment.reference}</h1>
            <Badge variant={STATUS_TONE[shipment.status]}>{STATUS_LABEL[shipment.status]}</Badge>
            {apiTracked && <Badge variant="info">Auto-tracked</Badge>}
          </div>
          <p className="text-muted-foreground text-sm mt-1">
            {shipment.customer_name ?? "—"} {shipment.po_number && <>· PO {shipment.po_number}</>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {syncable && (
            <Button variant="outline" size="sm" onClick={syncNow} disabled={syncing}>
              <RefreshCw className={`h-4 w-4 mr-2 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing…" : "Sync now"}
            </Button>
          )}
          <Select value={shipment.status} onValueChange={(v) => changeStatus(v as ShipmentStatus)} disabled={updatingStatus || apiTracked || !canChangeStatus}>
            <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map(([v]) => <SelectItem key={v} value={v}>{STATUS_LABEL[v]}</SelectItem>)}
            </SelectContent>
          </Select>
          {canEdit && (
            <Button asChild variant="outline" size="sm">
              <Link to="/edit-shipment/$shipmentId" params={{ shipmentId: shipment.id }}>
                <Pencil className="h-4 w-4 mr-2" />Edit
              </Link>
            </Button>
          )}
          {canDelete && (
            <Button variant="ghost" size="icon" onClick={remove} className="text-destructive hover:text-destructive">
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Carrier strip */}
      <Card className="p-5 bg-primary text-primary-foreground">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
          <Stat icon={<Truck className="h-4 w-4 opacity-70" />} label="Carrier" value={carrierLabel(shipment.carrier, carrierMap)} />
          <Stat icon={<Package className="h-4 w-4 opacity-70" />} label="Mode" value={`${MODE_LABEL[shipment.mode]} · ${MODE_DESCRIPTION[shipment.mode]}`} />
          <div>
            <div className="text-xs opacity-70 uppercase tracking-wider mb-1">Tracking</div>
            {shipment.tracking_number ? (
              <div className="font-mono text-sm flex items-center gap-2">
                {shipment.tracking_number}
                {trackUrl && <a href={trackUrl} target="_blank" rel="noreferrer" className="opacity-70 hover:opacity-100"><ExternalLink className="h-3.5 w-3.5" /></a>}
              </div>
            ) : <div className="text-sm opacity-60">Not assigned</div>}
          </div>
          <Stat icon={<Calendar className="h-4 w-4 opacity-70" />} label="ETA" value={shipment.estimated_delivery ? new Date(shipment.estimated_delivery).toLocaleDateString() : "—"} />
          <div>
            <div className="text-xs opacity-70 uppercase tracking-wider mb-1">Last synced</div>
            {apiTracked ? (
              shipment.last_tracking_error ? (
                <div className="text-sm font-medium text-destructive-foreground" title={shipment.last_tracking_error}>Sync error</div>
              ) : (
                <div className="text-sm font-medium">{formatRelativeTime(shipment.last_tracked_at)}</div>
              )
            ) : (
              <div className="text-sm opacity-60">Manual</div>
            )}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card className="p-6">
            <h2 className="font-semibold tracking-tight mb-4 flex items-center gap-2"><MapPin className="h-4 w-4 text-accent" />Route</h2>
            <div className="grid md:grid-cols-2 gap-6">
              <Address title="Origin" company={shipment.origin_company} address={shipment.origin_address} city={shipment.origin_city} postal={shipment.origin_postal_code} country={shipment.origin_country} />
              <Address title="Destination" company={shipment.destination_company} address={shipment.destination_address} city={shipment.destination_city} postal={shipment.destination_postal_code} country={shipment.destination_country} />
            </div>
          </Card>

          <Card className="p-6">
            <h2 className="font-semibold tracking-tight mb-4">Cargo</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <Detail label="Weight" value={shipment.weight_kg ? `${shipment.weight_kg} kg` : "—"} />
              <Detail label="Packages" value={shipment.package_count?.toString() ?? "—"} />
              <Detail label="Pallets" value={shipment.pallet_count?.toString() ?? "—"} />
              <Detail label="Incoterms" value={shipment.incoterms ?? "—"} />
              <Detail label="HS code" value={shipment.hs_code ?? "—"} mono />
              <Detail label="Service" value={shipment.service_level ?? "—"} />
              <Detail label="Ship date" value={shipment.ship_date ? new Date(shipment.ship_date).toLocaleDateString() : "—"} />
              <Detail label="Delivered" value={shipment.actual_delivery ? new Date(shipment.actual_delivery).toLocaleDateString() : "—"} />
            </div>
            {shipment.cargo_description && (
              <div className="mt-4 pt-4 border-t">
                <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1">Description</div>
                <p className="text-sm">{shipment.cargo_description}</p>
              </div>
            )}
          </Card>

          <Card className="p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold tracking-tight">Notes</h2>
              {canEdit && notesDraft !== (shipment.notes ?? "") && (
                <Button size="sm" onClick={saveNotes} disabled={savingNotes}>
                  {savingNotes ? "Saving…" : "Save"}
                </Button>
              )}
            </div>
            {canEdit ? (
              <Textarea
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Write any internal notes about this shipment…"
                className="min-h-[120px] resize-y"
              />
            ) : shipment.notes ? (
              <p className="text-sm whitespace-pre-wrap">{shipment.notes}</p>
            ) : (
              <p className="text-sm text-muted-foreground italic">No notes.</p>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          {!apiTracked && canEdit && (
            <Card className="p-6">
              <h2 className="font-semibold tracking-tight mb-4">Add status update</h2>
              <form onSubmit={addEvent} className="space-y-3">
                <Select value={eventStatus} onValueChange={(v) => setEventStatus(v as ShipmentStatus)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map(([v]) => <SelectItem key={v} value={v}>{STATUS_LABEL[v]}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Input value={eventLocation} onChange={(e) => setEventLocation(e.target.value)} placeholder="Location (e.g. Memphis Hub)" />
                <Textarea rows={2} value={eventDescription} onChange={(e) => setEventDescription(e.target.value)} placeholder="Description (optional)" />
                <Button type="submit" disabled={savingEvent} className="w-full">{savingEvent ? "Saving…" : "Add update"}</Button>
              </form>
            </Card>
          )}

          <Card className="p-6">
            <h2 className="font-semibold tracking-tight mb-4">
              Timeline
              {apiTracked && <span className="ml-2 text-xs font-normal text-muted-foreground">Auto-synced from carrier</span>}
            </h2>
            {events.length === 0 ? (
              <p className="text-sm text-muted-foreground">{apiTracked ? "Awaiting first carrier sync." : "No events yet."}</p>
            ) : (
              <ol className="relative border-l border-border ml-2 space-y-4">
                {events.map((ev) => (
                  <li key={ev.id} className="ml-4">
                    <div className={`absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-${STATUS_TONE[ev.status] === "muted" ? "muted-foreground" : STATUS_TONE[ev.status]}`} />
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant={STATUS_TONE[ev.status]}>{STATUS_LABEL[ev.status]}</Badge>
                      <Badge variant={SOURCE_TONE[ev.source]} className="text-[10px]">{SOURCE_LABEL[ev.source]}</Badge>
                      <span className="text-xs text-muted-foreground">{new Date(ev.occurred_at).toLocaleString()}</span>
                    </div>
                    {ev.location && <div className="text-sm font-medium mt-1">{ev.location}</div>}
                    {ev.description && <div className="text-xs text-muted-foreground mt-0.5">{ev.description}</div>}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div>
      <div className="text-xs opacity-70 uppercase tracking-wider mb-1 flex items-center gap-1.5">{icon}{label}</div>
      <div className="text-sm font-medium">{value}</div>
    </div>
  );
}

function Address({ title, company, address, city, postal, country }: { title: string; company: string | null; address: string | null; city: string | null; postal: string | null; country: string | null }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">{title}</div>
      <div className="text-sm space-y-0.5">
        {company && <div className="font-medium">{company}</div>}
        {address && <div>{address}</div>}
        {(city || postal) && <div>{[postal, city].filter(Boolean).join(" ")}</div>}
        {country && <div className="text-muted-foreground">{country}</div>}
        {!company && !address && !city && !country && <div className="text-muted-foreground">—</div>}
      </div>
    </div>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1">{label}</div>
      <div className={`text-sm font-medium ${mono ? "font-mono" : ""}`}>{value}</div>
    </div>
  );
}
