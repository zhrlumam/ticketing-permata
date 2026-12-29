"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  ChevronDown,
  ClipboardList,
  ChevronLeft,
  ChevronRight,
  Gauge,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Map,
  MapPin,
  Network,
  Package,
  Shield,
  Store,
  Ticket,
  User,
  UserCheck,
  Users,
  Wallet,
  Wifi,
  X,
} from "lucide-react";
import { BrandIdentity } from "@/components/shared/brand-identity";
import { BrandLogo } from "@/components/shared/brand-logo";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { LogoutForm } from "@/components/auth/logout-form";
import { cn } from "@/lib/utils";

const ICONS = {
  BarChart3,
  ClipboardList,
  Gauge,
  LayoutDashboard,
  ListChecks,
  Map,
  MapPin,
  Network,
  Package,
  Shield,
  Store,
  Ticket,
  User,
  UserCheck,
  Users,
  Wallet,
  Wifi,
};

function isRouteActive(pathname, href, exact = false) {
  if (href === "/dashboard" || exact) {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarGroupItem({ item, pathname, collapsed, onNavigate }) {
  const Icon = ICONS[item.icon] || LayoutDashboard;
  const hasChildren = Array.isArray(item.children) && item.children.length > 0;
  const childActive = hasChildren
    ? item.children.some((child) =>
        isRouteActive(pathname, child.href, Boolean(child.exact))
      )
    : false;
  const selfActive = isRouteActive(pathname, item.href, Boolean(item.exact));
  const [expanded, setExpanded] = useState(childActive);

  if (hasChildren && !collapsed) {
    const isOpen = expanded || childActive;
    return (
      <li>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={isOpen}
          className={cn(
            "flex min-h-10 w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
            childActive
              ? "bg-brand-soft text-primary"
              : "text-sidebar-foreground hover:bg-muted/70"
          )}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <Icon className="size-4 shrink-0" />
            <span className="truncate">{item.title}</span>
          </span>
          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-muted-foreground transition-transform",
              isOpen && "rotate-180"
            )}
          />
        </button>

        {isOpen ? (
          <ul className="mt-1 space-y-1 pl-4">
            {item.children.map((child) => {
              const active = isRouteActive(
                pathname,
                child.href,
                Boolean(child.exact)
              );
              return (
                <li key={child.href}>
                  <Link
                    href={child.href}
                    prefetch={false}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-9 items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium transition-colors",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-brand-soft/60 hover:text-primary"
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-1.5 rounded-full",
                        active ? "bg-primary-foreground" : "bg-muted-foreground/40"
                      )}
                    />
                    <span className="truncate">{child.title}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : null}
      </li>
    );
  }

  return (
    <li>
      <Link
        href={item.href}
        prefetch={false}
        onClick={onNavigate}
        title={collapsed ? item.title : undefined}
        aria-current={selfActive || childActive ? "page" : undefined}
        className={cn(
          "flex min-h-10 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
          collapsed && "justify-center px-2",
          selfActive || childActive
            ? "bg-primary text-primary-foreground"
            : "text-sidebar-foreground hover:bg-brand-soft/60 hover:text-primary"
        )}
      >
        <Icon className="size-4 shrink-0" />
        {!collapsed ? <span className="truncate">{item.title}</span> : null}
      </Link>
    </li>
  );
}

export function SidebarContent({
  navGroups,
  pathname,
  user,
  collapsed = false,
  onToggleCollapse,
  onNavigate,
}) {
  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      {/* Logo + Toggle/Close */}
      <div
        className={cn(
          "flex h-14 shrink-0 items-center border-b border-sidebar-border px-4 sm:h-16",
          collapsed ? "justify-center px-2" : "justify-between gap-2"
        )}
      >
        <Link
          href="/dashboard"
          onClick={onNavigate}
          aria-label={collapsed ? "PermataOps" : "PermataOps — Dashboard"}
          className={cn(
            "inline-flex items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            collapsed ? "justify-center" : "min-w-0"
          )}
        >
          {collapsed ? (
            <BrandLogo size={36} className="size-7" />
          ) : (
            <BrandIdentity size="md" showTagline={false} />
          )}
        </Link>

        {onNavigate ? (
          <button
            type="button"
            onClick={onNavigate}
            aria-label="Tutup menu"
            className="inline-flex size-9 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition hover:bg-muted hover:text-foreground lg:hidden"
          >
            <X className="size-4" />
          </button>
        ) : onToggleCollapse && !collapsed ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Ciutkan sidebar"
            title="Ciutkan sidebar"
            className="hidden size-8 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition hover:bg-muted hover:text-foreground lg:inline-flex"
          >
            <ChevronLeft className="size-4" />
          </button>
        ) : null}
      </div>

      {/* Expand button when collapsed */}
      {collapsed && onToggleCollapse ? (
        <div className="hidden justify-center border-b border-sidebar-border py-2 lg:flex">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Perluas sidebar"
            title="Perluas sidebar"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition hover:bg-brand-soft hover:text-primary"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      ) : null}

      {/* Navigation */}
      <nav
        aria-label="Navigasi dashboard"
        className="scrollbar-hide flex-1 space-y-5 overflow-y-auto px-3 py-4"
      >
        {navGroups.map((group) => (
          <div key={group.id}>
            {!collapsed ? (
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.label}
              </p>
            ) : (
              <div className="mx-auto my-2 h-px w-6 bg-border" />
            )}

            <ul className="space-y-1">
              {group.items.map((item) => (
                <SidebarGroupItem
                  key={item.href}
                  item={item}
                  pathname={pathname}
                  collapsed={collapsed}
                  onNavigate={onNavigate}
                />
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer User + Logout */}
      <div className="border-t border-sidebar-border p-3">
        <Link
          href="/dashboard/profile"
          onClick={onNavigate}
          title={collapsed ? `${user.name} (${user.roleName})` : undefined}
          className={cn(
            "mb-2 flex items-center gap-2.5 rounded-xl p-2 transition-colors hover:bg-brand-soft/60",
            collapsed && "justify-center"
          )}
        >
          <UserAvatar
            name={user.name}
            avatarUrl={user.avatarUrl}
            className="size-8 rounded-xl"
          />
          {!collapsed ? (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-foreground">
                {user.name}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {user.roleName}
              </p>
            </div>
          ) : null}
        </Link>

        <LogoutForm>
          <Button
            type="submit"
            variant="outline"
            size="sm"
            title={collapsed ? "Keluar" : undefined}
            className={cn(
              "w-full",
              collapsed ? "justify-center px-0" : "justify-start gap-2"
            )}
          >
            <LogOut className="size-4" />
            {!collapsed ? <span>Keluar</span> : null}
          </Button>
        </LogoutForm>
      </div>
    </div>
  );
}
