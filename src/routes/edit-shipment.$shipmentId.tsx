import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useIsAdmin, useUserRoles, useCarrierAccess } from "@/lib/use-is-admin";
import { useAuth } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import {
  MODE_OPTIONS, STATUS_OPTIONS, DIRECTION_OPTIONS,
  MODE_LABEL, STATUS_LABEL, MODE_DESCRIPTION, DIRECTION_LABEL,
  type Carrier, type ShipmentMode, type ShipmentStatus, type ShipmentDirection,
} from "@/lib/shipment-meta";
import { useCarriers } from "@/lib/use-carriers";

export const Route = createFileRoute("/edit-shipment/$shipmentId")({
  component: EditShipment,
  head: ({ params }) => ({ meta: [{ title: `Edit ${params.shipmentId.slice(0, 8)} — FIVES LINÉ TMS` }] }),
});

const schema = z.object({
  reference: z.string().trim().min(1, "Reference required").max(64),
  customer_name: z.string().trim().max(120).optional(),
  po_number: z.string().trim().max(64).optional(),
  internal_order_ref: z.string().trim().max(64).optional(),
  customer_contact: z.string().trim().max(120).optional(),
  direction: z.enum(["inbound", "outbound"]),
  carrier: z.string().trim().min(1, "Carrier required").max(64),
  mode: z.enum(["courier", "ltl", "ftl", "air", "sea_fcl", "sea_lcl"]),
  service_level: z.string().trim().max(64).optional(),
  tracking_number: z.string().trim().max(64).optional(),
  status: z.enum(["draft", "booked", "picked_up", "in_transit", "customs", "out_for_delivery", "delivered", "exception", "cancelled"]),
  origin_company: z.string().trim().max(120).optional(),
  origin_address: z.string().trim().max(255).optional(),
  origin_city: z.string().trim().max(80).optional(),
  origin_postal_code: z.string().trim().max(20).optional(),
  origin_country: z.string().trim().max(80).optional(),
  destination_company: z.string().trim().max(120).optional(),
  destination_address: z.string().trim().max(255).optional(),
  destination_city: z.string().trim().max(80).optional(),
  destination_postal_code: z.string().trim().max(20).optional(),
  destination_country: z.string().trim().max(80).optional(),
  ship_date: z.string().optional(),
  estimated_delivery: z.string().optional(),
  actual_delivery: z.string().optional(),
  weight_kg: z.string().optional(),
  package_count: z.string().optional(),
  pallet_count: z.string().optional(),
  incoterms: z.string().trim().max(20).optional(),
  hs_code: z.string().trim().max(20).optional(),
  cargo_description: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(1000).optional(),
});

type FormState = Record<string, string> & { carrier: Carrier; mode: ShipmentMode; status: ShipmentStatus; direction: ShipmentDirection };

const empty: FormState = {
  reference: "",
  customer_name: "", po_number: "", internal_order_ref: "", customer_contact: "",
  direction: "outbound",
  carrier: "fedex", mode: "courier", service_level: "", tracking_number: "", status: "draft",
  origin_company: "", origin_address: "", origin_city: "", origin_postal_code: "", origin_country: "",
  destination_company: "", destination_address: "", destination_city: "", destination_postal_code: "", destination_country: "",
  ship_date: "", estimated_delivery: "", actual_delivery: "",
  weight_kg: "", package_count: "", pallet_count: "",
  incoterms: "", hs_code: "", cargo_description: "", notes: "",
};

function EditShipment() {
  const { shipmentId } = Route.useParams();
  const navigate = useNavigate();
  const { isAdmin, loading: roleLoading } = useIsAdmin();
  const { carriers: accessibleCarriers } = useCarrierAccess();
  const { user } = useAuth();
  const isBti = accessibleCarriers.includes("transport_bti");
  const { options: carrierOptions, labelMap: carrierMap } = useCarriers(true);
  const [form, setForm] = useState<FormState>(empty);
  const [showInLoadboard, setShowInLoadboard] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [denied, setDenied] = useState(false);

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  useEffect(() => {
    if (roleLoading) return;
    if (!shipmentId) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setDenied(false);
    (async () => {
      const { data, error } = await supabase.from("shipments").select("*").eq("id", shipmentId).maybeSingle();
      if (cancelled) return;
      if (error) {
        console.error("[edit shipment] load error", error, "id=", shipmentId);
        setNotFound(true);
        setLoading(false);
        return;
      }
      if (!data) {
        console.warn("[edit shipment] no row for id=", shipmentId);
        setNotFound(true);
        setLoading(false);
        return;
      }
      // Permission check
      const allowed =
        isAdmin ||
        (isBti && data.carrier === "transport_bti") ||
        data.created_by === user?.id;
      if (!allowed) {
        setDenied(true);
        setLoading(false);
        return;
      }
      setForm({
        reference: data.reference ?? "",
        customer_name: data.customer_name ?? "",
        po_number: data.po_number ?? "",
        internal_order_ref: data.internal_order_ref ?? "",
        customer_contact: data.customer_contact ?? "",
        carrier: data.carrier,
        direction: ((data as { direction?: ShipmentDirection }).direction ?? "outbound") as ShipmentDirection,
        mode: data.mode,
        service_level: data.service_level ?? "",
        tracking_number: data.tracking_number ?? "",
        status: data.status,
        origin_company: data.origin_company ?? "",
        origin_address: data.origin_address ?? "",
        origin_city: data.origin_city ?? "",
        origin_postal_code: data.origin_postal_code ?? "",
        origin_country: data.origin_country ?? "",
        destination_company: data.destination_company ?? "",
        destination_address: data.destination_address ?? "",
        destination_city: data.destination_city ?? "",
        destination_postal_code: data.destination_postal_code ?? "",
        destination_country: data.destination_country ?? "",
        ship_date: data.ship_date ?? "",
        estimated_delivery: data.estimated_delivery ?? "",
        actual_delivery: data.actual_delivery ?? "",
        weight_kg: data.weight_kg != null ? String(data.weight_kg) : "",
        package_count: data.package_count != null ? String(data.package_count) : "",
        pallet_count: data.pallet_count != null ? String(data.pallet_count) : "",
        incoterms: data.incoterms ?? "",
        hs_code: data.hs_code ?? "",
        cargo_description: data.cargo_description ?? "",
        notes: data.notes ?? "",
      });
      setShowInLoadboard(((data as { show_in_loadboard?: boolean }).show_in_loadboard ?? false) === true);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [shipmentId, isAdmin, isBti, roleLoading, user?.id]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setSaving(true);
    const d = parsed.data;
    const payload = {
      reference: d.reference,
      customer_name: d.customer_name || null,
      po_number: d.po_number || null,
      internal_order_ref: d.internal_order_ref || null,
      customer_contact: d.customer_contact || null,
      carrier: d.carrier,
      direction: d.direction,
      mode: d.mode,
      service_level: d.service_level || null,
      tracking_number: d.tracking_number || null,
      status: d.status,
      origin_company: d.origin_company || null,
      origin_address: d.origin_address || null,
      origin_city: d.origin_city || null,
      origin_postal_code: d.origin_postal_code || null,
      origin_country: d.origin_country || null,
      destination_company: d.destination_company || null,
      destination_address: d.destination_address || null,
      destination_city: d.destination_city || null,
      destination_postal_code: d.destination_postal_code || null,
      destination_country: d.destination_country || null,
      ship_date: d.ship_date || null,
      estimated_delivery: d.estimated_delivery || null,
      actual_delivery: d.actual_delivery || null,
      weight_kg: d.weight_kg ? Number(d.weight_kg) : null,
      package_count: d.package_count ? Number(d.package_count) : null,
      pallet_count: d.pallet_count ? Number(d.pallet_count) : null,
      incoterms: d.incoterms || null,
      hs_code: d.hs_code || null,
      cargo_description: d.cargo_description || null,
      notes: d.notes || null,
      show_in_loadboard: showInLoadboard,
    };
    const { error } = await supabase.from("shipments").update(payload as never).eq("id", shipmentId);
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Shipment updated");
    navigate({ to: "/shipments/$shipmentId", params: { shipmentId } });
  }

  if (roleLoading || loading) {
    return <div className="p-12 text-center text-sm text-muted-foreground">Loading…</div>;
  }

  if (denied) {
    return (
      <div className="p-12 max-w-md mx-auto text-center space-y-4">
        <ShieldAlert className="h-10 w-10 mx-auto text-destructive" />
        <h1 className="text-xl font-semibold">Access denied</h1>
        <p className="text-sm text-muted-foreground">You don't have permission to edit this shipment.</p>
        <Button asChild variant="outline"><Link to="/shipments/$shipmentId" params={{ shipmentId }}>Back to shipment</Link></Button>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="p-12 text-center">
        <p className="text-sm text-muted-foreground">Shipment not found.</p>
        <Button asChild variant="ghost" className="mt-4"><Link to="/shipments">Back to shipments</Link></Button>
      </div>
    );
  }

  return (
    <div className="px-6 md:px-10 py-8 max-w-4xl mx-auto">
      <Button variant="ghost" size="sm" onClick={() => navigate({ to: "/shipments/$shipmentId", params: { shipmentId } })} className="mb-4">
        <ArrowLeft className="h-4 w-4 mr-2" />Back to shipment
      </Button>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Edit shipment</h1>
          <p className="text-muted-foreground text-sm mt-1">Admin-only edit of all shipment fields.</p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="mt-8 space-y-6">
        <Section title="Identification" description="Reference and customer link">
          <Field label="Reference *" required>
            <Input value={form.reference} onChange={(e) => set("reference", e.target.value)} />
          </Field>
          <Field label="Customer name">
            <Input value={form.customer_name} onChange={(e) => set("customer_name", e.target.value)} />
          </Field>
          <Field label="PO number">
            <Input value={form.po_number} onChange={(e) => set("po_number", e.target.value)} />
          </Field>
          <Field label="Internal order ref">
            <Input value={form.internal_order_ref} onChange={(e) => set("internal_order_ref", e.target.value)} />
          </Field>
          <Field label="Customer contact" full>
            <Input value={form.customer_contact} onChange={(e) => set("customer_contact", e.target.value)} />
          </Field>
          <div className="sm:col-span-2 flex items-center gap-2 pt-2">
            <Checkbox
              id="show_in_loadboard"
              checked={showInLoadboard}
              onCheckedChange={(v) => setShowInLoadboard(v === true)}
            />
            <Label htmlFor="show_in_loadboard" className="cursor-pointer">
              Afficher dans le Loadboard
            </Label>
          </div>
        </Section>

        <Section title="Carrier & service" description="How the shipment moves">
          <Field label="Direction *">
            <Select value={form.direction} onValueChange={(v) => set("direction", v as ShipmentDirection)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {DIRECTION_OPTIONS.map(([v]) => <SelectItem key={v} value={v}>{DIRECTION_LABEL[v]}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Carrier *">
            <Select value={form.carrier} onValueChange={(v) => set("carrier", v as Carrier)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {carrierOptions.map(([v]) => <SelectItem key={v} value={v}>{carrierMap[v] ?? v}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Mode *">
            <Select value={form.mode} onValueChange={(v) => set("mode", v as ShipmentMode)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {MODE_OPTIONS.map(([v]) => (
                  <SelectItem key={v} value={v}>
                    <span className="font-medium">{MODE_LABEL[v]}</span>
                    <span className="text-muted-foreground ml-2 text-xs">{MODE_DESCRIPTION[v]}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Service level">
            <Input value={form.service_level} onChange={(e) => set("service_level", e.target.value)} />
          </Field>
          <Field label="Tracking number">
            <Input value={form.tracking_number} onChange={(e) => set("tracking_number", e.target.value)} className="font-mono" />
          </Field>
          <Field label="Status">
            <Select value={form.status} onValueChange={(v) => set("status", v as ShipmentStatus)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map(([v]) => <SelectItem key={v} value={v}>{STATUS_LABEL[v]}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        </Section>

        <Section title="Origin" description="Pickup location">
          <Field label="Company"><Input value={form.origin_company} onChange={(e) => set("origin_company", e.target.value)} /></Field>
          <Field label="Country"><Input value={form.origin_country} onChange={(e) => set("origin_country", e.target.value)} /></Field>
          <Field label="Address" full><Input value={form.origin_address} onChange={(e) => set("origin_address", e.target.value)} /></Field>
          <Field label="City"><Input value={form.origin_city} onChange={(e) => set("origin_city", e.target.value)} /></Field>
          <Field label="Postal code"><Input value={form.origin_postal_code} onChange={(e) => set("origin_postal_code", e.target.value)} /></Field>
        </Section>

        <Section title="Destination" description="Delivery location">
          <Field label="Company"><Input value={form.destination_company} onChange={(e) => set("destination_company", e.target.value)} /></Field>
          <Field label="Country"><Input value={form.destination_country} onChange={(e) => set("destination_country", e.target.value)} /></Field>
          <Field label="Address" full><Input value={form.destination_address} onChange={(e) => set("destination_address", e.target.value)} /></Field>
          <Field label="City"><Input value={form.destination_city} onChange={(e) => set("destination_city", e.target.value)} /></Field>
          <Field label="Postal code"><Input value={form.destination_postal_code} onChange={(e) => set("destination_postal_code", e.target.value)} /></Field>
        </Section>

        <Section title="Dates" description="Schedule">
          <Field label="Ship date"><Input type="date" value={form.ship_date} onChange={(e) => set("ship_date", e.target.value)} /></Field>
          <Field label="Estimated delivery"><Input type="date" value={form.estimated_delivery} onChange={(e) => set("estimated_delivery", e.target.value)} /></Field>
          <Field label="Actual delivery"><Input type="date" value={form.actual_delivery} onChange={(e) => set("actual_delivery", e.target.value)} /></Field>
        </Section>

        <Section title="Cargo" description="Weight, packages, customs">
          <Field label="Weight (kg)"><Input type="number" step="0.01" value={form.weight_kg} onChange={(e) => set("weight_kg", e.target.value)} /></Field>
          <Field label="Packages"><Input type="number" value={form.package_count} onChange={(e) => set("package_count", e.target.value)} /></Field>
          <Field label="Pallets"><Input type="number" value={form.pallet_count} onChange={(e) => set("pallet_count", e.target.value)} /></Field>
          <Field label="Incoterms"><Input value={form.incoterms} onChange={(e) => set("incoterms", e.target.value)} /></Field>
          <Field label="HS code"><Input value={form.hs_code} onChange={(e) => set("hs_code", e.target.value)} className="font-mono" /></Field>
          <Field label="Cargo description" full>
            <Textarea rows={2} value={form.cargo_description} onChange={(e) => set("cargo_description", e.target.value)} />
          </Field>
        </Section>

        <Section title="Notes" description="Internal information">
          <Field label="Notes" full>
            <Textarea rows={3} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
          </Field>
        </Section>

        <div className="flex justify-end gap-3 pt-4">
          <Button type="button" variant="ghost" onClick={() => navigate({ to: "/shipments/$shipmentId", params: { shipmentId } })}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button>
        </div>
      </form>
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card className="p-6">
      <div className="mb-5">
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{children}</div>
    </Card>
  );
}

function Field({ label, children, full, required }: { label: string; children: React.ReactNode; full?: boolean; required?: boolean }) {
  return (
    <div className={`space-y-1.5 ${full ? "sm:col-span-2" : ""}`}>
      <Label>{label}{required && <span className="text-destructive ml-0.5">*</span>}</Label>
      {children}
    </div>
  );
}
