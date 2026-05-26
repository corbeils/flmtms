import { Calendar, FolderOpen, CheckCircle2, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ReactNode } from "react";

export type ProjectStatus = "planned" | "open" | "closed" | "canceled";

export const PROJECT_STATUSES: ProjectStatus[] = ["planned", "open", "closed", "canceled"];

interface Meta {
  label: string;
  icon: ReactNode;
  className: string;
}

const META: Record<ProjectStatus, Meta> = {
  planned: {
    label: "Planned",
    icon: <Calendar className="h-3 w-3" />,
    className: "bg-blue-500/15 text-blue-700 hover:bg-blue-500/20 border-blue-500/30 dark:text-blue-300",
  },
  open: {
    label: "Open",
    icon: <FolderOpen className="h-3 w-3" />,
    className: "bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 border-emerald-500/30 dark:text-emerald-300",
  },
  closed: {
    label: "Closed",
    icon: <CheckCircle2 className="h-3 w-3" />,
    className: "bg-slate-500/15 text-slate-700 hover:bg-slate-500/20 border-slate-500/30 dark:text-slate-300",
  },
  canceled: {
    label: "Canceled",
    icon: <XCircle className="h-3 w-3" />,
    className: "bg-rose-500/15 text-rose-700 hover:bg-rose-500/20 border-rose-500/30 dark:text-rose-300",
  },
};

export function getProjectStatusMeta(status: ProjectStatus) {
  return META[status] ?? META.planned;
}

export function ProjectStatusBadge({ status, className }: { status: ProjectStatus; className?: string }) {
  const m = getProjectStatusMeta(status);
  return (
    <Badge variant="outline" className={`gap-1 ${m.className} ${className ?? ""}`}>
      {m.icon}
      {m.label}
    </Badge>
  );
}
