import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/lib/auth";
import { useIsAdmin } from "@/lib/use-is-admin";
import { listPermissionsMatrix, setRolePermission } from "@/lib/roles-server";
import { ShieldCheck, Lock } from "lucide-react";

export const Route = createFileRoute("/roles")({
  component: RolesPage,
  head: () => ({
    meta: [
      { title: "Roles & Permissions — FIVES LINÉ TMS" },
      { name: "description", content: "Manage permissions for each user role." },
    ],
  }),
});

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  carrier: "Carrier",
  fives: "Fives Liné",
};

type Permission = {
  code: string;
  module: string;
  action: string;
  label: string;
  description: string | null;
  sort_order: number;
};

type Assignment = { role: string; permission_code: string };

function RolesPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { isAdmin, loading: adminLoading } = useIsAdmin();

  const [roles, setRoles] = useState<string[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [assignments, setAssignments] = useState<Set<string>>(new Set());
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || adminLoading) return;
    if (!user) {
      router.navigate({ to: "/auth" });
      return;
    }
    if (!isAdmin) {
      router.navigate({ to: "/" });
    }
  }, [user, isAdmin, authLoading, adminLoading, router]);

  const reload = async () => {
    setLoading(true);
    try {
      const res = await listPermissionsMatrix();
      setRoles([...res.roles]);
      setPermissions(res.permissions as Permission[]);
      setAssignments(
        new Set((res.assignments as Assignment[]).map((a) => `${a.role}::${a.permission_code}`)),
      );
      setIsSuperAdmin(res.isSuperAdmin);
    } catch (e: any) {
      toast.error(e.message || "Failed to load permissions");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) reload();
  }, [isAdmin]);

  const grouped = useMemo(() => {
    const map = new Map<string, Permission[]>();
    for (const p of permissions) {
      const arr = map.get(p.module) ?? [];
      arr.push(p);
      map.set(p.module, arr);
    }
    return Array.from(map.entries());
  }, [permissions]);

  const toggle = async (role: string, code: string, currentlyEnabled: boolean) => {
    const key = `${role}::${code}`;
    setSavingKey(key);
    // Optimistic update
    const next = new Set(assignments);
    if (currentlyEnabled) next.delete(key);
    else next.add(key);
    setAssignments(next);
    try {
      await setRolePermission({ data: { role: role as any, permission_code: code, enabled: !currentlyEnabled } });
      toast.success(`${ROLE_LABELS[role] ?? role} • ${code} ${!currentlyEnabled ? "enabled" : "disabled"}`);
    } catch (e: any) {
      // Rollback
      const rb = new Set(assignments);
      setAssignments(rb);
      toast.error(e.message || "Failed to update permission");
    } finally {
      setSavingKey(null);
    }
  };

  if (authLoading || adminLoading || !isAdmin) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-primary" />
            Roles & Permissions
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Toggle which actions each role is allowed to perform. Changes apply immediately.
          </p>
        </div>
        {!isSuperAdmin && (
          <Badge variant="outline" className="gap-1">
            <Lock className="h-3 w-3" /> Admin role is locked
          </Badge>
        )}
      </div>

      {loading ? (
        <Card className="p-8 flex items-center justify-center">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </Card>
      ) : (
        <div className="space-y-6">
          {grouped.map(([module, perms]) => (
            <Card key={module} className="overflow-hidden">
              <div className="px-5 py-3 border-b bg-muted/30">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  {module}
                </h2>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[45%]">Permission</TableHead>
                    {roles.map((r) => (
                      <TableHead key={r} className="text-center">
                        <div className="flex flex-col items-center gap-1">
                          <span>{ROLE_LABELS[r] ?? r}</span>
                          {r === "admin" && !isSuperAdmin && (
                            <Lock className="h-3 w-3 text-muted-foreground" />
                          )}
                        </div>
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {perms.map((p) => (
                    <TableRow key={p.code}>
                      <TableCell>
                        <div className="font-medium">{p.label}</div>
                        {p.description && (
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {p.description}
                          </div>
                        )}
                        <code className="text-[10px] text-muted-foreground/70 font-mono">
                          {p.code}
                        </code>
                      </TableCell>
                      {roles.map((r) => {
                        const key = `${r}::${p.code}`;
                        const enabled = assignments.has(key);
                        const locked = r === "admin" && !isSuperAdmin;
                        return (
                          <TableCell key={r} className="text-center">
                            <div className="flex justify-center">
                              <Switch
                                checked={enabled}
                                disabled={locked || savingKey === key}
                                onCheckedChange={() => toggle(r, p.code, enabled)}
                              />
                            </div>
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
