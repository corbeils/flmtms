import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useIsCarrierOnly } from "@/lib/use-is-admin";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import {
  MODE_OPTIONS, STATUS_OPTIONS, DIRECTION_OPTIONS,
  MODE_LABEL, STATUS_LABEL, MODE_DESCRIPTION, DIRECTION_LABEL,
  type Carrier, type ShipmentMode, type ShipmentStatus, type ShipmentDirection,
} from "@/lib/shipment-meta";
import { useCarriers } from "@/lib/use-carriers";

export const Route = createFileRoute("/shipments/new")({
  component: NewShipment,
  validateSearch: (s: Record<string, unknown>) => ({
    loadboard: s.loadboard === 1 || s.loadboard === "1" ? 1 : undefined,
    date: typeof s.date === "string" ? s.date : undefined,
  }),
  head: () => ({ meta: [{ title: "New shipment — FIVES LINÉ TMS" }] }),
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
  weight_kg: z.string().optional(),
  package_count: z.string().optional(),
  pallet_count: z.string().optional(),
  incoterms: z.string().trim().max(20).optional(),
  hs_code: z.string().trim().max(20).optional(),
  cargo_description: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(1000).optional(),
});

type FormState = Record<string, string> & { carrier: Carrier; mode: ShipmentMode; status: ShipmentStatus; direction: ShipmentDirection };

const initial: FormState = {
  reference: "",
  customer_name: "", po_number: "", internal_order_ref: "", customer_contact: "",
  direction: "outbound",
  carrier: "fedex", mode: "courier", service_level: "", tracking_number: "", status: "draft",
  origin_company: "", origin_address: "", origin_city: "", origin_postal_code: "", origin_country: "",
  destination_company: "", destination_address: "", destination_city: "", destination_postal_code: "", destination_country: "",
  ship_date: "", estimated_delivery: "",
  weight_kg: "", package_count: "", pallet_count: "",
  incoterms: "", hs_code: "", cargo_description: "", notes: "",
};

function NewShipment() {
  const { user } = useAuth();
  const { isCarrierOnly, carriers: accessibleCarriers } = useIsCarrierOnly();
  const { options: carrierOptions, labelMap: carrierMap } = useCarriers();
  const navigate = useNavigate();
  const search = useSearch({ from: "/shipments/new" });
  const fromLoadboard = search.loadboard === 1;
  const [form, setForm] = useState<FormState>(() => ({
    ...initial,
    ship_date: search.date ?? "",
  }));
  const [showInLoadboard, setShowInLoadboard] = useState<boolean>(fromLoadboard);
  const [saving, setSaving] = useState(false);

  // Auto-set carrier for carrier-only users (use their first accessible carrier)
  useEffect(() => {
    if (isCarrierOnly && accessibleCarriers.length > 0) {
      setForm((f) =>
        accessibleCarriers.includes(f.carrier) ? f : { ...f, carrier: accessibleCarriers[0] as Carrier },
      );
    }
  }, [isCarrierOnly, accessibleCarriers]);

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setSaving(true);
    const d = parsed.data;
    const payload = {
      created_by: user.id,
      reference: d.reference,
      customer_name: d.customer_name || null,
      po_number: d.po_number || null,
      internal_order_ref: d.internal_order_ref || null,
      customer_contact: d.customer_contact || null,
      direction: d.direction,
      carrier: d.carrier,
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
      weight_kg: d.weight_kg ? Number(d.weight_kg) : null,
      package_count: d.package_count ? Number(d.package_count) : null,
      pallet_count: d.pallet_count ? Number(d.pallet_count) : null,
      incoterms: d.incoterms || null,
      hs_code: d.hs_code || null,
      cargo_description: d.cargo_description || null,
      notes: d.notes || null,
      show_in_loadboard: showInLoadboard,
    };
    const { data, error } = await supabase.from("shipments").insert(payload as never).select("id").single();
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Shipment created");
    navigate({ to: "/shipments/$shipmentId", params: { shipmentId: data.id } });
  }

  return (
    <div className="px-6 md:px-10 py-8 max-w-4xl mx-auto">
      <Button variant="ghost" size="sm" onClick={() => navigate({ to: "/shipments" })} className="mb-4">
        <ArrowLeft className="h-4 w-4 mr-2" />Back to shipments
      </Button>
      <h1 className="text-3xl font-semibold tracking-tight">New shipment</h1>
      <p className="text-muted-foreground text-sm mt-1">Fill in the details below. You can update them later.</p>

      <form onSubmit={onSubmit} className="mt-8 space-y-6">
        <Section title="Identification" description="Reference and customer link">
          <Field label="Reference *" required>
            <Input value={form.reference} onChange={(e) => set("reference", e.target.value)} placeholder="SHP-2025-0001" />
          </Field>
          <Field label="Customer name">
            <Input value={form.customer_name} onChange={(e) => set("customer_name", e.target.value)} placeholder="Acme Corp" />
          </Field>
          <Field label="PO number">
            <Input value={form.po_number} onChange={(e) => set("po_number", e.target.value)} placeholder="PO-12345" />
          </Field>
          <Field label="Internal order ref">
            <Input value={form.internal_order_ref} onChange={(e) => set("internal_order_ref", e.target.value)} />
          </Field>
          <Field label="Customer contact" full>
            <Input value={form.customer_contact} onChange={(e) => set("customer_contact", e.target.value)} placeholder="name@customer.com" />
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
            <Select
              value={form.carrier}
              onValueChange={(v) => set("carrier", v as Carrier)}
              disabled={isCarrierOnly && accessibleCarriers.length <= 1}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {(isCarrierOnly
                  ? carrierOptions.filter(([v]) => accessibleCarriers.includes(v))
                  : carrierOptions
                ).map(([v]) => <SelectItem key={v} value={v}>{carrierMap[v] ?? v}</SelectItem>)}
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
            <Input value={form.service_level} onChange={(e) => set("service_level", e.target.value)} placeholder="Priority Overnight" />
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
        </Section>

        <Section title="Cargo" description="Weight, packages, customs">
          <Field label="Weight (kg)"><Input type="number" step="0.01" value={form.weight_kg} onChange={(e) => set("weight_kg", e.target.value)} /></Field>
          <Field label="Packages"><Input type="number" value={form.package_count} onChange={(e) => set("package_count", e.target.value)} /></Field>
          <Field label="Pallets"><Input type="number" value={form.pallet_count} onChange={(e) => set("pallet_count", e.target.value)} /></Field>
          <Field label="Incoterms"><Input value={form.incoterms} onChange={(e) => set("incoterms", e.target.value)} placeholder="DAP, EXW…" /></Field>
          <Field label="HS code"><Input value={form.hs_code} onChange={(e) => set("hs_code", e.target.value)} className="font-mono" /></Field>
          <Field label="Cargo description" full>
            <Textarea rows={2} value={form.cargo_description} onChange={(e) => set("cargo_description", e.target.value)} />
          </Field>
        </Section>

        <Section title="Notes" description="Internal information">
          <Field label="Notes" full>
            <Textarea rows={3} value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Any internal note…" />
          </Field>
        </Section>

        <div className="flex justify-end gap-3 pt-4">
          <Button type="button" variant="ghost" onClick={() => navigate({ to: "/shipments" })}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? "Creating…" : "Create shipment"}</Button>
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
