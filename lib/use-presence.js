"use client";

import { useEffect, useState } from "react";

/**
 * Menjaga elemen overlay tetap ter-mount selama animasi keluar selesai.
 * `open` mengontol animasi masuk/keluar, `duration` harus sama dengan durasi
 * animasi keluar (ms).
 */
export function usePresence(open, duration = 150) {
  const [mounted, setMounted] = useState(Boolean(open));

  useEffect(() => {
    if (open) {
      if (mounted) return undefined;
      const frame = requestAnimationFrame(() => setMounted(true));
      return () => cancelAnimationFrame(frame);
    }

    if (!mounted) return undefined;
    const timer = setTimeout(() => setMounted(false), duration);
    return () => clearTimeout(timer);
  }, [open, mounted, duration]);

  return open || mounted;
}
