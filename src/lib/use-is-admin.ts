import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth";

export type AppRole = "admin" | "dispatcher" | "viewer" | "bti";

export function useUserRoles() {
  const { user, loading: authLoading } = useAuth();
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    if (authLoading) {
      setLoading(true);
      return () => {
        cancelled = true;
      };
    }

    if (!user) {
      setRoles([]);
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    setLoading(true);
    supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .then(({ data }) => {
        if (!cancelled) {
          setRoles(((data ?? []).map((r) => r.role)) as AppRole[]);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user, authLoading]);

  return { roles, loading };
}

export function useIsAdmin() {
  const { roles, loading } = useUserRoles();
  return { isAdmin: roles.includes("admin"), loading };
}

export function useIsBti() {
  const { roles, loading } = useUserRoles();
  // "BTI-only" = has bti role and no broader role
  const isBtiOnly =
    roles.includes("bti") &&
    !roles.includes("admin") &&
    !roles.includes("dispatcher") &&
    !roles.includes("viewer");
  return { isBti: roles.includes("bti"), isBtiOnly, loading };
}
