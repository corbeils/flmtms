import { Outlet, Link, createRootRoute, HeadContent, Scripts, useRouter, useLocation } from "@tanstack/react-router";
import { useEffect } from "react";
import { AuthProvider, useAuth } from "@/lib/auth";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { LayoutDashboard, Package, Plus, LogOut, Users, Truck, ShieldCheck, BookOpen, FileSpreadsheet, Ship, CalendarRange } from "lucide-react";
import { useIsAdmin, useIsFives } from "@/lib/use-is-admin";
import appCss from "../styles.css?url";
import fivesLogo from "@/assets/fives-logo.png";

const PUBLIC_ROUTES = ["/auth"];

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "FIVES LINÉ TMS — Manufacturing Transport Management" },
      { name: "description", content: "Track and manage shipments across FedEx, UPS, FedEx Freight, Clasquin and Transport BTI." },
      { property: "og:title", content: "FIVES LINÉ TMS — Manufacturing Transport Management" },
      { name: "twitter:title", content: "FIVES LINÉ TMS — Manufacturing Transport Management" },
      { property: "og:description", content: "Track and manage shipments across FedEx, UPS, FedEx Freight, Clasquin and Transport BTI." },
      { name: "twitter:description", content: "Track and manage shipments across FedEx, UPS, FedEx Freight, Clasquin and Transport BTI." },
      { name: "twitter:card", content: "summary" },
      { property: "og:type", content: "website" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  return (
    <AuthProvider>
      <AppShell />
      <Toaster richColors position="top-right" />
    </AuthProvider>
  );
}

function AppShell() {
  const { user, loading, signOut } = useAuth();
  const { isAdmin } = useIsAdmin();
  const { isFives, loading: fivesLoading } = useIsFives();
  const location = useLocation();
  const router = useRouter();
  const isPublic = PUBLIC_ROUTES.some((r) => location.pathname.startsWith(r));

  useEffect(() => {
    if (loading) return;
    if (!user && !isPublic) {
      router.navigate({ to: "/auth" });
    } else if (user && isPublic) {
      router.navigate({ to: "/" });
    }
  }, [user, loading, isPublic, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (isPublic || !user) {
    return <Outlet />;
  }

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar */}
      <aside className="hidden md:flex md:w-64 flex-col bg-sidebar text-sidebar-foreground">
        <div className="flex items-center gap-3 px-6 py-5 border-b border-sidebar-border">
          <img src={fivesLogo} alt="Fives" className="h-10 w-10 object-contain" />
          <div>
            <div className="text-sm font-semibold tracking-tight">FIVES LINÉ TMS</div>
            <div className="text-xs text-sidebar-foreground/60">Transport control</div>
          </div>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1">
          <SidebarLink to="/" icon={<LayoutDashboard className="h-4 w-4" />} label="Dashboard" />
          <SidebarLink to="/shipments" icon={<Package className="h-4 w-4" />} label="Shipments" />
          {!fivesLoading && !isFives && (
            <SidebarLink to="/shipments/new" icon={<Plus className="h-4 w-4" />} label="New shipment" />
          )}
          <SidebarLink to="/loadboard" icon={<CalendarRange className="h-4 w-4" />} label="Loadboard" />
          {isAdmin && (
            <>
              <SidebarLink to="/carriers" icon={<Truck className="h-4 w-4" />} label="Carriers" />
              <SidebarLink to="/users" icon={<Users className="h-4 w-4" />} label="Users" />
            </>
          )}
          {(isAdmin || (!fivesLoading && isFives)) && (
            <>
              <SidebarLink to="/sop" icon={<BookOpen className="h-4 w-4" />} label="SOP" />
              <SidebarLink to="/shipping-procedure" icon={<Ship className="h-4 w-4" />} label="Project" />
              <SidebarLink to="/customs-tariff" icon={<FileSpreadsheet className="h-4 w-4" />} label="Customs Tariff" />
            </>
          )}
        </nav>
        <div className="p-3 border-t border-sidebar-border">
          <div className="px-3 py-2 text-xs text-sidebar-foreground/60 truncate">{user.email}</div>
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            onClick={() => signOut()}
          >
            <LogOut className="h-4 w-4 mr-2" />
            Sign out
          </Button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="md:hidden fixed top-0 inset-x-0 z-40 flex items-center justify-between bg-sidebar text-sidebar-foreground px-4 py-3 border-b border-sidebar-border">
        <Link to="/" className="flex items-center gap-2">
          <img src={fivesLogo} alt="Fives" className="h-8 w-8 object-contain" />
          <span className="font-semibold tracking-tight">FIVES LINÉ TMS</span>
        </Link>
        <Button variant="ghost" size="sm" className="text-sidebar-foreground" onClick={() => signOut()}>
          <LogOut className="h-4 w-4" />
        </Button>
      </div>

      <main className="flex-1 md:pl-0 pt-14 md:pt-0">
        <div className={`md:hidden fixed bottom-0 inset-x-0 z-40 grid ${!fivesLoading && isFives ? "grid-cols-2" : "grid-cols-3"} bg-sidebar text-sidebar-foreground border-t border-sidebar-border`}>
          <BottomLink to="/" icon={<LayoutDashboard className="h-4 w-4" />} label="Home" />
          <BottomLink to="/shipments" icon={<Package className="h-4 w-4" />} label="Shipments" />
          {!fivesLoading && !isFives && <BottomLink to="/shipments/new" icon={<Plus className="h-4 w-4" />} label="New" />}
        </div>
        <div className="pb-16 md:pb-0">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

function SidebarLink({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <Link
      to={to}
      activeOptions={{ exact: to === "/" }}
      className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
      activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground" }}
    >
      {icon}
      {label}
    </Link>
  );
}

function BottomLink({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <Link
      to={to}
      activeOptions={{ exact: to === "/" }}
      className="flex flex-col items-center gap-1 py-2 text-xs text-sidebar-foreground/70"
      activeProps={{ className: "text-sidebar-primary" }}
    >
      {icon}
      {label}
    </Link>
  );
}
