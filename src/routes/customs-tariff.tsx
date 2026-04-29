import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useIsAdmin, useUserRoles } from "@/lib/use-is-admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Plus, Pencil, Trash2, FileSpreadsheet, Search } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/customs-tariff")({
  component: CustomsTariffPage,
  head: () => ({ meta: [{ title: "Customs Tariff — FIVES LINÉ TMS" }] }),
});

interface TariffRow {
  id: string;
  code: string;
  description: string;
  hs_usa: string | null;
  hs_canada: string | null;
  hs_international: string | null;
  created_at: string;
  updated_at: string;
}

interface FormState {
  code: string;
  description: string;
  hs_usa: string;
  hs_canada: string;
  hs_international: string;
}

const emptyForm: FormState = {
  code: "",
  description: "",
  hs_usa: "",
  hs_canada: "",
  hs_international: "",
};

function CustomsTariffPage() {
  const { user } = useAuth();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { roles, loading: rolesLoading } = useUserRoles();
  const isFives = roles.includes("fives");
  const canView = isAdmin || isFives;
  const navigate = useNavigate();

  const [rows, setRows] = useState<TariffRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);

  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!adminLoading && !rolesLoading && !canView) {
      navigate({ to: "/" });
    }
  }, [canView, adminLoading, rolesLoading, navigate]);

  const fetchRows = async () => {
    const { data, error } = await supabase
      .from("customs_tariffs")
      .select("*")
      .order("code", { ascending: true });
    if (error) {
      toast.error(error.message);
      return;
    }
    setRows((data as TariffRow[]) ?? []);
  };

  useEffect(() => {
    if (!canView) return;
    let mounted = true;
    (async () => {
      await fetchRows();
      if (mounted) setLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, [canView]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.code, r.description, r.hs_usa, r.hs_canada, r.hs_international]
        .filter(Boolean)
        .some((v) => (v as string).toLowerCase().includes(q)),
    );
  }, [rows, search]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const openEdit = (row: TariffRow) => {
    setEditingId(row.id);
    setForm({
      code: row.code,
      description: row.description,
      hs_usa: row.hs_usa ?? "",
      hs_canada: row.hs_canada ?? "",
      hs_international: row.hs_international ?? "",
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.code.trim() || !form.description.trim()) {
      toast.error("Code and description are required");
      return;
    }
    if (!user) return;
    setSaving(true);
    const payload = {
      code: form.code.trim(),
      description: form.description.trim(),
      hs_usa: form.hs_usa.trim() || null,
      hs_canada: form.hs_canada.trim() || null,
      hs_international: form.hs_international.trim() || null,
    };
    let error;
    if (editingId) {
      ({ error } = await supabase
        .from("customs_tariffs")
        .update(payload)
        .eq("id", editingId));
    } else {
      ({ error } = await supabase
        .from("customs_tariffs")
        .insert({ ...payload, created_by: user.id }));
    }
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(editingId ? "Tariff updated" : "Tariff added");
    setDialogOpen(false);
    setForm(emptyForm);
    setEditingId(null);
    await fetchRows();
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const { error } = await supabase
      .from("customs_tariffs")
      .delete()
      .eq("id", deleteId);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Tariff deleted");
    setDeleteId(null);
    await fetchRows();
  };

  if (adminLoading || rolesLoading || !canView) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="rounded-md bg-primary/10 p-2 text-primary">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Customs Tariff</h1>
            <p className="text-sm text-muted-foreground">
              HS codes reference for USA, Canada and International shipments
            </p>
          </div>
        </div>
        {isAdmin && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4 mr-2" />
            Add row
          </Button>
        )}
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search code, description or HS..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <FileSpreadsheet className="h-10 w-10 text-muted-foreground mb-3" />
            <p className="text-sm text-muted-foreground">
              {rows.length === 0
                ? "No customs tariffs yet."
                : "No results match your search."}
            </p>
            {isAdmin && rows.length === 0 && (
              <Button variant="outline" className="mt-4" onClick={openCreate}>
                <Plus className="h-4 w-4 mr-2" />
                Add your first tariff
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[120px]">Code</TableHead>
                  <TableHead className="min-w-[240px]">Description</TableHead>
                  <TableHead className="min-w-[140px]">HS USA</TableHead>
                  <TableHead className="min-w-[140px]">HS Canada</TableHead>
                  <TableHead className="min-w-[160px]">HS International</TableHead>
                  {isAdmin && <TableHead className="w-[100px] text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-sm font-medium">{row.code}</TableCell>
                    <TableCell className="text-sm">{row.description}</TableCell>
                    <TableCell className="font-mono text-sm text-muted-foreground">
                      {row.hs_usa ?? "—"}
                    </TableCell>
                    <TableCell className="font-mono text-sm text-muted-foreground">
                      {row.hs_canada ?? "—"}
                    </TableCell>
                    <TableCell className="font-mono text-sm text-muted-foreground">
                      {row.hs_international ?? "—"}
                    </TableCell>
                    {isAdmin && (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEdit(row)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleteId(row.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit tariff" : "Add tariff"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="code">Code *</Label>
              <Input
                id="code"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="e.g. PUMP-001"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="description">Description *</Label>
              <Input
                id="description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Item description"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="hs_usa">HS USA</Label>
                <Input
                  id="hs_usa"
                  value={form.hs_usa}
                  onChange={(e) => setForm({ ...form, hs_usa: e.target.value })}
                  placeholder="HS code"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="hs_canada">HS Canada</Label>
                <Input
                  id="hs_canada"
                  value={form.hs_canada}
                  onChange={(e) => setForm({ ...form, hs_canada: e.target.value })}
                  placeholder="HS code"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="hs_international">HS International</Label>
                <Input
                  id="hs_international"
                  value={form.hs_international}
                  onChange={(e) =>
                    setForm({ ...form, hs_international: e.target.value })
                  }
                  placeholder="HS code"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? "Saving..." : editingId ? "Save changes" : "Add tariff"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this tariff?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
