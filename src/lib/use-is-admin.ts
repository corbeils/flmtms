import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth";

export type AppRole = "admin" | "dispatcher" | "carrier" | "fives";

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

/**
 * "Fives" users are read-only: they can view all shipments but cannot
 * create, update, or delete anything. They also cannot see Users / Carriers menus.
 */
export function useIsFives() {
  const { roles, loading } = useUserRoles();
  const isFives = roles.includes("fives") && !roles.includes("admin") && !roles.includes("dispatcher");
  return { isFives, loading };
}

/**
 * True when the current user is allowed to mutate shipments (create/edit).
 * Admins and dispatchers can write; viewers and fives cannot.
 */
export function useCanWriteShipments() {
  const { roles, loading } = useUserRoles();
  const canWrite = roles.includes("admin") || roles.includes("dispatcher");
  return { canWrite, loading };
}

/**
 * Returns the carrier codes the current user has explicit access to,
 * via the `user_carrier_access` table.
 */
export function useCarrierAccess() {
  const { user, loading: authLoading } = useAuth();
  const [carriers, setCarriers] = useState<string[]>([]);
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
      setCarriers([]);
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    setLoading(true);
    supabase
      .from("user_carrier_access")
      .select("carrier_code")
      .eq("user_id", user.id)
      .then(({ data }) => {
        if (!cancelled) {
          setCarriers((data ?? []).map((r) => r.carrier_code as string));
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user, authLoading]);

  return { carriers, loading };
}

/**
 * "Carrier-only" user = has at least one carrier access AND no broader role
 * (admin / dispatcher / carrier / fives). Mirrors the SQL `is_carrier_only_user()` helper.
 */
export function useIsCarrierOnly() {
  const { roles, loading: rolesLoading } = useUserRoles();
  const { carriers, loading: carriersLoading } = useCarrierAccess();

  const loading = rolesLoading || carriersLoading;
  const hasBroaderRole =
    roles.includes("admin") || roles.includes("dispatcher") || roles.includes("carrier") || roles.includes("fives");
  const isCarrierOnly = carriers.length > 0 && !hasBroaderRole;

  return { isCarrierOnly, carriers, loading };
}

/**
 * Backwards-compatible helper for code that still talks about "BTI-only" users.
 * Resolves to true when the user is carrier-only AND `transport_bti` is among
 * their accessible carriers.
 */
export function useIsBti() {
  const { isCarrierOnly, carriers, loading } = useIsCarrierOnly();
  const hasBti = carriers.includes("transport_bti");
  return { isBti: hasBti, isBtiOnly: isCarrierOnly && hasBti, loading };
}
