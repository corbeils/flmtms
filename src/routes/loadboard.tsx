import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useIsAdmin, useIsFives } from "@/lib/use-is-admin";
import { useAuth } from "@/lib/auth";
import { useCarriers } from "@/lib/use-carriers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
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
import { Badge } from "@/components/ui/badge";
import { ChevronLeft, ChevronRight, Plus, Trash2, Pencil } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/loadboard")({
  head: () => ({
    meta: [
      { title: "Loadboard — FIVES LINÉ TMS" },
      { name: "description", content: "Calendrier des loads avec drag-and-drop." },
    ],
  }),
  component: LoadboardPage,
});

type LoadStatus = "planned" | "in_transit" | "delivered" | "canceled";

interface Load {
  id: string;
  reference: string;
  carrier_code: string;
  scheduled_date: string; // yyyy-mm-dd
  status: LoadStatus;
  notes: string | null;
  shipment_id: string | null;
}

const STATUS_META: Record<LoadStatus, { label: string; className: string }> = {
  planned: { label: "Planned", className: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30" },
  in_transit: { label: "In transit", className: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30" },
  delivered: { label: "Delivered", className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30" },
  canceled: { label: "Canceled", className: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30" },
};

function ymd(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfMonthGrid(d: Date) {
  // Monday-first grid
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const dayOfWeek = (first.getDay() + 6) % 7; // 0 = Monday
  const start = new Date(first);
  start.setDate(first.getDate() - dayOfWeek);
  return start;
}

function buildMonthCells(d: Date): Date[] {
  const start = startOfMonthGrid(d);
  return Array.from({ length: 42 }, (_, i) => {
    const cell = new Date(start);
    cell.setDate(start.getDate() + i);
    return cell;
  });
}

function LoadboardPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { isFives, loading: fivesLoading } = useIsFives();
  const { labelMap, options: carrierOptions } = useCarriers(true);

  const [cursor, setCursor] = useState(() => new Date());
  const [loads, setLoads] = useState<Load[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Load | null>(null);
  const [defaultDate, setDefaultDate] = useState<string>("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverDay, setDragOverDay] = useState<string | null>(null);

  const canWrite = isAdmin;
  const accessLoading = adminLoading || fivesLoading;

  // Guard
  useEffect(() => {
    if (accessLoading) return;
    if (!isAdmin && !isFives) {
      // carrier-only / dispatcher users — also allowed only if they have carrier access (handled by RLS).
      // We still let the route render; RLS will filter rows.
    }
  }, [accessLoading, isAdmin, isFives]);

  const loadLoads = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("loads" as any)
      .select("id, reference, carrier_code, scheduled_date, status, notes, shipment_id")
      .order("scheduled_date", { ascending: true });
    if (error) {
      toast.error(error.message);
    } else {
      setLoads((data ?? []) as unknown as Load[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadLoads();
  }, []);

  const cells = useMemo(() => buildMonthCells(cursor), [cursor]);

  const loadsByDay = useMemo(() => {
    const m = new Map<string, Load[]>();
    for (const l of loads) {
      const arr = m.get(l.scheduled_date) ?? [];
      arr.push(l);
      m.set(l.scheduled_date, arr);
    }
    return m;
  }, [loads]);

  const todayKey = ymd(new Date());
  const monthLabel = cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  const handleDrop = async (day: string) => {
    setDragOverDay(null);
    const id = draggingId;
    setDraggingId(null);
    if (!id || !canWrite) return;
    const load = loads.find((l) => l.id === id);
    if (!load || load.scheduled_date === day) return;
    // optimistic
    setLoads((prev) => prev.map((l) => (l.id === id ? { ...l, scheduled_date: day } : l)));
    const { error } = await supabase
      .from("loads" as any)
      .update({ scheduled_date: day })
      .eq("id", id);
    if (error) {
      toast.error(error.message);
      void loadLoads();
    } else {
      toast.success("Load déplacé");
    }
  };

  const openCreate = (day?: string) => {
    setEditing(null);
    setDefaultDate(day ?? ymd(new Date()));
    setDialogOpen(true);
  };

  const openEdit = (l: Load) => {
    setEditing(l);
    setDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    const { error } = await supabase.from("loads" as any).delete().eq("id", deletingId);
    if (error) toast.error(error.message);
    else {
      toast.success("Load supprimé");
      setLoads((prev) => prev.filter((l) => l.id !== deletingId));
    }
    setDeletingId(null);
  };

  if (accessLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Loadboard</h1>
          <p className="text-sm text-muted-foreground">
            {canWrite
              ? "Glissez les loads pour changer leur date."
              : "Lecture seule — visualisez les loads planifiés."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => setCursor((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-[160px] text-center text-sm font-medium capitalize">{monthLabel}</div>
          <Button variant="outline" size="icon" onClick={() => setCursor((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setCursor(new Date())}>
            Aujourd'hui
          </Button>
          {canWrite && (
            <Button size="sm" onClick={() => openCreate()}>
              <Plus className="h-4 w-4 mr-1" /> Nouveau load
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-7 gap-px bg-border rounded-lg overflow-hidden border">
        {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((d) => (
          <div key={d} className="bg-muted/50 px-2 py-2 text-xs font-medium text-muted-foreground text-center">
            {d}
          </div>
        ))}
        {cells.map((cell) => {
          const key = ymd(cell);
          const inMonth = cell.getMonth() === cursor.getMonth();
          const isToday = key === todayKey;
          const dayLoads = loadsByDay.get(key) ?? [];
          const isOver = dragOverDay === key;
          return (
            <div
              key={key}
              className={`bg-background min-h-[110px] p-1.5 flex flex-col gap-1 transition-colors ${
                inMonth ? "" : "bg-muted/30 text-muted-foreground"
              } ${isOver ? "ring-2 ring-primary ring-inset bg-primary/5" : ""}`}
              onDragOver={(e) => {
                if (!canWrite || !draggingId) return;
                e.preventDefault();
                if (dragOverDay !== key) setDragOverDay(key);
              }}
              onDragLeave={() => {
                if (dragOverDay === key) setDragOverDay(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                void handleDrop(key);
              }}
            >
              <div className="flex items-center justify-between">
                <div
                  className={`text-xs font-medium ${
                    isToday
                      ? "h-5 w-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center"
                      : ""
                  }`}
                >
                  {cell.getDate()}
                </div>
                {canWrite && inMonth && (
                  <button
                    onClick={() => openCreate(key)}
                    className="opacity-0 hover:opacity-100 group-hover:opacity-100 text-muted-foreground hover:text-foreground"
                    title="Add load"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                )}
              </div>
              <div className="flex flex-col gap-1 overflow-hidden">
                {dayLoads.map((l) => {
                  const meta = STATUS_META[l.status];
                  return (
                    <div
                      key={l.id}
                      draggable={canWrite}
                      onDragStart={() => setDraggingId(l.id)}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverDay(null);
                      }}
                      onClick={() => canWrite && openEdit(l)}
                      className={`rounded border px-1.5 py-1 text-[11px] leading-tight ${meta.className} ${
                        canWrite ? "cursor-grab active:cursor-grabbing hover:opacity-80" : ""
                      }`}
                      title={`${l.reference} — ${labelMap[l.carrier_code] ?? l.carrier_code}`}
                    >
                      <div className="font-medium truncate">{l.reference}</div>
                      <div className="truncate opacity-80">{labelMap[l.carrier_code] ?? l.carrier_code}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {loading && (
        <div className="mt-4 text-xs text-muted-foreground">Chargement…</div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap gap-2 mt-4">
        {(Object.keys(STATUS_META) as LoadStatus[]).map((s) => (
          <Badge key={s} variant="outline" className={STATUS_META[s].className}>
            {STATUS_META[s].label}
          </Badge>
        ))}
      </div>

      {canWrite && (
        <LoadDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          editing={editing}
          defaultDate={defaultDate}
          carrierOptions={carrierOptions}
          userId={user?.id ?? ""}
          onSaved={(saved, mode) => {
            setLoads((prev) =>
              mode === "create"
                ? [...prev, saved]
                : prev.map((l) => (l.id === saved.id ? saved : l)),
            );
            setDialogOpen(false);
          }}
          onRequestDelete={(id) => {
            setDialogOpen(false);
            setDeletingId(id);
          }}
        />
      )}

      <AlertDialog open={!!deletingId} onOpenChange={(o) => !o && setDeletingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce load ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Supprimer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function LoadDialog({
  open,
  onOpenChange,
  editing,
  defaultDate,
  carrierOptions,
  userId,
  onSaved,
  onRequestDelete,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  editing: Load | null;
  defaultDate: string;
  carrierOptions: [string, string][];
  userId: string;
  onSaved: (l: Load, mode: "create" | "update") => void;
  onRequestDelete: (id: string) => void;
}) {
  const [reference, setReference] = useState("");
  const [carrierCode, setCarrierCode] = useState("");
  const [scheduledDate, setScheduledDate] = useState("");
  const [status, setStatus] = useState<LoadStatus>("planned");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setReference(editing.reference);
      setCarrierCode(editing.carrier_code);
      setScheduledDate(editing.scheduled_date);
      setStatus(editing.status);
      setNotes(editing.notes ?? "");
    } else {
      setReference("");
      setCarrierCode(carrierOptions[0]?.[0] ?? "");
      setScheduledDate(defaultDate);
      setStatus("planned");
      setNotes("");
    }
  }, [open, editing, defaultDate, carrierOptions]);

  const handleSubmit = async () => {
    if (!reference.trim() || !carrierCode || !scheduledDate) {
      toast.error("Référence, transporteur et date sont requis.");
      return;
    }
    setSaving(true);
    if (editing) {
      const { data, error } = await supabase
        .from("loads" as any)
        .update({
          reference: reference.trim(),
          carrier_code: carrierCode,
          scheduled_date: scheduledDate,
          status,
          notes: notes.trim() || null,
        })
        .eq("id", editing.id)
        .select("id, reference, carrier_code, scheduled_date, status, notes, shipment_id")
        .single();
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Load mis à jour");
      onSaved(data as unknown as Load, "update");
    } else {
      const { data, error } = await supabase
        .from("loads" as any)
        .insert({
          reference: reference.trim(),
          carrier_code: carrierCode,
          scheduled_date: scheduledDate,
          status,
          notes: notes.trim() || null,
          created_by: userId,
        })
        .select("id, reference, carrier_code, scheduled_date, status, notes, shipment_id")
        .single();
      setSaving(false);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Load créé");
      onSaved(data as unknown as Load, "create");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Modifier le load" : "Nouveau load"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          <div className="grid gap-1.5">
            <Label htmlFor="reference">Référence</Label>
            <Input id="reference" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="LD-0001" />
          </div>
          <div className="grid gap-1.5">
            <Label>Transporteur</Label>
            <Select value={carrierCode} onValueChange={setCarrierCode}>
              <SelectTrigger>
                <SelectValue placeholder="Choisir un transporteur" />
              </SelectTrigger>
              <SelectContent>
                {carrierOptions.map(([code, name]) => (
                  <SelectItem key={code} value={code}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="date">Date</Label>
              <Input id="date" type="date" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label>Statut</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as LoadStatus)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(STATUS_META) as LoadStatus[]).map((s) => (
                    <SelectItem key={s} value={s}>
                      {STATUS_META[s].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="notes">Notes</Label>
            <Textarea id="notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-2">
          {editing && (
            <Button
              type="button"
              variant="destructive"
              className="mr-auto"
              onClick={() => onRequestDelete(editing.id)}
            >
              <Trash2 className="h-4 w-4 mr-1" /> Supprimer
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button onClick={handleSubmit} disabled={saving}>
            {editing ? (
              <>
                <Pencil className="h-4 w-4 mr-1" /> Enregistrer
              </>
            ) : (
              <>
                <Plus className="h-4 w-4 mr-1" /> Créer
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
