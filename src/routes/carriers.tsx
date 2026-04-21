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

// ---------------------------------------------------------------------------
// Manage carrier users dialog
// ---------------------------------------------------------------------------

interface CarrierUserRow {
  user_id: string;
  email: string;
  full_name: string;
  granted_at: string;
}

interface AllUserRow {
  user_id: string;
  email: string;
  full_name: string;
}

async function authHeaders() {
  const { supabase } = await import("@/integrations/supabase/client");
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token
    ? { Authorization: `Bearer ${data.session.access_token}` }
    : {};
}

function ManageCarrierUsersButton({ carrier }: { carrier: CarrierRow }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" title="Manage user access">
          <Users className="h-3.5 w-3.5" />
        </Button>
      </DialogTrigger>
      {open && <ManageCarrierUsersDialog carrier={carrier} onClose={() => setOpen(false)} />}
    </Dialog>
  );
}

function ManageCarrierUsersDialog({
  carrier,
  onClose,
}: {
  carrier: CarrierRow;
  onClose: () => void;
}) {
  const [granted, setGranted] = useState<CarrierUserRow[]>([]);
  const [allUsers, setAllUsers] = useState<AllUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<string>("");

  async function refresh() {
    setLoading(true);
    try {
      const headers = await authHeaders();
      const [gr, all] = await Promise.all([
        listCarrierUsers({ headers, data: { carrier_code: carrier.code } } as any),
        listUsers({ headers } as any),
      ]);
      setGranted(gr.users as CarrierUserRow[]);
      setAllUsers(
        (all.users as AllUserRow[]).map((u) => ({
          user_id: u.user_id,
          email: u.email,
          full_name: u.full_name,
        })),
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carrier.code]);

  async function grant() {
    if (!selectedUser) return;
    setBusy(selectedUser);
    try {
      const headers = await authHeaders();
      await addCarrierAccess({
        headers,
        data: { user_id: selectedUser, carrier_code: carrier.code },
      } as any);
      toast.success("Access granted");
      setSelectedUser("");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  async function revoke(userId: string) {
    setBusy(userId);
    try {
      const headers = await authHeaders();
      await removeCarrierAccess({
        headers,
        data: { user_id: userId, carrier_code: carrier.code },
      } as any);
      toast.success("Access revoked");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  const grantedIds = new Set(granted.map((g) => g.user_id));
  const candidates = allUsers.filter((u) => !grantedIds.has(u.user_id));

  return (
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Manage access — {carrier.name}</DialogTitle>
        <DialogDescription>
          Users listed here can view, create and edit shipments assigned to{" "}
          <span className="font-mono">{carrier.code}</span>. They have no other access.
        </DialogDescription>
      </DialogHeader>

      {loading ? (
        <div className="py-8 text-center text-sm text-muted-foreground">Loading…</div>
      ) : (
        <div className="space-y-4">
          <div>
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">
              Grant access
            </Label>
            <div className="flex gap-2 mt-1">
              <select
                className="flex-1 h-9 rounded-md border border-input bg-background px-2 text-sm"
                value={selectedUser}
                onChange={(e) => setSelectedUser(e.target.value)}
                disabled={candidates.length === 0}
              >
                <option value="">
                  {candidates.length === 0 ? "All users already have access" : "Select a user…"}
                </option>
                {candidates.map((u) => (
                  <option key={u.user_id} value={u.user_id}>
                    {u.full_name ? `${u.full_name} — ${u.email}` : u.email}
                  </option>
                ))}
              </select>
              <Button onClick={grant} disabled={!selectedUser || busy === selectedUser}>
                <Plus className="h-4 w-4 mr-1" />
                Add
              </Button>
            </div>
          </div>

          <div>
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">
              Users with access ({granted.length})
            </Label>
            <div className="mt-2 border rounded-md divide-y">
              {granted.length === 0 ? (
                <div className="p-4 text-sm text-muted-foreground text-center">
                  No users have explicit access yet.
                </div>
              ) : (
                granted.map((u) => (
                  <div key={u.user_id} className="flex items-center justify-between p-3 text-sm">
                    <div>
                      <div className="font-medium">{u.full_name || "—"}</div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => revoke(u.user_id)}
                      disabled={busy === u.user_id}
                      title="Revoke access"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Close</Button>
      </DialogFooter>
    </DialogContent>
  );
}
