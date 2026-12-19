"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  FolderTree,
  MapPin,
  Package,
  Ruler,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { canAccessInventoryPath } from "@/lib/inventory-access";

const TABS = [
  {
    href: "/dashboard/inventory",
    label: "Data Material & Stok",
    icon: Package,
    exact: true,
  },
  {
    href: "/dashboard/inventory/categories",
    label: "Kategori Material",
    icon: FolderTree,
  },
  {
    href: "/dashboard/inventory/units",
    label: "Satuan Material",
    icon: Ruler,
  },
  {
    href: "/dashboard/inventory/locations",
    label: "Gudang Stock",
    icon: MapPin,
  },
  {
    href: "/dashboard/inventory/mutations",
    label: "Mutasi & Riwayat",
    icon: ArrowLeftRight,
  },
];

export function InventorySubNav({ roleName }) {
  const pathname = usePathname();
  const visibleTabs = TABS.filter((tab) =>
    canAccessInventoryPath(roleName, tab.href)
  );

  return (
    <nav
      aria-label="Navigasi modul inventory"
      className="flex flex-wrap items-center gap-2 border-b border-border pb-3"
    >
      {visibleTabs.map((tab) => {
        const Icon = tab.icon;
        const active = tab.exact
          ? pathname === tab.href
          : pathname.startsWith(tab.href);

        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-10 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition sm:text-sm",
              active
                ? "bg-primary text-primary-foreground"
                : "border border-border bg-card text-foreground hover:border-primary/40 hover:bg-brand-soft/40"
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
