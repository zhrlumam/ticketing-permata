// Definisi menu sidebar dan evaluasi akses menu per role (modul murni).
// Tidak mengimpor modul server agar aman dipakai komponen client.
//
// Akses menu terdiri dari dua lapis:
// 1. Permission fitur (PERMISSIONS.*) yang sudah ada.
// 2. Permission menu (menu.<key>) yang tersimpan di RolePermission dan dapat
//    diatur Superadmin per role di halaman Role & Permission.
// SUPER ADMIN selalu memiliki akses penuh ke semua menu.
import { PERMISSIONS, ROLES } from "./rbac-constants.js";

export const MENU_PERMISSION_PREFIX = "menu.";
export const MENU_CONFIGURED_PERMISSION_KEY = "menu.__configured";

export function getMenuPermissionKey(menuKey) {
  return `${MENU_PERMISSION_PREFIX}${menuKey}`;
}

export function isMenuPermissionKey(key) {
  return typeof key === "string" && key.startsWith(MENU_PERMISSION_PREFIX);
}

export function isMenuLeafPermissionKey(key) {
  return isMenuPermissionKey(key) && key !== MENU_CONFIGURED_PERMISSION_KEY;
}

export const NAV_ITEMS = {
  dashboard: {
    key: "dashboard",
    title: "Dashboard",
    href: "/dashboard",
    icon: "LayoutDashboard",
    permissions: [PERMISSIONS.DASHBOARD_VIEW],
  },
  tickets: {
    key: "tickets",
    title: "Manajemen Tiket",
    href: "/dashboard/tickets",
    icon: "Ticket",
    permissions: [
      PERMISSIONS.TICKETS_VIEW,
      PERMISSIONS.TICKETS_VIEW_ASSIGNED,
    ],
  },
  performance: {
    key: "performance",
    title: "Performa Tiket",
    href: "/dashboard/performance",
    icon: "BarChart3",
    permissions: [PERMISSIONS.TICKETS_PERFORMANCE_VIEW],
  },
  technicianPerformance: {
    key: "technician-performance",
    title: "Performa Teknisi",
    href: "/dashboard/technician-performance",
    icon: "Gauge",
    permissions: [PERMISSIONS.TECHNICIANS_PERFORMANCE_VIEW],
  },
  nocPerformance: {
    key: "noc-performance",
    title: "Performa NOC",
    href: "/dashboard/noc-performance",
    icon: "Gauge",
    permissions: [PERMISSIONS.NOC_PERFORMANCE_VIEW],
  },
  nocForm: {
    key: "noc-activity",
    title: "Aktivitas",
    href: "/dashboard/noc-form",
    icon: "ClipboardList",
    permissions: [PERMISSIONS.NOC_REPORT_VIEW],
  },
  materialReport: {
    key: "reports-material",
    title: "Laporan Material",
    href: "/dashboard/reports/material-usage",
    icon: "BarChart3",
    permissions: [PERMISSIONS.REPORTS_MATERIAL_VIEW],
  },
  inventoryStockReport: {
    key: "reports-inventory-stock",
    title: "Laporan Persediaan Material",
    href: "/dashboard/reports/inventory-stock",
    icon: "Boxes",
    permissions: [PERMISSIONS.REPORTS_MATERIAL_VIEW],
  },
  operationalReport: {
    key: "reports-operational",
    title: "Laporan Operasional",
    href: "/dashboard/reports/operational",
    icon: "BarChart3",
    permissions: [PERMISSIONS.REPORTS_OPERATIONAL_VIEW],
  },
  revenueReport: {
    key: "reports-revenue",
    title: "Omset",
    href: "/dashboard/reports/revenue",
    icon: "Wallet",
    permissions: [PERMISSIONS.REPORTS_REVENUE_VIEW],
  },
  periodRecap: {
    key: "reports-recap",
    title: "Rekap Periode",
    href: "/dashboard/reports/recap",
    icon: "ClipboardList",
    permissions: [PERMISSIONS.REPORTS_OPERATIONAL_VIEW],
    // HELPDESK boleh melihat Rekap Periode tanpa reports.operational.view.
    roles: [ROLES.HELPDESK],
  },
  customers: {
    key: "customers",
    title: "Data Pelanggan",
    href: "/dashboard/customers",
    icon: "UserCheck",
    permissions: [PERMISSIONS.CUSTOMERS_VIEW],
  },
  resellers: {
    key: "resellers",
    title: "Reseller",
    href: "/dashboard/resellers",
    icon: "Store",
    permissions: [PERMISSIONS.RESELLERS_VIEW],
  },
  areas: {
    key: "areas",
    title: "Area",
    href: "/dashboard/areas",
    icon: "MapPin",
    permissions: [PERMISSIONS.AREAS_VIEW],
  },
  packages: {
    key: "packages",
    title: "Paket Internet",
    href: "/dashboard/packages",
    icon: "Wifi",
    permissions: [PERMISSIONS.SERVICES_VIEW],
  },
  services: {
    key: "services",
    title: "Layanan",
    href: "/dashboard/services",
    icon: "ListChecks",
    permissions: [PERMISSIONS.SERVICES_VIEW],
  },
  odpTypes: {
    key: "odp-types",
    title: "Tipe ODP",
    href: "/dashboard/odp-types",
    icon: "Network",
    permissions: [PERMISSIONS.SERVICES_VIEW],
  },
  maintenanceObjects: {
    key: "maintenance-objects",
    title: "Objek Pemeliharaan",
    href: "/dashboard/maintenance-objects",
    icon: "Network",
    superAdminOnly: true,
    permissions: [],
  },
  inventory: {
    title: "Material & Stok",
    href: "/dashboard/inventory",
    icon: "Package",
    permissions: [PERMISSIONS.INVENTORY_VIEW],
    children: [
      {
        key: "inventory-data",
        title: "Data Material & Stok",
        href: "/dashboard/inventory",
        exact: true,
        permissions: [PERMISSIONS.INVENTORY_VIEW],
      },
      {
        key: "inventory-categories",
        title: "Kategori Material",
        href: "/dashboard/inventory/categories",
        permissions: [PERMISSIONS.INVENTORY_VIEW],
        // Default lama: hanya role dengan akses tulis material (bukan TEKNISI).
        inventoryWritableOnly: true,
      },
      {
        key: "inventory-units",
        title: "Satuan Material",
        href: "/dashboard/inventory/units",
        permissions: [PERMISSIONS.INVENTORY_VIEW],
        inventoryWritableOnly: true,
      },
      {
        key: "inventory-locations",
        title: "Gudang Stock",
        href: "/dashboard/inventory/locations",
        permissions: [PERMISSIONS.INVENTORY_VIEW],
      },
      {
        key: "inventory-mutations",
        title: "Mutasi & Riwayat",
        href: "/dashboard/inventory/mutations",
        permissions: [PERMISSIONS.INVENTORY_VIEW],
      },
    ],
  },
  networkMap: {
    key: "network-map",
    title: "Peta Jaringan",
    href: "/dashboard/network-map",
    icon: "Map",
    permissions: [PERMISSIONS.NETWORK_MAP_VIEW],
  },
  pelangganWilayah: {
    title: "Pelanggan & Wilayah",
    href: "/dashboard/customers",
    icon: "UserCheck",
    children: [],
  },
  layananJaringan: {
    title: "Layanan & Jaringan",
    href: "/dashboard/packages",
    icon: "Network",
    children: [],
  },
  usersAccess: {
    title: "Pengguna & Akses",
    href: "/dashboard/users",
    icon: "Users",
    children: [
      {
        key: "users",
        title: "Daftar Pengguna",
        href: "/dashboard/users",
        permissions: [PERMISSIONS.USERS_VIEW],
      },
      {
        key: "roles",
        title: "Role & Permission",
        href: "/dashboard/roles",
        permissions: [PERMISSIONS.ROLES_VIEW],
      },
      {
        key: "audit-log",
        title: "Audit Log",
        href: "/dashboard/audit-log",
        permissions: [PERMISSIONS.AUDIT_LOGS_VIEW],
      },
    ],
  },
};

NAV_ITEMS.pelangganWilayah.children = [
  NAV_ITEMS.customers,
  NAV_ITEMS.resellers,
  NAV_ITEMS.areas,
];

NAV_ITEMS.layananJaringan.children = [
  NAV_ITEMS.packages,
  NAV_ITEMS.services,
  NAV_ITEMS.odpTypes,
  NAV_ITEMS.maintenanceObjects,
];

// Urutan grup sidebar utama.
export const NAV_GROUPS = [
  {
    id: "ringkasan",
    label: "Ringkasan",
    items: [NAV_ITEMS.dashboard],
  },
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
  {
    id: "inventory",
    label: "Inventory",
    items: [NAV_ITEMS.inventory],
  },
  {
    id: "laporan",
    label: "Laporan",
    items: [
      NAV_ITEMS.operationalReport,
      NAV_ITEMS.materialReport,
      NAV_ITEMS.inventoryStockReport,
      NAV_ITEMS.periodRecap,
      NAV_ITEMS.revenueReport,
    ],
  },
  {
    id: "sistem",
    label: "Akses & Sistem",
    items: [NAV_ITEMS.usersAccess],
  },
];

function collectLeafItems(groups) {
  const leaves = [];
  for (const group of groups) {
    for (const item of group.items) {
      if (Array.isArray(item.children) && item.children.length > 0) {
        for (const child of item.children) {
          leaves.push({ ...child, groupId: group.id, groupLabel: group.label });
        }
      } else {
        leaves.push({ ...item, groupId: group.id, groupLabel: group.label });
      }
    }
  }
  return leaves;
}

export const MENU_LEAF_ITEMS = collectLeafItems(NAV_GROUPS);

export function getMenuPermissionDefinitions() {
  return MENU_LEAF_ITEMS.map((item) => ({
    key: getMenuPermissionKey(item.key),
    description: `Menampilkan menu ${item.title}`,
  }));
}

export function getMenuRequiredPermissions(menuKey) {
  const itemKey = isMenuPermissionKey(menuKey)
    ? menuKey.slice(MENU_PERMISSION_PREFIX.length)
    : menuKey;
  const item = MENU_LEAF_ITEMS.find((entry) => entry.key === itemKey);
  return Array.isArray(item?.permissions) ? item.permissions : [];
}

/** Daftar menu lengkap untuk tampilan matriks Role & Permission. */
export const MENU_ACCESS_GROUPS = NAV_GROUPS.map((group) => ({
  id: group.id,
  label: group.label,
  items: collectLeafItems([group]).map((item) => ({
    title: item.title,
    href: item.href,
    menuKey: item.key,
  })),
}));

// ======================================================
// AKSES MENU PER ROLE
// ======================================================

function hasAnyPermission(user, permissionKeys) {
  if (!user || !Array.isArray(permissionKeys) || permissionKeys.length === 0) {
    return false;
  }
  if (user.roleName === ROLES.SUPER_ADMIN) return true;
  if (!Array.isArray(user.permissions)) return false;
  return permissionKeys.some((key) => user.permissions.includes(key));
}

export function hasMenuAccess(user, menuKey) {
  if (!user || !menuKey) return false;
  if (user.roleName === ROLES.SUPER_ADMIN) return true;
  if (!Array.isArray(user.permissions)) return false;

  const menuPermissionKeys = user.permissions.filter(isMenuPermissionKey);
  if (menuPermissionKeys.length === 0) {
    // Kompatibilitas data lama/role baru yang belum pernah disimpan menu:
    // menu default dihitung dari permission fitur agar akses sidebar tetap
    // sama seperti sebelum fitur pengaturan menu ada.
    const defaultMenuKeys = getDefaultMenuPermissionKeysForRole(
      user.roleName,
      user.permissions
    );
    return defaultMenuKeys.includes(getMenuPermissionKey(menuKey));
  }

  return user.permissions.includes(getMenuPermissionKey(menuKey));
}

/**
 * Aturan visibilitas satu menu: menu harus diaktifkan untuk role
 * (kecuali SUPER ADMIN) dan permission fitur harus terpenuhi.
 * Menerima item NAV lengkap maupun ringkasan baris matriks (menuKey/href).
 */
export function canAccessMenuItem(item, user) {
  if (!item) return false;
  if (user?.roleName === ROLES.SUPER_ADMIN) return true;
  const definition =
    item.key && Array.isArray(item.permissions)
      ? item
      : MENU_LEAF_ITEMS.find(
          (entry) =>
            (item.menuKey && entry.key === item.menuKey) ||
            (!item.menuKey && item.href && entry.href === item.href)
        );
  const resolved = definition ? { ...definition, ...item } : item;
  if (resolved.superAdminOnly) {
    return user?.roleName === ROLES.SUPER_ADMIN;
  }
  const key = resolved.key || item.menuKey;
  if (key && !hasMenuAccess(user, key)) return false;

  const roleAllowed =
    Array.isArray(resolved.roles) && resolved.roles.includes(user?.roleName);
  if (roleAllowed) return true;
  if (Array.isArray(resolved.permissions) && resolved.permissions.length > 0) {
    return hasAnyPermission(user, resolved.permissions);
  }
  return true;
}

export function filterNavItem(item, user) {
  if (Array.isArray(item.children) && item.children.length > 0) {
    const visibleChildren = item.children.filter((child) =>
      canAccessMenuItem(child, user)
    );
    if (visibleChildren.length === 0) {
      return null;
    }
    return {
      ...item,
      children: visibleChildren,
    };
  }

  return canAccessMenuItem(item, user) ? item : null;
}

export function getDashboardNavGroupsForUser(user) {
  const groups = NAV_GROUPS.map((group) => ({
    id: group.id,
    label: group.label,
    items: group.items.map((item) => filterNavItem(item, user)).filter(Boolean),
  })).filter((group) => group.items.length > 0);

  // Kompatibilitas tampilan lama: role TEKNISI melihat grup inventory
  // sebagai "Material" (daftar menu/akses tetap mengikuti pengaturan menu).
  if (user?.roleName === ROLES.TEKNISI) {
    return groups.map((group) =>
      group.id === "inventory"
        ? {
            ...group,
            label: "Material",
            items: group.items.map((item) => ({
              ...item,
              title: "Material",
            })),
          }
        : group
    );
  }

  return groups;
}

/**
 * Href menu yang benar-benar tampil di sidebar untuk user (role +
 * permission fitur + menu yang diaktifkan untuk role tersebut).
 */
export function getAccessibleMenuHrefs(user) {
  const hrefs = new Set();
  for (const group of getDashboardNavGroupsForUser(user)) {
    for (const item of group.items) {
      if (Array.isArray(item.children) && item.children.length > 0) {
        for (const child of item.children) {
          if (child.href) hrefs.add(child.href);
        }
      } else if (item.href) {
        hrefs.add(item.href);
      }
    }
  }
  return hrefs;
}

const PERMISSION_MENU_ALIASES = {
  [PERMISSIONS.TICKETS_CREATE]: ["tickets"],
  [PERMISSIONS.TICKETS_CREATE_TERMINATION]: ["tickets"],
  [PERMISSIONS.TICKETS_CREATE_INSTALLATION]: ["tickets"],
  [PERMISSIONS.TICKETS_UPDATE]: ["tickets"],
  [PERMISSIONS.TICKETS_UPDATE_DONE]: ["tickets"],
  [PERMISSIONS.TICKETS_ASSIGN]: ["tickets"],
  [PERMISSIONS.TICKETS_TAKE]: ["tickets"],
  [PERMISSIONS.TICKETS_COMPLETE]: ["tickets"],
  [PERMISSIONS.TICKETS_VERIFY]: ["tickets"],
  [PERMISSIONS.CUSTOMERS_MANAGE]: ["customers"],
  [PERMISSIONS.AREAS_MANAGE]: ["areas"],
  [PERMISSIONS.RESELLERS_MANAGE]: ["resellers"],
  [PERMISSIONS.NOC_REPORT_MANAGE]: ["noc-activity"],
  [PERMISSIONS.USERS_MANAGE]: ["users"],
  [PERMISSIONS.ROLES_MANAGE]: ["roles"],
  [PERMISSIONS.AUDIT_LOGS_DELETE]: ["audit-log"],
  [PERMISSIONS.NETWORK_MAP_MANAGE]: ["network-map"],
};

/**
 * Menu yang terkait dengan permission fitur tertentu. Array > 1 berarti
 * permission dipakai beberapa menu (mis. services.view) sehingga guard
 * halaman/API wajib menyebut menuKey secara eksplisit.
 */
export function getMenuKeysForPermission(permissionKey) {
  if (!permissionKey) return [];
  if (PERMISSION_MENU_ALIASES[permissionKey]) {
    return [...PERMISSION_MENU_ALIASES[permissionKey]];
  }
  const keys = new Set();
  for (const item of MENU_LEAF_ITEMS) {
    if ((item.permissions || []).includes(permissionKey)) {
      keys.add(item.key);
    }
  }
  return [...keys];
}

export function getMenuKeysForPermissions(required) {
  const list = (Array.isArray(required) ? required : [required]).filter(Boolean);
  const keys = new Set();
  for (const permissionKey of list) {
    for (const menuKey of getMenuKeysForPermission(permissionKey)) {
      keys.add(menuKey);
    }
  }
  return [...keys];
}

export function getMenuConfiguredPermissionDefinition() {
  return {
    key: MENU_CONFIGURED_PERMISSION_KEY,
    description: "Penanda role telah memiliki pengaturan menu tersimpan",
  };
}

/**
 * Default menu per role, dihitung dari permission fitur role (bukan peta
 * hardcode per role). Dipakai saat role belum memiliki pengaturan menu
 * tersimpan atau database lama di-backfill agar akses sidebar tidak berubah.
 */
export function getDefaultMenuPermissionKeysForRole(roleName, featurePermissions = []) {
  const permSet = new Set(featurePermissions || []);
  const keys = [];
  for (const item of MENU_LEAF_ITEMS) {
    if (!item.key) continue;
    if (item.superAdminOnly) continue;
    if (
      item.inventoryWritableOnly &&
      roleName === ROLES.TEKNISI
    ) {
      continue;
    }
    const roleAllowed =
      Array.isArray(item.roles) && item.roles.includes(roleName);
    const hasPermission =
      roleAllowed ||
      (item.permissions || []).some((key) => permSet.has(key));
    if (hasPermission) {
      keys.push(getMenuPermissionKey(item.key));
    }
  }
  return keys;
}

/**
 * Permission fitur yang otomatis diberikan saat Superadmin mengaktifkan
 * menu untuk role yang belum memiliki permission fiturnya. Role dengan
 * pengecualian khusus (mis. HELPDESK pada Rekap Periode) tidak diberi.
 */
export function getAutoGrantedPermissionsForMenus(
  menuKeys,
  roleName,
  currentPermissions = []
) {
  const currentSet = new Set(currentPermissions || []);
  const grant = new Set();
  for (const menuKey of menuKeys || []) {
    const itemKey = isMenuPermissionKey(menuKey)
      ? menuKey.slice(MENU_PERMISSION_PREFIX.length)
      : menuKey;
    const item = MENU_LEAF_ITEMS.find((entry) => entry.key === itemKey);
    if (!item) continue;
    if (Array.isArray(item.roles) && item.roles.includes(roleName)) continue;
    const required = item.permissions || [];
    if (required.length === 0) continue;
    if (required.some((key) => currentSet.has(key))) continue;
    grant.add(required[0]);
  }
  return [...grant];
}

const MENU_PATH_ENTRIES = MENU_LEAF_ITEMS.filter((item) => item.href).map(
  (item) => ({
    href: item.href,
    key: item.key,
    exact: Boolean(item.exact),
  })
);

export function normalizeMenuPath(pathname) {
  if (typeof pathname !== "string") return "";
  const [pathOnly] = pathname.split(/[?#]/);
  if (!pathOnly) return "";
  return pathOnly.length > 1 && pathOnly.endsWith("/")
    ? pathOnly.slice(0, -1)
    : pathOnly;
}

/**
 * Mencari menu pemilik sebuah path halaman dashboard (prefix terpanjang).
 */
export function getMenuKeyForPath(pathname) {
  const normalized = normalizeMenuPath(pathname);
  if (!normalized) return null;
  let best = null;
  for (const entry of MENU_PATH_ENTRIES) {
    const matches = entry.exact
      ? normalized === entry.href
      : normalized === entry.href || normalized.startsWith(`${entry.href}/`);
    if (!matches) continue;
    if (!best || entry.href.length > best.href.length) {
      best = entry;
    }
  }
  return best?.key || null;
}

/**
 * Matriks menu x role dari data role aktual (permission fitur + menu di
 * database), bukan dari peta statis, agar perubahan langsung tercermin.
 */
export function buildMenuAccessMatrix(roles = []) {
  return {
    groups: MENU_ACCESS_GROUPS,
    roles: roles.map((role) => ({
      id: role.id,
      name: role.name,
      accessibleHrefs: [
        ...getAccessibleMenuHrefs({
          roleName: role.name,
          permissions: (role.permissions || []).map((permission) =>
            typeof permission === "string" ? permission : permission.key
          ),
        }),
      ],
    })),
  };
}
