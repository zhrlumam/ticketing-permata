"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Inbox, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { usePresence } from "@/lib/use-presence";

const TIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function formatTime(iso) {
  if (!iso) return "";
  return TIME_FORMATTER.format(new Date(iso));
}

export function NotificationDropdown({
  canViewNotifications,
  initialNotifications = [],
  initialUnreadCount = 0,
}) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(initialNotifications);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const containerRef = useRef(null);
  const shouldRenderDropdown = usePresence(open, 160);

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

  if (!canViewNotifications) {
    return null;
  }

  async function refreshNotifications() {
    setLoading(true);
    try {
      const response = await fetch("/api/notifications");
      const payload = await response.json().catch(() => null);
      if (response.ok && payload?.success) {
        setItems(payload.data);
        setUnreadCount(payload.unreadCount);
      } else {
        toast.error(payload?.message || "Gagal memuat notifikasi.");
      }
    } catch {
      toast.error("Gagal memuat notifikasi.");
    } finally {
      setLoading(false);
    }
  }

  function handleToggle() {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      refreshNotifications();
    }
  }

  async function handleMarkRead(id) {
    setUpdatingId(id);
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal memperbarui notifikasi.");
        return;
      }
      setItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, isRead: true } : item
        )
      );
      setUnreadCount(payload.unreadCount);
    } catch {
      toast.error("Gagal menghubungi server.");
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleMarkAllRead() {
    if (unreadCount === 0) return;
    setUpdatingId("all");
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        toast.error(payload.message || "Gagal menandai semua notifikasi.");
        return;
      }
      setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
      toast.success("Semua notifikasi ditandai sudah dibaca.");
    } catch {
      toast.error("Gagal menghubungi server.");
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Notifikasi"
        aria-expanded={open}
        className="relative inline-flex size-10 cursor-pointer items-center justify-center rounded-xl border border-border bg-card text-foreground transition hover:border-primary/40 hover:bg-brand-soft/50 sm:size-9"
      >
        <Bell className="size-4 text-muted-foreground" />
        {unreadCount > 0 ? (
          <span className="font-stat absolute -top-1 -right-1 flex min-w-4.5 items-center justify-center rounded-full bg-purple px-1 text-[10px] font-semibold text-white dark:text-slate-950">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
      </button>

      {shouldRenderDropdown ? (
        <div
          role="dialog"
          aria-label="Daftar notifikasi"
          className={cn(
            "fixed inset-x-3 top-15 z-50 max-w-[calc(100vw-1.5rem)] origin-top-right overflow-hidden rounded-[14px] border border-border bg-card shadow-[0_14px_36px_rgba(15,23,42,0.12)] sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-96",
            open
              ? "animate-in fade-in-0 zoom-in-95 duration-150 ease-out"
              : "pointer-events-none animate-out fade-out-0 zoom-out-95 duration-150 ease-out fill-mode-forwards"
          )}
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <p className="font-heading text-xs font-semibold text-foreground">
                Notifikasi
              </p>
              <p className="text-[11px] text-muted-foreground">
                {unreadCount > 0
                  ? `${unreadCount} belum dibaca`
                  : "Semua telah dibaca"}
              </p>
            </div>

            {unreadCount > 0 ? (
              <button
                type="button"
                disabled={updatingId === "all"}
                onClick={handleMarkAllRead}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-primary transition hover:bg-brand-soft disabled:opacity-50"
              >
                {updatingId === "all" ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <CheckCheck className="size-3.5" />
                )}
                Tandai semua
              </button>
            ) : null}
          </div>

          <div className="max-h-80 overflow-y-auto">
            {loading && items.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted-foreground">
                <Loader2 className="size-4 animate-spin text-primary" />
                Memuat notifikasi...
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-9 text-center">
                <div className="mb-2.5 flex size-10 items-center justify-center rounded-2xl bg-brand-soft text-primary">
                  <Inbox className="size-5" />
                </div>
                <p className="text-xs font-semibold text-foreground">
                  Belum ada notifikasi
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                  Pembaruan tiket dan penugasan terbaru untuk akun Anda akan
                  muncul di sini.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border/70">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className={cn(
                      "px-4 py-3 transition-colors",
                      !item.isRead ? "bg-brand-soft/35" : "bg-card"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-foreground">
                        {item.title}
                      </p>
                      {!item.isRead ? (
                        <button
                          type="button"
                          disabled={updatingId === item.id}
                          onClick={() => handleMarkRead(item.id)}
                          className="shrink-0 cursor-pointer text-[11px] font-medium text-primary hover:underline disabled:opacity-50"
                        >
                          {updatingId === item.id ? "..." : "Tandai dibaca"}
                        </button>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      {item.message}
                    </p>
                    <p className="mt-1 text-[10px] text-muted-foreground/80">
                      {formatTime(item.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-border bg-muted/35 px-4 py-2 text-center">
            <Link
              href="/dashboard/profile"
              onClick={() => setOpen(false)}
              className="text-[11px] font-medium text-primary hover:underline"
            >
              Lihat pengaturan akun &amp; hak akses
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
