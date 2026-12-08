import { hasAnyPermission, hasPermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";

const SIDEBAR_GROUPS = [
  {
    id: "dashboard",
    label: "Ringkasan",
    items: [
      {
        title: "Dashboard",
        href: "/dashboard",
        icon: "LayoutDashboard",
        permissions: [PERMISSIONS.DASHBOARD_VIEW],
      },
    ],
  },
  {
    id: "operasional",
    label: "Operasional",
    items: [
      {
        title: "Manajemen Tiket",
        href: "/dashboard/tickets",
        icon: "Ticket",
        permissions: [
          PERMISSIONS.TICKETS_VIEW,
          PERMISSIONS.TICKETS_VIEW_ASSIGNED,
        ],
      },
      {
        title: "Data Pelanggan",
        href: "/dashboard/customers",
        icon: "UserCheck",
        permissions: [PERMISSIONS.CUSTOMERS_VIEW],
      },
      {
        title: "Reseller",
        href: "/dashboard/resellers",
        icon: "Store",
        permissions: [PERMISSIONS.RESELLERS_VIEW],
      },
      {
        title: "Area",
        href: "/dashboard/areas",
        icon: "MapPin",
        permissions: [PERMISSIONS.AREAS_VIEW],
      },
      {
        title: "Paket Internet",
        href: "/dashboard/packages",
        icon: "Wifi",
        permissions: [PERMISSIONS.SERVICES_VIEW],
      },
      {
        title: "Layanan",
        href: "/dashboard/services",
        icon: "ListChecks",
        permissions: [PERMISSIONS.SERVICES_VIEW],
      },
    ],
  },
  {
    id: "inventory",
    label: "Inventory",
    items: [
      {
        title: "Material & Stok",
        href: "/dashboard/inventory",
        icon: "Package",
        permissions: [PERMISSIONS.INVENTORY_VIEW],
        children: [
          {
            title: "Data Material & Stok",
            href: "/dashboard/inventory",
            exact: true,
            permissions: [PERMISSIONS.INVENTORY_VIEW],
          },
          {
            title: "Kategori Material",
            href: "/dashboard/inventory/categories",
            permissions: [PERMISSIONS.INVENTORY_VIEW],
          },
          {
            title: "Lokasi Stok",
            href: "/dashboard/inventory/locations",
            permissions: [PERMISSIONS.INVENTORY_VIEW],
          },
          {
            title: "Mutasi & Riwayat",
            href: "/dashboard/inventory/mutations",
            permissions: [PERMISSIONS.INVENTORY_VIEW],
          },
        ],
      },
    ],
  },
  {
    id: "sistem",
    label: "Akses & Sistem",
    items: [
      {
        title: "Pengguna & Akses",
        href: "/dashboard/users",
        icon: "Users",
        permissions: [PERMISSIONS.USERS_VIEW, PERMISSIONS.ROLES_VIEW],
        children: [
          {
            title: "Daftar Pengguna",
            href: "/dashboard/users",
            permissions: [PERMISSIONS.USERS_VIEW],
          },
          {
            title: "Role & Permission",
            href: "/dashboard/roles",
            permissions: [PERMISSIONS.ROLES_VIEW],
          },
        ],
      },
    ],
  },
  {
    id: "akun",
    label: "Akun",
    items: [
      {
        title: "Profil Saya",
        href: "/dashboard/profile",
        icon: "User",
        permissions: null,
      },
    ],
  },
];

const PLANNED_MODULES = [
  {
    group: "OPERASIONAL",
    name: "Manajemen Tiket",
    description: "Laporan Khusus, Instalasi, Maintenance, dan Terminasi",
    permissions: [PERMISSIONS.TICKETS_VIEW, PERMISSIONS.TICKETS_VIEW_ASSIGNED],
    href: "/dashboard/tickets",
  },
  {
    group: "OPERASIONAL",
    name: "Data Pelanggan",
    description: "Pelanggan, nomor WhatsApp, alamat, dan paket",
    permissions: [PERMISSIONS.CUSTOMERS_VIEW],
    href: "/dashboard/customers",
  },
  {
    group: "OPERASIONAL",
    name: "Reseller",
    description: "Reseller ISP beserta area penanggung jawab",
    permissions: [PERMISSIONS.RESELLERS_VIEW],
    href: "/dashboard/resellers",
  },
  {
    group: "OPERASIONAL",
    name: "Area / Kode Area",
    description: "Kode wilayah untuk pelanggan dan reseller",
    permissions: [PERMISSIONS.AREAS_VIEW],
    href: "/dashboard/areas",
  },
  {
    group: "OPERASIONAL",
    name: "Paket Internet",
    description: "Katalog paket internet untuk pelanggan dan instalasi",
    permissions: [PERMISSIONS.SERVICES_VIEW],
    href: "/dashboard/packages",
  },
  {
    group: "OPERASIONAL",
    name: "Layanan",
    description: "Master layanan/kendala per jenis tiket",
    permissions: [PERMISSIONS.SERVICES_VIEW],
    href: "/dashboard/services",
  },
  {
    group: "OPERASIONAL",
    name: "Data Mitra",
    description: "Mitra sales dan pelaksana lapangan",
    permissions: [PERMISSIONS.PARTNERS_VIEW],
  },
  {
    group: "OPERASIONAL",
    name: "Data Teknisi",
    description: "Ringkasan beban tugas dan status teknisi",
    permissions: [PERMISSIONS.TECHNICIANS_VIEW],
  },
  {
    group: "INVENTORY",
    name: "Material & Stok",
    description: "Kategori, barang, lokasi stok, mutasi, dan pemakaian",
    permissions: [PERMISSIONS.INVENTORY_VIEW],
    href: "/dashboard/inventory",
  },
  {
    group: "LAPORAN",
    name: "Laporan Operasional",
    description: "Rekap bulanan dan export format perusahaan",
    permissions: [PERMISSIONS.REPORTS_OPERATIONAL_VIEW],
  },
  {
    group: "LAPORAN",
    name: "Arsip Keuangan",
    description: "Penyimpanan laporan keuangan bulanan (khusus ADMIN)",
    permissions: [PERMISSIONS.FINANCE_REPORTS_VIEW],
  },
  {
    group: "SISTEM",
    name: "Manajemen Pengguna",
    description: "Kelola akun pengguna internal dan reset password",
    permissions: [PERMISSIONS.USERS_VIEW],
    href: "/dashboard/users",
  },
  {
    group: "SISTEM",
    name: "Role & Permission",
    description: "Pengaturan hak akses berbasis role",
    permissions: [PERMISSIONS.ROLES_VIEW],
    href: "/dashboard/roles",
  },
  {
    group: "SISTEM",
    name: "Audit Log",
    description: "Riwayat aktivitas administratif sistem",
    permissions: [PERMISSIONS.AUDIT_LOGS_VIEW],
  },
];

function filterNavItem(item, user) {
  if (item.permissions && !hasAnyPermission(user, item.permissions)) {
    return null;
  }

  if (Array.isArray(item.children) && item.children.length > 0) {
    const visibleChildren = item.children.filter(
      (child) => !child.permissions || hasAnyPermission(user, child.permissions)
    );
    if (visibleChildren.length === 0) {
      return null;
    }
    return {
      ...item,
      children: visibleChildren,
    };
  }

  return item;
}

export function getDashboardNavGroups(user) {
  return SIDEBAR_GROUPS.map((group) => ({
    id: group.id,
    label: group.label,
    items: group.items
      .map((item) => filterNavItem(item, user))
      .filter(Boolean),
  })).filter((group) => group.items.length > 0);
}

export function getPermittedModulesOverview(user) {
  return PLANNED_MODULES.filter((mod) =>
    hasAnyPermission(user, mod.permissions)
  ).map((mod) => ({
    group: mod.group,
    name: mod.name,
    description: mod.description,
    href: mod.href || null,
    isReady: Boolean(mod.href),
  }));
}

export function getPageTitleFromPath(pathname) {
  if (pathname === "/dashboard") return "Dashboard";
  if (pathname === "/dashboard/tickets") return "Manajemen Tiket";
  if (pathname === "/dashboard/tickets/new") return "Tiket Baru";
  if (pathname.startsWith("/dashboard/tickets/") && pathname.endsWith("/edit"))
    return "Edit Tiket";
  if (pathname.startsWith("/dashboard/tickets/")) return "Detail Tiket";
  if (pathname === "/dashboard/customers") return "Data Pelanggan";
  if (pathname.startsWith("/dashboard/customers/")) return "Detail Pelanggan";
  if (pathname === "/dashboard/resellers") return "Reseller";
  if (pathname === "/dashboard/areas") return "Area / Kode Area";
  if (pathname === "/dashboard/packages") return "Paket Internet";
  if (pathname === "/dashboard/services") return "Layanan";
  if (pathname === "/dashboard/inventory") return "Data Material & Stok";
  if (pathname === "/dashboard/inventory/categories") return "Kategori Material";
  if (pathname === "/dashboard/inventory/locations") return "Lokasi Stok";
  if (pathname === "/dashboard/inventory/mutations") return "Mutasi & Riwayat Stok";
  if (pathname === "/dashboard/users") return "Pengguna";
  if (pathname.startsWith("/dashboard/users/")) return "Detail Pengguna";
  if (pathname === "/dashboard/roles") return "Role & Permission";
  if (pathname === "/dashboard/profile") return "Profil Saya";
  if (pathname.startsWith("/dashboard/")) return "Dashboard";
  return "Dashboard";
}

export function getBreadcrumbsFromPath(pathname) {
  const crumbs = [{ label: "Dashboard", href: "/dashboard" }];

  if (pathname === "/dashboard") {
    return crumbs;
  }

  if (pathname === "/dashboard/tickets") {
    crumbs.push({
      label: "Manajemen Tiket",
      href: "/dashboard/tickets",
    });
    return crumbs;
  }

  if (pathname === "/dashboard/tickets/new") {
    crumbs.push(
      { label: "Manajemen Tiket", href: "/dashboard/tickets" },
      { label: "Tiket Baru", href: "/dashboard/tickets/new" }
    );
    return crumbs;
  }

  if (pathname.startsWith("/dashboard/tickets/") && pathname.endsWith("/edit")) {
    const detailPath = pathname.replace(/\/edit$/, "");
    crumbs.push(
      { label: "Manajemen Tiket", href: "/dashboard/tickets" },
      { label: "Detail Tiket", href: detailPath },
      { label: "Edit Tiket", href: pathname }
    );
    return crumbs;
  }

  if (pathname.startsWith("/dashboard/tickets/")) {
    crumbs.push(
      { label: "Manajemen Tiket", href: "/dashboard/tickets" },
      { label: "Detail Tiket", href: pathname }
    );
    return crumbs;
  }

  if (pathname === "/dashboard/customers") {
    crumbs.push({ label: "Data Pelanggan", href: "/dashboard/customers" });
    return crumbs;
  }

  if (pathname.startsWith("/dashboard/customers/")) {
    crumbs.push(
      { label: "Data Pelanggan", href: "/dashboard/customers" },
      { label: "Detail Pelanggan", href: pathname }
    );
    return crumbs;
  }

  if (pathname === "/dashboard/resellers") {
    crumbs.push({ label: "Reseller", href: "/dashboard/resellers" });
    return crumbs;
  }

  if (pathname === "/dashboard/areas") {
    crumbs.push({ label: "Area / Kode Area", href: "/dashboard/areas" });
    return crumbs;
  }

  if (pathname === "/dashboard/packages") {
    crumbs.push({ label: "Paket Internet", href: "/dashboard/packages" });
    return crumbs;
  }

  if (pathname === "/dashboard/services") {
    crumbs.push({ label: "Layanan", href: "/dashboard/services" });
    return crumbs;
  }

  if (pathname === "/dashboard/inventory") {
    crumbs.push({ label: "Material & Stok", href: "/dashboard/inventory" });
    return crumbs;
  }

  if (pathname === "/dashboard/inventory/categories") {
    crumbs.push(
      { label: "Material & Stok", href: "/dashboard/inventory" },
      { label: "Kategori Material", href: "/dashboard/inventory/categories" }
    );
    return crumbs;
  }

  if (pathname === "/dashboard/inventory/locations") {
    crumbs.push(
      { label: "Material & Stok", href: "/dashboard/inventory" },
      { label: "Lokasi Stok", href: "/dashboard/inventory/locations" }
    );
    return crumbs;
  }

  if (pathname === "/dashboard/inventory/mutations") {
    crumbs.push(
      { label: "Material & Stok", href: "/dashboard/inventory" },
      { label: "Mutasi & Riwayat", href: "/dashboard/inventory/mutations" }
    );
    return crumbs;
  }

  if (pathname === "/dashboard/users") {
    crumbs.push({ label: "Manajemen Pengguna", href: "/dashboard/users" });
    return crumbs;
  }

  if (pathname.startsWith("/dashboard/users/")) {
    crumbs.push(
      { label: "Manajemen Pengguna", href: "/dashboard/users" },
      { label: "Detail Pengguna", href: pathname }
    );
    return crumbs;
  }

  if (pathname === "/dashboard/roles") {
    crumbs.push({ label: "Role & Permission", href: "/dashboard/roles" });
    return crumbs;
  }

  if (pathname === "/dashboard/profile") {
    crumbs.push({ label: "Profil Saya", href: "/dashboard/profile" });
    return crumbs;
  }

  return crumbs;
}

export function canAccessFinanceArchive(user) {
  return hasPermission(user, PERMISSIONS.FINANCE_REPORTS_VIEW);
}
