import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useIsAdmin } from "@/lib/use-is-admin";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Plus, Archive, ArchiveRestore, Trash2, Lock, Pencil, Users, X } from "lucide-react";
import { toast } from "sonner";
import { MODE_LABEL, MODE_OPTIONS, type ShipmentMode } from "@/lib/shipment-meta";
import { listUsers, listCarrierUsers, addCarrierAccess, removeCarrierAccess } from "@/lib/admin-server";

export const Route = createFileRoute("/carriers")({
  component: CarriersPage,
  head: () => ({ meta: [{ title: "Carriers — FIVES LINÉ TMS" }] }),
});

interface CarrierRow {
  id: string;
  code: string;
  name: string;
  supported_modes: ShipmentMode[];
  is_default: boolean;
  archived_at: string | null;
  created_at: string;
  tracking_url_template: string | null;
}

function CarriersPage() {
  const { isAdmin, loading: roleLoading } = useIsAdmin();
  const [rows, setRows] = useState<CarrierRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<CarrierRow | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  async function reload() {
    const { data, error } = await supabase
      .from("carriers")
      .select("id, code, name, supported_modes, is_default, archived_at, created_at, tracking_url_template")
      .order("is_default", { ascending: false })
      .order("name", { ascending: true });
    if (error) {
      toast.error(error.message);
      return;
    }
    setRows((data ?? []) as CarrierRow[]);
  }

  useEffect(() => {
    (async () => {
      await reload();
      setLoading(false);
    })();
  }, []);

  if (roleLoading || loading) {
    return <div className="p-12 text-center text-sm text-muted-foreground">Loading…</div>;
  }

  if (!isAdmin) {
    return (
      <div className="px-6 md:px-10 py-12 max-w-md mx-auto text-center space-y-3">
        <h1 className="text-2xl font-semibold">Admin access required</h1>
        <p className="text-sm text-muted-foreground">Only admins can manage carriers.</p>
        <Button asChild variant="outline"><Link to="/">Go home</Link></Button>
      </div>
    );
  }

  const visible = rows.filter((r) => (showArchived ? true : !r.archived_at));

  async function handleArchive(c: CarrierRow) {
    const { error } = await supabase
      .from("carriers")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", c.id);
    if (error) return toast.error(error.message);
    toast.success(`Archived ${c.name}`);
    reload();
  }

  async function handleRestore(c: CarrierRow) {
    const { error } = await supabase
      .from("carriers")
      .update({ archived_at: null })
      .eq("id", c.id);
    if (error) return toast.error(error.message);
    toast.success(`Restored ${c.name}`);
    reload();
  }

  async function handleDelete(c: CarrierRow) {
    const { error } = await supabase.from("carriers").delete().eq("id", c.id);
    if (error) {
      if (error.code === "23503") {
        return toast.error(
          `Cannot delete ${c.name}: it is still assigned to one or more shipments. Reassign or remove those shipments first.`,
        );
      }
      return toast.error(error.message);
    }
    toast.success(`Deleted ${c.name}`);
    reload();
  }

  return (
    <div className="px-6 md:px-10 py-8 space-y-6 max-w-[1200px] mx-auto">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Carriers</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Manage the carrier catalog. Default carriers are locked and used by built-in integrations.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
            <Checkbox checked={showArchived} onCheckedChange={(v) => setShowArchived(!!v)} />
            Show archived
          </label>
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="h-4 w-4 mr-2" />New carrier</Button>
            </DialogTrigger>
            <CarrierFormDialog
              key="create"
              initial={null}
              onClose={() => setCreateOpen(false)}
              onSaved={() => { setCreateOpen(false); reload(); }}
            />
          </Dialog>
        </div>
      </header>

      <Card className="p-0 overflow-hidden">
        {visible.length === 0 ? (
          <div className="p-12 text-center text-sm text-muted-foreground">No carriers.</div>
        ) : (
          <>
            <div className="hidden md:grid grid-cols-12 px-6 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground border-b bg-muted/40">
              <div className="col-span-3">Name</div>
              <div className="col-span-2">Code</div>
              <div className="col-span-4">Supported modes</div>
              <div className="col-span-1">Status</div>
              <div className="col-span-2 text-right">Actions</div>
            </div>
            <div className="divide-y">
              {visible.map((c) => (
                <div key={c.id} className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center text-sm">
                  <div className="md:col-span-3 flex items-center gap-2">
                    <span className="font-medium">{c.name}</span>
                    {c.is_default && (
                      <Badge variant="muted" title="Built-in carrier"><Lock className="h-3 w-3 mr-1" />Default</Badge>
                    )}
                  </div>
                  <div className="md:col-span-2 font-mono text-xs text-muted-foreground">{c.code}</div>
                  <div className="md:col-span-4 flex flex-wrap gap-1">
                    {c.supported_modes.length === 0 ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : (
                      c.supported_modes.map((m) => (
                        <Badge key={m} variant="muted" className="text-xs">{MODE_LABEL[m]}</Badge>
                      ))
                    )}
                  </div>
                  <div className="md:col-span-1">
                    {c.archived_at ? (
                      <Badge variant="warning">Archived</Badge>
                    ) : (
                      <Badge variant="success">Active</Badge>
                    )}
                  </div>
                  <div className="md:col-span-2 flex md:justify-end gap-2">
                    <ManageCarrierUsersButton carrier={c} />
                    <Dialog open={editing?.id === c.id} onOpenChange={(o) => setEditing(o ? c : null)}>
                      <DialogTrigger asChild>
                        <Button size="sm" variant="outline"><Pencil className="h-3.5 w-3.5" /></Button>
                      </DialogTrigger>
                      {editing?.id === c.id && (
                        <CarrierFormDialog
                          key={c.id}
                          initial={c}
                          onClose={() => setEditing(null)}
                          onSaved={() => { setEditing(null); reload(); }}
                        />
                      )}
                    </Dialog>

                    {!c.is_default && !c.archived_at && (
                      <Button size="sm" variant="outline" onClick={() => handleArchive(c)} title="Archive">
                        <Archive className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {!c.is_default && c.archived_at && (
                      <Button size="sm" variant="outline" onClick={() => handleRestore(c)} title="Restore">
                        <ArchiveRestore className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button size="sm" variant="outline" title="Delete">
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete {c.name}?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This permanently removes the carrier from the catalog.
                            {c.is_default && " This is a default carrier — built-in integrations relying on it may stop working."}
                            {" "}If shipments still reference this carrier, deletion will be blocked.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleDelete(c)}>Delete</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      <p className="text-xs text-muted-foreground">
        Note: Carriers added here populate the catalog. Assigning them to shipments requires a future schema migration —
        the existing 5 default carriers remain the ones selectable in shipment forms today.
      </p>
    </div>
  );
}

function CarrierFormDialog({
  initial, onClose, onSaved,
}: {
  initial: CarrierRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!initial;
  const [name, setName] = useState(initial?.name ?? "");
  const [code, setCode] = useState(initial?.code ?? "");
  const [modes, setModes] = useState<ShipmentMode[]>(initial?.supported_modes ?? []);
  const [trackingUrlTemplate, setTrackingUrlTemplate] = useState(initial?.tracking_url_template ?? "");
  const [saving, setSaving] = useState(false);

  function toggleMode(m: ShipmentMode) {
    setModes((curr) => (curr.includes(m) ? curr.filter((x) => x !== m) : [...curr, m]));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedCode = code.trim().toLowerCase().replace(/\s+/g, "_");
    const trimmedTpl = trackingUrlTemplate.trim();
    if (!trimmedName || !trimmedCode) {
      toast.error("Name and code are required");
      return;
    }
    if (trimmedTpl && !/^https?:\/\//i.test(trimmedTpl)) {
      toast.error("Tracking URL must start with http:// or https://");
      return;
    }
    setSaving(true);
    try {
      if (isEdit && initial) {
        const payload: { name: string; supported_modes: ShipmentMode[]; tracking_url_template: string | null; code?: string } = {
          name: trimmedName,
          supported_modes: modes,
          tracking_url_template: trimmedTpl || null,
        };
        if (!initial.is_default) payload.code = trimmedCode;
        const { error } = await supabase.from("carriers").update(payload).eq("id", initial.id);
        if (error) throw error;
        toast.success(`Updated ${trimmedName}`);
      } else {
        const { error } = await supabase.from("carriers").insert({
          name: trimmedName,
          code: trimmedCode,
          supported_modes: modes,
          is_default: false,
          tracking_url_template: trimmedTpl || null,
        });
        if (error) throw error;
        toast.success(`Created ${trimmedName}`);
      }
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{isEdit ? `Edit ${initial?.name}` : "New carrier"}</DialogTitle>
        <DialogDescription>
          {initial?.is_default
            ? "This is a default carrier. You can edit the display name and supported modes only."
            : "Define a carrier code, display name and the modes it supports."}
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="carrier-name">Name *</Label>
          <Input id="carrier-name" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="carrier-code">Code *</Label>
          <Input
            id="carrier-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            disabled={initial?.is_default}
            placeholder="e.g. dhl"
            required
          />
          <p className="text-xs text-muted-foreground">Lowercase, no spaces. Used as a stable identifier.</p>
        </div>
        <div className="space-y-2">
          <Label>Supported modes</Label>
          <div className="grid grid-cols-2 gap-2">
            {MODE_OPTIONS.map(([m]) => (
              <label key={m} className="flex items-center gap-2 text-sm cursor-pointer">
                <Checkbox checked={modes.includes(m)} onCheckedChange={() => toggleMode(m)} />
                {MODE_LABEL[m]}
              </label>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="carrier-tracking-url">Tracking URL template</Label>
          <Input
            id="carrier-tracking-url"
            value={trackingUrlTemplate}
            onChange={(e) => setTrackingUrlTemplate(e.target.value)}
            placeholder="https://carrier.com/track?id={tracking_number}"
          />
          <p className="text-xs text-muted-foreground">
            Use <code className="font-mono bg-muted px-1 rounded">{"{tracking_number}"}</code> as a placeholder.
            Leave blank to disable the external tracking link.
          </p>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? "Saving…" : isEdit ? "Save changes" : "Create"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
