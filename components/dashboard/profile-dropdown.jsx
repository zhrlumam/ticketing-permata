"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, LogOut, Shield, User } from "lucide-react";
import { RoleBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { LogoutForm } from "@/components/auth/logout-form";
import { cn } from "@/lib/utils";
import { usePresence } from "@/lib/use-presence";

export function ProfileDropdown({ user }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const shouldRenderMenu = usePresence(open, 160);

  useEffect(() => {
    if (!open) return undefined;
    function handleClickOutside(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Menu profil pengguna"
        className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-border bg-card px-2 text-left transition hover:border-primary/40 hover:bg-brand-soft/40 sm:h-9 sm:px-2.5"
      >
        <UserAvatar
          name={user.name}
          avatarUrl={user.avatarUrl}
          className="size-7"
        />
        <div className="hidden min-w-0 sm:block">
          <p className="max-w-32 truncate text-xs font-semibold leading-tight text-foreground">
            {user.name}
          </p>
          <p className="max-w-32 truncate text-[10px] font-medium leading-tight text-muted-foreground">
            {user.roleName}
          </p>
        </div>
        <ChevronDown
          className={cn(
            "hidden size-3.5 text-muted-foreground transition-transform duration-150 ease-out sm:block",
            open && "rotate-180"
          )}
        />
      </button>

      {shouldRenderMenu ? (
        <div
          role="menu"
          className={cn(
            "fixed inset-x-3 top-15 z-50 max-w-[calc(100vw-1.5rem)] origin-top-right overflow-hidden rounded-[14px] border border-border bg-card shadow-[0_14px_36px_rgba(15,23,42,0.12)] sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-64",
            open
              ? "animate-in fade-in-0 zoom-in-95 duration-150 ease-out"
              : "pointer-events-none animate-out fade-out-0 zoom-out-95 duration-150 ease-out fill-mode-forwards"
          )}
        >
          <div className="border-b border-border bg-muted/30 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <UserAvatar
                name={user.name}
                avatarUrl={user.avatarUrl}
                className="size-10"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">
                  {user.name}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {user.email}
                </p>
              </div>
            </div>
            <div className="mt-2">
              <RoleBadge roleName={user.roleName} />
            </div>
          </div>

          <div className="p-1.5">
            <Link
              href="/dashboard/profile"
              onClick={() => setOpen(false)}
              role="menuitem"
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground transition hover:bg-brand-soft hover:text-primary"
            >
              <User className="size-4 text-muted-foreground" />
              Profil &amp; Keamanan Akun
            </Link>

            <Link
              href="/dashboard"
              onClick={() => setOpen(false)}
              role="menuitem"
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground transition hover:bg-brand-soft hover:text-primary"
            >
              <Shield className="size-4 text-muted-foreground" />
              Ringkasan Operasional
            </Link>
          </div>

          <div className="border-t border-border p-1.5">
            <LogoutForm>
              <button
                type="submit"
                role="menuitem"
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-danger transition hover:bg-danger-soft"
              >
                <LogOut className="size-4" />
                Keluar dari Sistem
              </button>
            </LogoutForm>
          </div>
        </div>
      ) : null}
    </div>
  );
}
