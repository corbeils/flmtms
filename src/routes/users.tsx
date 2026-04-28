import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/lib/auth";
import { useIsAdmin } from "@/lib/use-is-admin";
import {
  listUsers,
  createUser,
  setUserRole,
  resetUserPassword,
  setUserActive,
  deleteUser,
} from "@/lib/admin-server";
import {
  UserPlus,
  KeyRound,
  Trash2,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";

export const Route = createFileRoute("/users")({
  component: UsersPage,
  head: () => ({ meta: [{ title: "Users — FIVES LINÉ TMS" }] }),
});

type Role = "admin" | "carrier" | "fives";

interface ManagedUser {
  user_id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  created_at: string;
  last_sign_in_at: string | null;
  banned_until: string | null;
  roles: Role[];
  is_super_admin: boolean;
}

function getAuthHeaders() {
  return import("@/integrations/supabase/client").then(async ({ supabase }) => {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token
      ? { Authorization: `Bearer ${data.session.access_token}` }
      : {};
  });
}

function UsersPage() {
  const { user } = useAuth();
  const { isAdmin, loading: roleLoading } = useIsAdmin();
  const router = useRouter();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!roleLoading && !isAdmin) {
      toast.error("Admins only");
      router.navigate({ to: "/" });
    }
  }, [isAdmin, roleLoading, router]);

  async function refresh() {
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await listUsers({ headers } as any);
      setUsers(res.users as ManagedUser[]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load users");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (isAdmin) refresh();
  }, [isAdmin]);

  if (roleLoading || !isAdmin) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto">
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-muted-foreground" />
            <h1 className="text-2xl font-semibold tracking-tight">User management</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Provision accounts, assign roles, reset passwords and control access.
          </p>
        </div>
        <CreateUserDialog onCreated={refresh} />
      </div>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-12 flex justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : users.length === 0 ? (
          <div className="p-12 text-center text-sm text-muted-foreground">No users yet.</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Last sign-in</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <UserRow
                  key={u.user_id}
                  user={u}
                  isSelf={u.user_id === user?.id}
                  onChange={refresh}
                />
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

function UserRow({
  user,
  isSelf,
  onChange,
}: {
  user: ManagedUser;
  isSelf: boolean;
  onChange: () => void;
}) {
  const role = (user.roles[0] ?? "carrier") as Role;
  const isBanned = !!user.banned_until && new Date(user.banned_until) > new Date();
  const active = user.is_active && !isBanned;
  const isSuperAdmin = user.user_id === "bd5b4853-b21a-4d3d-a043-e0954bbe739f";
  const locked = isSelf || isSuperAdmin;

  async function changeRole(next: Role) {
    if (next === role) return;
    try {
      const headers = await getAuthHeaders();
      await setUserRole({ headers, data: { user_id: user.user_id, role: next } } as any);
      toast.success("Role updated");
      onChange();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  async function toggleActive() {
    try {
      const headers = await getAuthHeaders();
      await setUserActive({
        headers,
        data: { user_id: user.user_id, is_active: !active },
      } as any);
      toast.success(active ? "User deactivated" : "User reactivated");
      onChange();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <TableRow>
      <TableCell>
        <div className="font-medium flex items-center gap-2">
          {user.full_name || "—"}
          {isSuperAdmin && (
            <Badge variant="secondary" className="text-[10px] uppercase tracking-wider">Super admin</Badge>
          )}
        </div>
        <div className="text-xs text-muted-foreground">{user.email}</div>
      </TableCell>
      <TableCell>
        <Select value={role} onValueChange={(v) => changeRole(v as Role)} disabled={locked}>
          <SelectTrigger className="w-36 h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="admin">Admin</SelectItem>
            <SelectItem value="carrier">Carrier</SelectItem>
            <SelectItem value="fives">Fives Liné</SelectItem>
          </SelectContent>
        </Select>
      </TableCell>
      <TableCell>
        {active ? (
          <Badge variant="secondary">Active</Badge>
        ) : (
          <Badge variant="outline" className="text-muted-foreground">
            Deactivated
          </Badge>
        )}
      </TableCell>
      <TableCell className="text-sm text-muted-foreground">
        {user.last_sign_in_at ? new Date(user.last_sign_in_at).toLocaleString() : "Never"}
      </TableCell>
      <TableCell className="text-right">
        <div className="inline-flex items-center gap-1">
          {isSuperAdmin && !isSelf ? (
            <span className="text-xs text-muted-foreground italic px-2">Protected account</span>
          ) : (
            <>
              <ResetPasswordDialog userId={user.user_id} email={user.email} />
              <Button
                variant="ghost"
                size="sm"
                onClick={toggleActive}
                disabled={locked}
                title={active ? "Deactivate" : "Reactivate"}
              >
                {active ? <ShieldAlert className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
              </Button>
              <DeleteUserDialog userId={user.user_id} email={user.email} disabled={locked} onDone={onChange} />
            </>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

const createFormSchema = z.object({
  email: z.string().email("Invalid email").max(255),
  password: z.string().min(8, "Min 8 characters").max(72),
  full_name: z.string().trim().max(100),
  role: z.enum(["admin", "carrier", "fives"]),
});

function CreateUserDialog({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<Role>("carrier");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = createFormSchema.safeParse({ email, password, full_name: fullName, role });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setBusy(true);
    try {
      const headers = await getAuthHeaders();
      await createUser({ headers, data: parsed.data } as any);
      toast.success("User created");
      setOpen(false);
      setEmail("");
      setPassword("");
      setFullName("");
      setRole("carrier");
      onCreated();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create user");
    } finally {
      setBusy(false);
    }
  }

  function genPassword() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$";
    const arr = new Uint32Array(14);
    crypto.getRandomValues(arr);
    setPassword(Array.from(arr, (n) => chars[n % chars.length]).join(""));
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus className="h-4 w-4 mr-2" />
          New user
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create user</DialogTitle>
          <DialogDescription>The user can sign in immediately with this password.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="cu-name">Full name</Label>
            <Input id="cu-name" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Jane Doe" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cu-email">Email</Label>
            <Input id="cu-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="user@fivesgroup.com" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cu-pw">Temporary password</Label>
            <div className="flex gap-2">
              <Input id="cu-pw" type="text" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" />
              <Button type="button" variant="outline" onClick={genPassword}>
                Generate
              </Button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <Select value={role} onValueChange={(v) => setRole(v as Role)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="carrier">Carrier</SelectItem>
                <SelectItem value="fives">Fives Liné</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              To grant access to a specific carrier instead, manage users from the Carriers page.
            </p>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Creating…" : "Create user"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordDialog({ userId, email }: { userId: string; email: string }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      toast.error("Min 8 characters");
      return;
    }
    setBusy(true);
    try {
      const headers = await getAuthHeaders();
      await resetUserPassword({
        headers,
        data: { user_id: userId, new_password: password },
      } as any);
      toast.success("Password updated");
      setOpen(false);
      setPassword("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" title="Reset password">
          <KeyRound className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Reset password</DialogTitle>
          <DialogDescription>Set a new password for {email}.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="rp-pw">New password</Label>
            <Input id="rp-pw" type="text" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Update password"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteUserDialog({
  userId,
  email,
  disabled,
  onDone,
}: {
  userId: string;
  email: string;
  disabled: boolean;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      const headers = await getAuthHeaders();
      await deleteUser({ headers, data: { user_id: userId } } as any);
      toast.success("User deleted");
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" disabled={disabled} title="Delete user">
          <Trash2 className="h-4 w-4 text-destructive" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this user?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently removes <span className="font-medium">{email}</span> and revokes all access.
            Shipments they created will remain. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={confirm} disabled={busy} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            {busy ? "Deleting…" : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
