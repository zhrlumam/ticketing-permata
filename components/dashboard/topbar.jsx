"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Menu, Search } from "lucide-react";
import { NotificationDropdown } from "@/components/dashboard/notification-dropdown";
import { ProfileDropdown } from "@/components/dashboard/profile-dropdown";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import {
  getBreadcrumbsFromPath,
  getPageTitleFromPath,
} from "@/lib/dashboard-navigation";

export function Topbar({
  pathname,
  user,
  navGroups,
  onOpenMobile,
  canViewNotifications,
  initialNotifications,
  initialUnreadCount,
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);

  const pageTitle = getPageTitleFromPath(pathname);
  const breadcrumbs = getBreadcrumbsFromPath(pathname);

  const searchableItems = useMemo(() => {
    const flat = [];
    for (const group of navGroups) {
      for (const item of group.items) {
        if (Array.isArray(item.children) && item.children.length > 0) {
          for (const child of item.children) {
            flat.push({
              title: child.title,
              group: group.label,
              href: child.href,
            });
          }
        } else {
          flat.push({
            title: item.title,
            group: group.label,
            href: item.href,
          });
        }
      }
    }
    return flat;
  }, [navGroups]);

  const filteredRoutes = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return searchableItems;
    return searchableItems.filter(
      (entry) =>
        entry.title.toLowerCase().includes(trimmed) ||
        entry.group.toLowerCase().includes(trimmed)
    );
  }, [query, searchableItems]);

  function handleSelectRoute(href) {
    setQuery("");
    setSearchFocused(false);
    router.push(href);
  }

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2.5 border-b border-border bg-card/95 px-3.5 backdrop-blur supports-[backdrop-filter]:bg-card/90 sm:h-16 sm:px-6">
      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Buka menu navigasi"
          className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border bg-card text-foreground transition hover:border-primary/40 hover:bg-brand-soft/40 lg:hidden"
        >
          <Menu className="size-4" />
        </button>

        <div className="min-w-0">
          {breadcrumbs.length > 1 ? (
            <nav
              aria-label="Breadcrumb"
              className="hidden items-center gap-1 text-[11px] text-muted-foreground sm:flex"
            >
              {breadcrumbs.map((crumb, index) => {
                const isLast = index === breadcrumbs.length - 1;
                return (
                  <span
                    key={`${crumb.href}-${crumb.label}`}
                    className="flex min-w-0 items-center gap-1"
                  >
                    {index > 0 ? (
                      <ChevronRight className="size-3 shrink-0 text-muted-foreground/60" />
                    ) : null}
                    {isLast ? (
                      <span className="truncate font-medium text-primary">
                        {crumb.label}
                      </span>
                    ) : (
                      <Link
                        href={crumb.href}
                        className="truncate transition-colors hover:text-primary"
                      >
                        {crumb.label}
                      </Link>
                    )}
                  </span>
                );
              })}
            </nav>
          ) : null}

          <h1 className="font-heading truncate text-base font-semibold leading-tight text-foreground sm:text-lg">
            {pageTitle}
          </h1>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {/* Quick Navigation Search */}
        {searchableItems.length > 1 ? (
          <div className="relative hidden sm:block">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari menu..."
              aria-label="Cari menu navigasi"
              className="h-9 w-36 rounded-xl sm:w-44 border border-border bg-background pr-3 pl-8 font-sans text-xs text-foreground outline-none transition placeholder:text-muted-foreground focus:w-56 focus:border-primary focus:ring-3 focus:ring-primary/15"
            />

            {searchFocused ? (
              <div className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-[14px] border border-border bg-card p-1.5 shadow-[0_12px_32px_rgba(15,23,42,0.12)]">
                {filteredRoutes.length === 0 ? (
                  <p className="px-3 py-2.5 text-center text-xs text-muted-foreground">
                    Menu tidak ditemukan
                  </p>
                ) : (
                  filteredRoutes.map((entry) => (
                    <button
                      key={entry.href}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectRoute(entry.href);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition hover:bg-brand-soft hover:text-primary"
                    >
                      <span className="font-medium text-foreground">
                        {entry.title}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {entry.group}
                      </span>
                    </button>
                  ))
                )}
              </div>
            ) : null}
          </div>
        ) : null}

        <ThemeToggle />

        <NotificationDropdown
          canViewNotifications={canViewNotifications}
          initialNotifications={initialNotifications}
          initialUnreadCount={initialUnreadCount}
        />

        <ProfileDropdown user={user} />
      </div>
    </header>
  );
}
