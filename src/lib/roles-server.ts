import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isSuperAdminUser } from "@/lib/super-admin.server";
import { z } from "zod";

const ROLES = ["admin", "carrier", "fives"] as const;
type AppRole = (typeof ROLES)[number];

async function assertAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "admin",
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin role required");
}

export const listPermissionsMatrix = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);

    const { data: permissions, error: pErr } = await supabaseAdmin
      .from("permissions")
      .select("code, module, action, label, description, sort_order")
      .order("sort_order", { ascending: true });
    if (pErr) throw new Error(pErr.message);

    const { data: rolePerms, error: rErr } = await supabaseAdmin
      .from("role_permissions")
      .select("role, permission_code");
    if (rErr) throw new Error(rErr.message);

    return {
      roles: ROLES as readonly string[],
      permissions: permissions ?? [],
      assignments: rolePerms ?? [],
      isSuperAdmin: await isSuperAdminUser(userId),
    };
  });

const setRolePermSchema = z.object({
  role: z.enum(ROLES),
  permission_code: z.string().min(1).max(64),
  enabled: z.boolean(),
});

export const setRolePermission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => setRolePermSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);

    // The 'admin' role permissions are locked to the super admin.
    if (data.role === "admin" && !(await isSuperAdminUser(userId))) {
      throw new Error("Only the super admin can change the admin role's permissions.");
    }

    if (data.enabled) {
      const { error } = await supabaseAdmin
        .from("role_permissions")
        .upsert(
          { role: data.role, permission_code: data.permission_code, created_by: userId },
          { onConflict: "role,permission_code" },
        );
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin
        .from("role_permissions")
        .delete()
        .eq("role", data.role)
        .eq("permission_code", data.permission_code);
      if (error) throw new Error(error.message);
    }

    return { ok: true };
  });
