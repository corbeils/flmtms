import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth";
import { useUserRoles } from "./use-is-admin";
import { getMyAdminFlags } from "./admin-server";

/**
 * Loads the full role -> permission map and exposes a `can(code)` checker
 * for the current user. Super admin always returns true.
 */
export function usePermissions() {
  const { user, loading: authLoading } = useAuth();
  const { roles, loading: rolesLoading } = useUserRoles();
  const [grantedCodes, setGrantedCodes] = useState<Set<string>>(new Set());
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    if (authLoading || rolesLoading) {
      setLoading(true);
      return () => {
        cancelled = true;
      };
    }

    if (!user || roles.length === 0) {
      setGrantedCodes(new Set());
      setIsSuperAdmin(false);
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    setLoading(true);

    (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const headers = sessionData.session?.access_token
        ? { Authorization: `Bearer ${sessionData.session.access_token}` }
        : {};

      const [permsRes, flagsRes] = await Promise.all([
        supabase
          .from("role_permissions")
          .select("permission_code, role")
          .in("role", roles as any),
        getMyAdminFlags({ headers } as any).catch(() => ({ is_super_admin: false })),
      ]);

      if (cancelled) return;
      const set = new Set<string>();
      for (const r of permsRes.data ?? []) set.add(r.permission_code as string);
      setGrantedCodes(set);
      setIsSuperAdmin(!!flagsRes.is_super_admin);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [user, authLoading, rolesLoading, roles.join("|")]);

  const can = (code: string) => isSuperAdmin || grantedCodes.has(code);

  return { can, loading, isSuperAdmin };
}
