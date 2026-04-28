import { supabaseAdmin } from "@/integrations/supabase/client.server";

/**
 * Server-side check for super admin status. Reads from the super_admin_users
 * table so the identity can be rotated without a code change.
 */
export async function isSuperAdminUser(userId: string): Promise<boolean> {
  if (!userId) return false;
  const { data, error } = await supabaseAdmin
    .from("super_admin_users" as any)
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return !!data;
}
