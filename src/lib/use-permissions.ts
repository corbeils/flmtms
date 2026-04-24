import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth";
import { useUserRoles } from "./use-is-admin";

const SUPER_ADMIN_ID = "bd5b4853-b21a-4d3d-a043-e0954bbe739f";

/**
 * Loads the full role -> permission map and exposes a `can(code)` checker
 * for the current user. Super admin always returns true.
 */
export function usePermissions() {
  const { user, loading: authLoading } = useAuth();
  const { roles, loading: rolesLoading } = useUserRoles();
  const [grantedCodes, setGrantedCodes] = useState<Set<string>>(new Set());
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
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    setLoading(true);
    supabase
      .from("role_permissions")
      .select("permission_code, role")
      .in("role", roles as any)
      .then(({ data }) => {
        if (cancelled) return;
        const set = new Set<string>();
        for (const r of data ?? []) set.add(r.permission_code as string);
        setGrantedCodes(set);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, authLoading, rolesLoading, roles.join("|")]);

  const isSuperAdmin = user?.id === SUPER_ADMIN_ID;
  const can = (code: string) => isSuperAdmin || grantedCodes.has(code);

  return { can, loading, isSuperAdmin };
}
