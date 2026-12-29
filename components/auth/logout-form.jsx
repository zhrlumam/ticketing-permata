"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { getOrCreatePresenceClientId } from "@/lib/online-presence";

export function LogoutForm({ children, className }) {
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (isPending) return;

    setIsPending(true);
    try {
      // Lepas subscription push perangkat ini agar notifikasi akun lama tidak
      // tetap masuk setelah logout (terutama pada perangkat bersama).
      if (
        typeof window !== "undefined" &&
        "serviceWorker" in navigator &&
        "PushManager" in window
      ) {
        try {
          const registration = await navigator.serviceWorker.getRegistration();
          const existing =
            await registration?.pushManager?.getSubscription?.();
          if (existing) {
            await fetch("/api/push/unsubscribe", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ endpoint: existing.endpoint }),
              keepalive: true,
            }).catch(() => {});
            await existing.unsubscribe().catch(() => {});
          }
        } catch {
          // Kegagalan pelepasan push tidak boleh menghalangi logout.
        }
      }

      await fetch("/api/presence/offline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: getOrCreatePresenceClientId() }),
        keepalive: true,
      }).catch(() => {});
      await signOut({ redirect: false, redirectTo: "/login" });
      // Navigasi relatif di client agar origin + port aktif (termasuk di balik NAT) tetap terbawa.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/login");
      return;
    } catch {
      setIsPending(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={className}
      aria-busy={isPending}
    >
      {children}
    </form>
  );
}
