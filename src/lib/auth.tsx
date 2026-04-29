import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Set up listener FIRST.
    // Only swap the user object when the user id actually changes — token
    // refreshes (e.g. when the tab regains focus) otherwise produce a brand
    // new `user` object reference that retriggers every `useEffect([user])`
    // downstream and unmounts forms that hold local state.
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setUser((prev) => {
        const next = newSession?.user ?? null;
        if (prev?.id === next?.id) return prev;
        return next;
      });
    });

    // Then fetch existing session
    supabase.auth.getSession().then(({ data: { session: existing } }) => {
      setSession(existing);
      setUser((prev) => {
        const next = existing?.user ?? null;
        if (prev?.id === next?.id) return prev;
        return next;
      });
      setLoading(false);
    });

    // Patch fetch globally to attach the Supabase token to TanStack server-fn calls.
    // useServerFn does not propagate auth headers automatically.
    if (typeof window !== "undefined" && !(window as unknown as { __sbFetchPatched?: boolean }).__sbFetchPatched) {
      const originalFetch = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        try {
          const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
          if (url && (url.includes("/_serverFn/") || url.startsWith("/_serverFn"))) {
            const { data: { session: s } } = await supabase.auth.getSession();
            const token = s?.access_token;
            if (token) {
              const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
              if (!headers.has("authorization")) headers.set("authorization", `Bearer ${token}`);
              return originalFetch(input, { ...init, headers });
            }
          }
        } catch {
          // fall through to normal fetch
        }
        return originalFetch(input, init);
      };
      (window as unknown as { __sbFetchPatched?: boolean }).__sbFetchPatched = true;
    }

    return () => subscription.subscription.unsubscribe();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        signOut: async () => {
          await supabase.auth.signOut();
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
