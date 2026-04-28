import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isSuperAdminUser } from "@/lib/super-admin.server";
import { z } from "zod";

const ROLES = ["admin", "dispatcher", "carrier", "fives"] as const;
type AppRole = (typeof ROLES)[number];

async function assertNotSuperAdminTarget(targetUserId: string, actingUserId: string) {
  if (targetUserId === actingUserId) return;
  if (await isSuperAdminUser(targetUserId)) {
    throw new Error("This account is protected and cannot be modified by other admins.");
  }
}

async function assertAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "admin",
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin role required");
}

export const listUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);

    // Get profiles
    const { data: profiles, error: pErr } = await supabaseAdmin
      .from("profiles")
      .select("user_id, full_name, email, is_active, created_at")
      .order("created_at", { ascending: false });
    if (pErr) throw new Error(pErr.message);

    // Get roles
    const { data: roles, error: rErr } = await supabaseAdmin
      .from("user_roles")
      .select("user_id, role");
    if (rErr) throw new Error(rErr.message);

    // Get auth users (for last_sign_in / banned status)
    const { data: authUsers, error: aErr } = await supabaseAdmin.auth.admin.listUsers({
      page: 1,
      perPage: 200,
    });
    if (aErr) throw new Error(aErr.message);

    const rolesByUser = new Map<string, AppRole[]>();
    for (const r of roles ?? []) {
      const arr = rolesByUser.get(r.user_id) ?? [];
      arr.push(r.role as AppRole);
      rolesByUser.set(r.user_id, arr);
    }

    const authByUser = new Map(authUsers.users.map((u) => [u.id, u]));

    // Load super admin set from data table (no hardcoded UUID)
    const { data: supers, error: sErr } = await supabaseAdmin
      .from("super_admin_users" as any)
      .select("user_id");
    if (sErr) throw new Error(sErr.message);
    const superAdminIds = new Set<string>((supers ?? []).map((s: any) => s.user_id));

    return {
      users: (profiles ?? []).map((p) => {
        const a = authByUser.get(p.user_id);
        return {
          user_id: p.user_id,
          email: p.email ?? a?.email ?? "",
          full_name: p.full_name ?? "",
          is_active: p.is_active,
          created_at: p.created_at,
          last_sign_in_at: a?.last_sign_in_at ?? null,
          banned_until: (a as any)?.banned_until ?? null,
          roles: rolesByUser.get(p.user_id) ?? [],
          is_super_admin: superAdminIds.has(p.user_id),
        };
      }),
    };
  });

export const getMyAdminFlags = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;
    return { is_super_admin: await isSuperAdminUser(userId) };
  });

const createSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(72),
  full_name: z.string().trim().max(100).optional(),
  role: z.enum(ROLES),
});

export const createUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => createSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);

    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.full_name ?? "" },
    });
    if (error) throw new Error(error.message);
    if (!created.user) throw new Error("User creation failed");

    // Trigger creates a default 'dispatcher' role; replace with chosen role
    await supabaseAdmin.from("user_roles").delete().eq("user_id", created.user.id);
    const { error: roleErr } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: created.user.id, role: data.role });
    if (roleErr) throw new Error(roleErr.message);

    return { ok: true, user_id: created.user.id };
  });

const roleSchema = z.object({
  user_id: z.string().uuid(),
  role: z.enum(ROLES),
});

export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => roleSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    await assertNotSuperAdminTarget(data.user_id, userId);

    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.user_id);
    const { error } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: data.user_id, role: data.role });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const resetSchema = z.object({
  user_id: z.string().uuid(),
  new_password: z.string().min(8).max(72),
});

export const resetUserPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => resetSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    await assertNotSuperAdminTarget(data.user_id, userId);

    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.user_id, {
      password: data.new_password,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const toggleSchema = z.object({
  user_id: z.string().uuid(),
  is_active: z.boolean(),
});

export const setUserActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => toggleSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    await assertNotSuperAdminTarget(data.user_id, userId);

    if (data.user_id === userId && !data.is_active) {
      throw new Error("You cannot deactivate your own account");
    }

    // Update profile flag
    const { error: pErr } = await supabaseAdmin
      .from("profiles")
      .update({ is_active: data.is_active })
      .eq("user_id", data.user_id);
    if (pErr) throw new Error(pErr.message);

    // Block / unblock sign-in via auth ban
    const { error: aErr } = await supabaseAdmin.auth.admin.updateUserById(data.user_id, {
      ban_duration: data.is_active ? "none" : "876000h", // ~100 years
    } as any);
    if (aErr) throw new Error(aErr.message);

    return { ok: true };
  });

const deleteSchema = z.object({ user_id: z.string().uuid() });

export const deleteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => deleteSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    await assertNotSuperAdminTarget(data.user_id, userId);

    if (data.user_id === userId) {
      throw new Error("You cannot delete your own account");
    }

    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.user_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------------------------------------------------------------------------
// Carrier access management
// ---------------------------------------------------------------------------

const carrierAccessListSchema = z.object({ carrier_code: z.string().min(1).max(64) });

export const listCarrierUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => carrierAccessListSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);

    const { data: access, error } = await supabaseAdmin
      .from("user_carrier_access")
      .select("user_id, created_at")
      .eq("carrier_code", data.carrier_code);
    if (error) throw new Error(error.message);

    const userIds = (access ?? []).map((a) => a.user_id);
    if (userIds.length === 0) return { users: [] };

    const { data: profiles, error: pErr } = await supabaseAdmin
      .from("profiles")
      .select("user_id, full_name, email")
      .in("user_id", userIds);
    if (pErr) throw new Error(pErr.message);

    const profileByUser = new Map((profiles ?? []).map((p) => [p.user_id, p]));
    return {
      users: (access ?? []).map((a) => {
        const p = profileByUser.get(a.user_id);
        return {
          user_id: a.user_id,
          email: p?.email ?? "",
          full_name: p?.full_name ?? "",
          granted_at: a.created_at,
        };
      }),
    };
  });

const carrierAccessMutationSchema = z.object({
  user_id: z.string().uuid(),
  carrier_code: z.string().min(1).max(64),
});

export const addCarrierAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => carrierAccessMutationSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    await assertNotSuperAdminTarget(data.user_id, userId);

    const { error } = await supabaseAdmin
      .from("user_carrier_access")
      .upsert(
        { user_id: data.user_id, carrier_code: data.carrier_code, created_by: userId },
        { onConflict: "user_id,carrier_code" },
      );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const removeCarrierAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => carrierAccessMutationSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    await assertAdmin(supabase, userId);
    await assertNotSuperAdminTarget(data.user_id, userId);

    const { error } = await supabaseAdmin
      .from("user_carrier_access")
      .delete()
      .eq("user_id", data.user_id)
      .eq("carrier_code", data.carrier_code);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
