"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Menu,
  Ticket,
  User,
  Users,
} from "lucide-react";
import { SidebarContent } from "@/components/dashboard/sidebar";
import { Topbar } from "@/components/dashboard/topbar";
import { PresenceHeartbeat } from "@/components/dashboard/presence-heartbeat";
import { ToastProvider } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { usePresence } from "@/lib/use-presence";

const MOBILE_PRIMARY_ITEMS = [
  { href: "/dashboard", title: "Dashboard", icon: LayoutDashboard },
  { href: "/dashboard/tickets", title: "Tiket", icon: Ticket },
  { href: "/dashboard/users", title: "Pengguna", icon: Users },
  { href: "/dashboard/profile", title: "Profil", icon: User },
];

function isMobileNavActive(pathname, href) {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function DashboardShell({
  user,
  navGroups,
  canViewNotifications = false,
  initialNotifications = [],
  initialUnreadCount = 0,
  children,
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const shouldRenderMobileNav = usePresence(mobileOpen, 200);

  // Sinkronisasi akses realtime: saat pengguna kembali ke tab setelah
  // Super Admin mengubah role/menu, muat ulang payload server (sidebar &
  // halaman aktif) agar akses baru langsung ter-assign tanpa login ulang.
  useEffect(() => {
    let lastRefreshAt = 0;
    const refreshIfVisible = () => {
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastRefreshAt < 8000) return;
      lastRefreshAt = now;
      router.refresh();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") refreshIfVisible();
    };
    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [router]);

  const mobileItems = useMemo(() => {
    const permittedHrefs = new Set();
    for (const group of navGroups) {
      for (const item of group.items) {
        if (item.href) {
          permittedHrefs.add(item.href);
        }
        for (const child of item.children || []) {
          permittedHrefs.add(child.href);
        }
      }
    }

    return MOBILE_PRIMARY_ITEMS.filter((item) =>
      permittedHrefs.has(item.href)
    );
  }, [navGroups]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  return (
    <ToastProvider>
      <PresenceHeartbeat />
      <div className="flex min-h-screen bg-background text-foreground">
        {/* Desktop Sidebar */}
        <aside
          className={cn(
            "hidden shrink-0 border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out lg:block",
            collapsed ? "w-[74px]" : "w-60"
          )}
        >
          <div className="sticky top-0 h-screen">
            <SidebarContent
              navGroups={navGroups}
              pathname={pathname}
              user={user}
              collapsed={collapsed}
              onToggleCollapse={() => setCollapsed((prev) => !prev)}
            />
          </div>
        </aside>

        {/* Mobile Drawer Sidebar */}
        {shouldRenderMobileNav ? (
          <div
            className={cn(
              "fixed inset-0 z-50 flex lg:hidden",
              !mobileOpen && "pointer-events-none"
            )}
          >
            <button
              type="button"
              aria-label="Tutup latar sidebar"
              onClick={() => setMobileOpen(false)}
              className={cn(
                "fixed inset-0 bg-slate-950/35 backdrop-blur-[2px]",
                mobileOpen
                  ? "animate-in fade-in-0 duration-200 ease-out"
                  : "animate-out fade-out-0 duration-200 ease-out fill-mode-forwards"
              )}
            />
            <aside
              role="dialog"
              aria-modal="true"
              aria-label="Menu navigasi"
              className={cn(
                "relative z-10 h-full w-72 max-w-[85vw] border-r border-sidebar-border bg-sidebar shadow-xl",
                mobileOpen
                  ? "animate-in slide-in-from-left duration-200 ease-out"
                  : "animate-out slide-out-to-left duration-200 ease-out fill-mode-forwards"
              )}
            >
              <SidebarContent
                navGroups={navGroups}
                pathname={pathname}
                user={user}
                onNavigate={() => setMobileOpen(false)}
              />
            </aside>
          </div>
        ) : null}

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar
            pathname={pathname}
            user={user}
            navGroups={navGroups}
            onOpenMobile={() => setMobileOpen(true)}
            canViewNotifications={canViewNotifications}
            initialNotifications={initialNotifications}
            initialUnreadCount={initialUnreadCount}
          />

          <main className="flex-1 overflow-x-clip px-3.5 pt-4 pb-22 sm:px-6 sm:py-6 lg:px-8 lg:pb-8">
            <div className="mx-auto w-full max-w-7xl">{children}</div>
          </main>
        </div>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Navigasi cepat seluler"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/90 lg:hidden"
        >
          <div className="mx-auto flex h-16 max-w-lg items-center justify-around px-1">
            {mobileItems.map((item) => {
              const Icon = item.icon;
              const active = isMobileNavActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors",
                    active
                      ? "text-primary font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-7 w-11 items-center justify-center rounded-full transition-colors",
                      active && "bg-brand-soft text-primary"
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <span className="truncate">{item.title}</span>
                </Link>
              );
            })}

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Menu lainnya"
              className="flex min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <span className="flex h-7 w-11 items-center justify-center rounded-full">
                <Menu className="size-4" />
              </span>
              <span className="truncate">Menu</span>
            </button>
          </div>
        </nav>
      </div>
    </ToastProvider>
  );
}
