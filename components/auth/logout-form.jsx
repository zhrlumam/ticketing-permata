"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";

export function LogoutForm({ children, className }) {
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (isPending) return;

    setIsPending(true);
    try {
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
