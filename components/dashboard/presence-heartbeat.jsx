"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { HEARTBEAT_INTERVAL_MS } from "@/lib/online-presence";

/**
 * Mengirim heartbeat pengguna yang sedang login setiap 30 detik
 * beserta path halaman aktif saat ini.
 */
export function PresenceHeartbeat() {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    let cancelled = false;

    const sendHeartbeat = () => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.hidden) return;
      fetch("/api/presence/heartbeat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activePath: pathnameRef.current || "/dashboard" }),
        keepalive: true,
      }).catch(() => {});
    };

    sendHeartbeat();

    const intervalId = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (!document.hidden) {
        sendHeartbeat();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [pathname]);

  return null;
}
