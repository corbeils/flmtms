import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useIsAdmin, useIsFives } from "@/lib/use-is-admin";
import { useCarriers } from "@/lib/use-carriers";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";
import { STATUS_LABEL, type ShipmentStatus } from "@/lib/shipment-meta";

export const Route = createFileRoute("/loadboard")({
  head: () => ({
    meta: [
      { title: "Loadboard — FIVES LINÉ TMS" },
      { name: "description", content: "Calendrier des expéditions marquées Loadboard." },
    ],
  }),
  component: LoadboardPage,
});

interface LoadShipment {
  id: string;
  reference: string;
  carrier: string;
  ship_date: string;
  status: ShipmentStatus;
  customer_name: string | null;
}

const STATUS_COLORS: Partial<Record<ShipmentStatus, string>> = {
  draft: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
  booked: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
  picked_up: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
  in_transit: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  customs: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30",
  out_for_delivery: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30",
  delivered: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  exception: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  cancelled: "bg-zinc-500/15 text-zinc-700 dark:text-zinc-300 border-zinc-500/30",
};

const colorFor = (s: ShipmentStatus) =>
  STATUS_COLORS[s] ?? "bg-slate-500/15 text-slate-700 border-slate-500/30";

function ymd(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfMonthGrid(d: Date) {
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const dayOfWeek = (first.getDay() + 6) % 7;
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
  const navigate = useNavigate();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { isFives, loading: fivesLoading } = useIsFives();
  const { labelMap } = useCarriers(true);

  const [cursor, setCursor] = useState(() => new Date());
  const [shipments, setShipments] = useState<LoadShipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverDay, setDragOverDay] = useState<string | null>(null);

  const canWrite = isAdmin;
  const accessLoading = adminLoading || fivesLoading;

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("shipments")
      .select("id, reference, carrier, ship_date, status, customer_name, show_in_loadboard" as any)
      .eq("show_in_loadboard" as any, true)
      .not("ship_date", "is", null)
      .order("ship_date", { ascending: true });
    if (error) toast.error(error.message);
    else setShipments(((data ?? []) as unknown) as LoadShipment[]);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const cells = useMemo(() => buildMonthCells(cursor), [cursor]);

  const byDay = useMemo(() => {
    const m = new Map<string, LoadShipment[]>();
    for (const s of shipments) {
      if (!s.ship_date) continue;
      const arr = m.get(s.ship_date) ?? [];
      arr.push(s);
      m.set(s.ship_date, arr);
    }
    return m;
  }, [shipments]);

  const todayKey = ymd(new Date());
  const monthLabel = cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  const handleDrop = async (day: string) => {
    setDragOverDay(null);
    const id = draggingId;
    setDraggingId(null);
    if (!id || !canWrite) return;
    const s = shipments.find((x) => x.id === id);
    if (!s || s.ship_date === day) return;
    setShipments((prev) => prev.map((x) => (x.id === id ? { ...x, ship_date: day } : x)));
    const { error } = await supabase.from("shipments").update({ ship_date: day }).eq("id", id);
    if (error) {
      toast.error(error.message);
      void load();
    } else {
      toast.success("Expédition déplacée");
    }
  };

  const goToShipment = (id: string) => {
    navigate({ to: "/shipments/$shipmentId", params: { shipmentId: id } });
  };

  const openCreate = (day?: string) => {
    navigate({
      to: "/shipments/new",
      search: { loadboard: 1, date: day ?? ymd(new Date()) } as any,
    });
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
              ? "Glissez une expédition pour changer sa date. Cliquez pour ouvrir la fiche."
              : "Lecture seule — cliquez sur une expédition pour ouvrir sa fiche."}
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
              <Plus className="h-4 w-4 mr-1" /> Nouvelle expédition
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
          const dayItems = byDay.get(key) ?? [];
          const isOver = dragOverDay === key;
          return (
            <div
              key={key}
              className={`group bg-background min-h-[110px] p-1.5 flex flex-col gap-1 transition-colors ${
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
                    className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground transition-opacity"
                    title="Add shipment"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                )}
              </div>
              <div className="flex flex-col gap-1 overflow-hidden">
                {dayItems.map((s) => (
                  <div
                    key={s.id}
                    draggable={canWrite}
                    onDragStart={() => setDraggingId(s.id)}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setDragOverDay(null);
                    }}
                    onClick={() => goToShipment(s.id)}
                    className={`rounded border px-1.5 py-1 text-[11px] leading-tight cursor-pointer hover:opacity-80 ${colorFor(
                      s.status,
                    )} ${canWrite ? "active:cursor-grabbing" : ""}`}
                    title={`${s.reference} — ${labelMap[s.carrier] ?? s.carrier} — ${STATUS_LABEL[s.status] ?? s.status}`}
                  >
                    <div className="font-medium truncate">{s.reference}</div>
                    <div className="truncate opacity-80">{labelMap[s.carrier] ?? s.carrier}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {loading && <div className="mt-4 text-xs text-muted-foreground">Chargement…</div>}

      <div className="flex flex-wrap gap-2 mt-4">
        {(Object.keys(STATUS_COLORS) as ShipmentStatus[]).map((s) => (
          <Badge key={s} variant="outline" className={colorFor(s)}>
            {STATUS_LABEL[s] ?? s}
          </Badge>
        ))}
      </div>
    </div>
  );
}
