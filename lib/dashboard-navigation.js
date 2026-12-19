import { hasAnyPermission, hasPermission } from "@/lib/permissions";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";

const NAV_ITEMS = {
  dashboard: {
    title: "Dashboard",
    href: "/dashboard",
    icon: "LayoutDashboard",
    permissions: [PERMISSIONS.DASHBOARD_VIEW],
  },
  tickets: {
    title: "Manajemen Tiket",
    href: "/dashboard/tickets",
    icon: "Ticket",
    permissions: [
      PERMISSIONS.TICKETS_VIEW,
      PERMISSIONS.TICKETS_VIEW_ASSIGNED,
    ],
  },
  performance: {
    title: "Performa Tiket",
    href: "/dashboard/performance",
    icon: "BarChart3",
    permissions: [PERMISSIONS.TICKETS_PERFORMANCE_VIEW],
  },
  technicianPerformance: {
    title: "Performa Teknisi",
    href: "/dashboard/technician-performance",
    icon: "Gauge",
    permissions: [PERMISSIONS.TECHNICIANS_PERFORMANCE_VIEW],
  },
  nocPerformance: {
    title: "Performa NOC",
    href: "/dashboard/noc-performance",
    icon: "Gauge",
    permissions: [PERMISSIONS.NOC_PERFORMANCE_VIEW],
  },
  nocForm: {
    title: "Aktivitas",
    href: "/dashboard/noc-form",
    icon: "ClipboardList",
    permissions: [PERMISSIONS.NOC_REPORT_VIEW],
  },
  materialReport: {
    title: "Laporan Material",
    href: "/dashboard/reports/material-usage",
    icon: "BarChart3",
    permissions: [PERMISSIONS.REPORTS_MATERIAL_VIEW],
  },
  operationalReport: {
    title: "Laporan Operasional",
    href: "/dashboard/reports/operational",
    icon: "BarChart3",
    permissions: [PERMISSIONS.REPORTS_OPERATIONAL_VIEW],
  },
  revenueReport: {
    title: "Omset",
    href: "/dashboard/reports/revenue",
    icon: "Wallet",
    permissions: [PERMISSIONS.REPORTS_REVENUE_VIEW],
  },
  periodRecap: {
    title: "Rekap Periode",
    href: "/dashboard/reports/recap",
    icon: "ClipboardList",
    permissions: [PERMISSIONS.REPORTS_OPERATIONAL_VIEW],
    roles: [ROLES.HELPDESK],
  },
  customers: {
    title: "Data Pelanggan",
    href: "/dashboard/customers",
    icon: "UserCheck",
    permissions: [PERMISSIONS.CUSTOMERS_VIEW],
  },
  resellers: {
    title: "Reseller",
    href: "/dashboard/resellers",
    icon: "Store",
    permissions: [PERMISSIONS.RESELLERS_VIEW],
  },
  areas: {
    title: "Area",
    href: "/dashboard/areas",
    icon: "MapPin",
    permissions: [PERMISSIONS.AREAS_VIEW],
  },
  packages: {
    title: "Paket Internet",
    href: "/dashboard/packages",
    icon: "Wifi",
    permissions: [PERMISSIONS.SERVICES_VIEW],
  },
  services: {
    title: "Layanan",
    href: "/dashboard/services",
    icon: "ListChecks",
    permissions: [PERMISSIONS.SERVICES_VIEW],
  },
  odpTypes: {
    title: "Tipe ODP",
    href: "/dashboard/odp-types",
    icon: "Network",
    permissions: [PERMISSIONS.SERVICES_VIEW],
  },
  inventory: {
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
        title: "Satuan Material",
        href: "/dashboard/inventory/units",
        permissions: [PERMISSIONS.INVENTORY_VIEW],
      },
      {
        title: "Gudang Stock",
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
  technicianMaterial: {
    title: "Material",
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
        title: "Gudang Stock",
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
  networkMap: {
    title: "Peta Jaringan",
    href: "/dashboard/network-map",
    icon: "Map",
    permissions: [PERMISSIONS.NETWORK_MAP_VIEW],
  },
  pelangganWilayah: {
    title: "Pelanggan & Wilayah",
    href: "/dashboard/customers",
    icon: "UserCheck",
    permissions: [
      PERMISSIONS.CUSTOMERS_VIEW,
      PERMISSIONS.RESELLERS_VIEW,
      PERMISSIONS.AREAS_VIEW,
    ],
    children: [
      {
        title: "Data Pelanggan",
        href: "/dashboard/customers",
        permissions: [PERMISSIONS.CUSTOMERS_VIEW],
      },
      {
        title: "Reseller",
        href: "/dashboard/resellers",
        permissions: [PERMISSIONS.RESELLERS_VIEW],
      },
      {
        title: "Area",
        href: "/dashboard/areas",
        permissions: [PERMISSIONS.AREAS_VIEW],
      },
    ],
  },
  layananJaringan: {
    title: "Layanan & Jaringan",
    href: "/dashboard/packages",
    icon: "Network",
    permissions: [PERMISSIONS.SERVICES_VIEW],
    children: [
      {
        title: "Paket Internet",
        href: "/dashboard/packages",
        permissions: [PERMISSIONS.SERVICES_VIEW],
      },
      {
        title: "Layanan",
        href: "/dashboard/services",
        permissions: [PERMISSIONS.SERVICES_VIEW],
      },
      {
        title: "Tipe ODP",
        href: "/dashboard/odp-types",
        permissions: [PERMISSIONS.SERVICES_VIEW],
      },
    ],
  },
  usersAccess: {
    title: "Pengguna & Akses",
    href: "/dashboard/users",
    icon: "Users",
    permissions: [
      PERMISSIONS.USERS_VIEW,
      PERMISSIONS.ROLES_VIEW,
      PERMISSIONS.AUDIT_LOGS_VIEW,
    ],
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
      {
        title: "Audit Log",
        href: "/dashboard/audit-log",
        permissions: [PERMISSIONS.AUDIT_LOGS_VIEW],
      },
    ],
  },
};

const ROLE_SIDEBAR_GROUPS = {
  [ROLES.SUPER_ADMIN]: [
    { id: "ringkasan", label: "Ringkasan", items: [NAV_ITEMS.dashboard] },
    {
      id: "tiket",
      label: "Tiket",
      items: [NAV_ITEMS.tickets, NAV_ITEMS.technicianPerformance],
    },
    {
      id: "noc",
      label: "NOC",
      items: [NAV_ITEMS.nocPerformance, NAV_ITEMS.nocForm],
    },
    {
      id: "pelanggan",
      label: "Pelanggan & Wilayah",
      items: [NAV_ITEMS.pelangganWilayah],
    },
    {
      id: "layanan",
      label: "Layanan & Jaringan",
      items: [NAV_ITEMS.layananJaringan],
    },
    {
      id: "peta",
      label: "Peta Jaringan",
      items: [NAV_ITEMS.networkMap],
    },
    { id: "inventory", label: "Inventory", items: [NAV_ITEMS.inventory] },
    {
      id: "laporan",
      label: "Laporan",
      items: [
        NAV_ITEMS.operationalReport,
        NAV_ITEMS.materialReport,
        NAV_ITEMS.periodRecap,
        NAV_ITEMS.revenueReport,
      ],
    },
    {
      id: "sistem",
      label: "Akses & Sistem",
      items: [NAV_ITEMS.usersAccess],
    },
  ],
  [ROLES.DIREKTUR_KEUANGAN]: [
    { id: "ringkasan", label: "Ringkasan", items: [NAV_ITEMS.dashboard] },
    {
      id: "tiket",
      label: "Tiket",
      items: [NAV_ITEMS.tickets, NAV_ITEMS.technicianPerformance],
    },
    { id: "inventory", label: "Inventory", items: [NAV_ITEMS.inventory] },
    {
      id: "laporan",
      label: "Laporan",
      items: [
        NAV_ITEMS.revenueReport,
        NAV_ITEMS.operationalReport,
        NAV_ITEMS.materialReport,
        NAV_ITEMS.periodRecap,
      ],
    },
  ],
  [ROLES.DIREKTUR_OPERASIONAL]: [
    { id: "ringkasan", label: "Ringkasan", items: [NAV_ITEMS.dashboard] },
    {
      id: "tiket",
      label: "Tiket",
      items: [NAV_ITEMS.tickets, NAV_ITEMS.technicianPerformance],
    },
    {
      id: "pelanggan",
      label: "Pelanggan & Wilayah",
      items: [NAV_ITEMS.pelangganWilayah],
    },
    {
      id: "layanan",
      label: "Layanan & Jaringan",
      items: [NAV_ITEMS.layananJaringan],
    },
    { id: "inventory", label: "Inventory", items: [NAV_ITEMS.inventory] },
    {
      id: "laporan",
      label: "Laporan",
      items: [
        NAV_ITEMS.operationalReport,
        NAV_ITEMS.periodRecap,
        NAV_ITEMS.revenueReport,
      ],
    },
  ],
  [ROLES.HELPDESK]: [
    { id: "ringkasan", label: "Ringkasan", items: [NAV_ITEMS.dashboard] },
    {
      id: "tiket",
      label: "Tiket",
      items: [
        NAV_ITEMS.tickets,
        NAV_ITEMS.performance,
        NAV_ITEMS.technicianPerformance,
      ],
    },
    {
      id: "pelanggan",
      label: "Pelanggan & Wilayah",
      items: [NAV_ITEMS.pelangganWilayah],
    },
    {
      id: "layanan",
      label: "Layanan & Jaringan",
      items: [NAV_ITEMS.layananJaringan],
    },
    {
      id: "laporan",
      label: "Laporan",
      items: [NAV_ITEMS.periodRecap],
    },
  ],
  [ROLES.NOC]: [
    { id: "ringkasan", label: "Ringkasan", items: [NAV_ITEMS.dashboard] },
    {
      id: "tiket",
      label: "Tiket",
      items: [NAV_ITEMS.tickets],
    },
    {
      id: "noc",
      label: "NOC",
      items: [NAV_ITEMS.nocForm],
    },
  ],
  [ROLES.TEKNISI]: [
    { id: "ringkasan", label: "Ringkasan", items: [NAV_ITEMS.dashboard] },
    {
      id: "tiket",
      label: "Tiket",
      items: [NAV_ITEMS.tickets, NAV_ITEMS.performance],
    },
    {
      id: "inventory",
      label: "Material",
      items: [NAV_ITEMS.technicianMaterial],
    },
  ],
  [ROLES.KEPALA_TEKNISI]: [
    { id: "ringkasan", label: "Ringkasan", items: [NAV_ITEMS.dashboard] },
    {
      id: "tiket",
      label: "Tiket",
      items: [NAV_ITEMS.tickets, NAV_ITEMS.technicianPerformance],
    },
    {
      id: "peta",
      label: "Peta Jaringan",
      items: [NAV_ITEMS.networkMap],
    },
  ],
};

const FALLBACK_SIDEBAR_GROUPS = [
  { id: "ringkasan", label: "Ringkasan", items: [NAV_ITEMS.dashboard] },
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
    name: "Performa Teknisi",
    description: "Ringkasan beban kerja, waktu pengerjaan, dan hasil kerja teknisi",
    permissions: [PERMISSIONS.TECHNICIANS_PERFORMANCE_VIEW],
    href: "/dashboard/technician-performance",
  },
  {
    group: "OPERASIONAL",
    name: "Performa NOC",
    description: "Monitoring respons, beban kerja, dan hasil kerja tim NOC",
    permissions: [PERMISSIONS.NOC_PERFORMANCE_VIEW],
    href: "/dashboard/noc-performance",
  },
  {
    group: "OPERASIONAL",
    name: "Aktivitas",
    description: "Laporan pekerjaan harian NOC beserta catatannya",
    permissions: [PERMISSIONS.NOC_REPORT_VIEW],
    href: "/dashboard/noc-form",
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
    name: "Tipe ODP",
    description: "Master tipe ODP untuk tiket Terminasi",
    permissions: [PERMISSIONS.SERVICES_VIEW],
    href: "/dashboard/odp-types",
  },
  {
    group: "INVENTORY",
    name: "Material & Stok",
    description: "Kategori, satuan, barang, gudang stock, mutasi, dan pemakaian",
    permissions: [PERMISSIONS.INVENTORY_VIEW],
    href: "/dashboard/inventory",
  },
  {
    group: "LAPORAN",
    name: "Laporan Operasional",
    description: "Rekap bulanan dan export format perusahaan",
    permissions: [PERMISSIONS.REPORTS_OPERATIONAL_VIEW],
    href: "/dashboard/reports/operational",
  },
  {
    group: "LAPORAN",
    name: "Omset",
    description: "Upload omset pelanggan yang membayar dan grafik per reseller",
    permissions: [PERMISSIONS.REPORTS_REVENUE_VIEW],
    href: "/dashboard/reports/revenue",
  },
  {
    group: "LAPORAN",
    name: "Arsip Keuangan",
    description: "Penyimpanan laporan keuangan bulanan (pending)",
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
    href: "/dashboard/audit-log",
  },
];

function filterNavItem(item, user) {
  const roleAllowed = Array.isArray(item.roles) && item.roles.includes(user.roleName);
  if (!roleAllowed && item.permissions && !hasAnyPermission(user, item.permissions)) {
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
  const groups =
    ROLE_SIDEBAR_GROUPS[user.roleName] || FALLBACK_SIDEBAR_GROUPS;

  return groups
    .map((group) => ({
      id: group.id,
      label: group.label,
      items: group.items
        .map((item) => filterNavItem(item, user))
        .filter(Boolean),
    }))
    .filter((group) => group.items.length > 0);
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
  if (pathname === "/dashboard/performance") return "Performa Tiket";
  if (pathname === "/dashboard/technician-performance")
    return "Performa Teknisi";
  if (pathname.startsWith("/dashboard/technician-performance/"))
    return "Detail Performa Teknisi";
  if (pathname === "/dashboard/noc-performance") return "Performa NOC";
  if (pathname === "/dashboard/noc-form") return "Aktivitas";
  if (pathname.startsWith("/dashboard/noc-form/")) return "Detail Kegiatan NOC";
  if (pathname === "/dashboard/reports/material-usage")
    return "Laporan Penggunaan Material";
  if (pathname === "/dashboard/reports/operational")
    return "Laporan Operasional";
  if (pathname === "/dashboard/reports/revenue") return "Omset";
  if (pathname === "/dashboard/reports/recap") return "Rekap Periode";
  if (pathname.startsWith("/dashboard/tickets/") && pathname.endsWith("/edit"))
    return "Edit Tiket";
  if (pathname.startsWith("/dashboard/tickets/")) return "Detail Tiket";
  if (pathname === "/dashboard/customers") return "Data Pelanggan";
  if (pathname.startsWith("/dashboard/customers/")) return "Detail Pelanggan";
  if (pathname === "/dashboard/resellers") return "Reseller";
  if (pathname === "/dashboard/areas") return "Area / Kode Area";
  if (pathname === "/dashboard/packages") return "Paket Internet";
  if (pathname === "/dashboard/services") return "Layanan";
  if (pathname === "/dashboard/odp-types") return "Tipe ODP";
  if (pathname === "/dashboard/network-map") return "Peta Jaringan Permata";
  if (pathname === "/dashboard/inventory") return "Data Material & Stok";
  if (pathname === "/dashboard/inventory/categories") return "Kategori Material";
  if (pathname === "/dashboard/inventory/units") return "Satuan Material";
  if (pathname === "/dashboard/inventory/locations") return "Gudang Stock";
  if (pathname === "/dashboard/inventory/mutations") return "Mutasi & Riwayat Stok";
  if (pathname === "/dashboard/users") return "Pengguna";
  if (pathname.startsWith("/dashboard/users/")) return "Detail Pengguna";
  if (pathname === "/dashboard/roles") return "Role & Permission";
  if (pathname === "/dashboard/audit-log") return "Audit Log Sistem";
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

  if (pathname === "/dashboard/performance") {
    crumbs.push({
      label: "Performa Tiket",
      href: "/dashboard/performance",
    });
    return crumbs;
  }

  if (pathname === "/dashboard/technician-performance") {
    crumbs.push({
      label: "Performa Teknisi",
      href: "/dashboard/technician-performance",
    });
    return crumbs;
  }

  if (pathname.startsWith("/dashboard/technician-performance/")) {
    crumbs.push(
      {
        label: "Performa Teknisi",
        href: "/dashboard/technician-performance",
      },
      { label: "Detail Teknisi", href: pathname }
    );
    return crumbs;
  }

  if (pathname === "/dashboard/noc-performance") {
    crumbs.push({
      label: "Performa NOC",
      href: "/dashboard/noc-performance",
    });
    return crumbs;
  }

  if (pathname === "/dashboard/noc-form") {
    crumbs.push({
      label: "Aktivitas",
      href: "/dashboard/noc-form",
    });
    return crumbs;
  }

  if (pathname.startsWith("/dashboard/noc-form/")) {
    crumbs.push(
      {
        label: "Aktivitas",
        href: "/dashboard/noc-form",
      },
      { label: "Detail Kegiatan", href: pathname }
    );
    return crumbs;
  }

  if (pathname === "/dashboard/reports/material-usage") {
    crumbs.push({
      label: "Laporan Material",
      href: "/dashboard/reports/material-usage",
    });
    return crumbs;
  }

  if (pathname === "/dashboard/reports/operational") {
    crumbs.push({
      label: "Laporan Operasional",
      href: "/dashboard/reports/operational",
    });
    return crumbs;
  }

  if (pathname === "/dashboard/reports/recap") {
    crumbs.push({
      label: "Rekap Periode",
      href: "/dashboard/reports/recap",
    });
    return crumbs;
  }

  if (pathname === "/dashboard/reports/revenue") {
    crumbs.push(
      { label: "Omset", href: "/dashboard/reports/revenue" }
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

  if (pathname === "/dashboard/network-map") {
    crumbs.push({ label: "Peta Jaringan Permata", href: "/dashboard/network-map" });
    return crumbs;
  }

  if (pathname === "/dashboard/odp-types") {
    crumbs.push({ label: "Tipe ODP", href: "/dashboard/odp-types" });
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

  if (pathname === "/dashboard/inventory/units") {
    crumbs.push(
      { label: "Material & Stok", href: "/dashboard/inventory" },
      { label: "Satuan Material", href: "/dashboard/inventory/units" }
    );
    return crumbs;
  }

  if (pathname === "/dashboard/inventory/locations") {
    crumbs.push(
      { label: "Material & Stok", href: "/dashboard/inventory" },
      { label: "Gudang Stock", href: "/dashboard/inventory/locations" }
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

  if (pathname === "/dashboard/audit-log") {
    crumbs.push(
      { label: "Pengguna & Akses", href: "/dashboard/users" },
      { label: "Audit Log Sistem", href: pathname }
    );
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
