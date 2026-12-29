import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MENU_ACCESS_GROUPS,
  MENU_CONFIGURED_PERMISSION_KEY,
  buildMenuAccessMatrix,
  canAccessMenuItem,
  getAccessibleMenuHrefs,
  getAutoGrantedPermissionsForMenus,
  getDefaultMenuPermissionKeysForRole,
  getMenuKeyForPath,
  getMenuKeysForPermissions,
  getMenuPermissionKey,
  hasMenuAccess,
  isMenuLeafPermissionKey,
  isMenuPermissionKey,
} from "@/lib/menu-access";
import {
  getDashboardNavGroups,
  getPermittedModulesOverview,
} from "@/lib/dashboard-navigation";
import { PERMISSIONS, ROLES, ROLE_PERMISSIONS_MAP } from "@/lib/rbac-constants";

function menuSet(roleName, permissions = ROLE_PERMISSIONS_MAP[roleName]) {
  return getAccessibleMenuHrefs({ roleName, permissions });
}

function sorted(set) {
  return [...set].sort();
}

describe("matriks akses menu per role", () => {
  it("setiap menu pada matriks unik dan lengkap", () => {
    const hrefs = MENU_ACCESS_GROUPS.flatMap((group) =>
      group.items.map((item) => item.href)
    );
    assert.equal(new Set(hrefs).size, hrefs.length, "href menu duplikat");
    assert.ok(hrefs.includes("/dashboard/tickets"));
    assert.ok(hrefs.includes("/dashboard/roles"));
    assert.ok(hrefs.includes("/dashboard/inventory/mutations"));
  });

  it("SUPER ADMIN melihat semua menu (akses penuh)", () => {
    const hrefs = menuSet(ROLES.SUPER_ADMIN);
    const all = MENU_ACCESS_GROUPS.flatMap((group) =>
      group.items.map((item) => item.href)
    );
    assert.deepEqual(sorted(hrefs), sorted(all));
  });

  it("TEKNISI hanya melihat tiket, performa tiket, dan material read-only", () => {
    assert.deepEqual(sorted(menuSet(ROLES.TEKNISI)), [
      "/dashboard",
      "/dashboard/inventory",
      "/dashboard/inventory/locations",
      "/dashboard/inventory/mutations",
      "/dashboard/performance",
      "/dashboard/tickets",
    ]);
  });

  it("KEPALA TEKNISI hanya melihat tiket, performa, performa teknisi, dan peta", () => {
    assert.deepEqual(sorted(menuSet(ROLES.KEPALA_TEKNISI)), [
      "/dashboard",
      "/dashboard/network-map",
      "/dashboard/performance",
      "/dashboard/technician-performance",
      "/dashboard/tickets",
    ]);
  });

  it("NOC tidak melihat performa teknisi atau manajemen pengguna, tetapi dapat melihat peta jaringan", () => {
    const hrefs = menuSet(ROLES.NOC);
    assert.deepEqual(sorted(hrefs), [
      "/dashboard",
      "/dashboard/network-map",
      "/dashboard/noc-form",
      "/dashboard/performance",
      "/dashboard/tickets",
    ]);
  });
});

describe("aturan visibilitas menu", () => {
  it("menu dengan daftar role hanya tampil untuk role tersebut", () => {
    const recap = MENU_ACCESS_GROUPS.flatMap((g) => g.items).find(
      (item) => item.href === "/dashboard/reports/recap"
    );
    assert.ok(recap);
    assert.equal(
      canAccessMenuItem(recap, { roleName: ROLES.HELPDESK, permissions: [] }),
      true
    );
    assert.equal(
      canAccessMenuItem(recap, { roleName: ROLES.NOC, permissions: [] }),
      false
    );
  });

  it("menu mengikuti permission aktual, bukan hanya peta statis", () => {
    const tickets = MENU_ACCESS_GROUPS.flatMap((g) => g.items).find(
      (item) => item.href === "/dashboard/tickets"
    );
    assert.equal(
      canAccessMenuItem(tickets, {
        roleName: ROLES.TEKNISI,
        permissions: [],
      }),
      false
    );
    assert.equal(
      canAccessMenuItem(tickets, {
        roleName: ROLES.TEKNISI,
        permissions: [PERMISSIONS.TICKETS_VIEW_ASSIGNED],
      }),
      true
    );
  });

  it("perubahan draft permission langsung tercermin pada matriks", () => {
    const roles = [
      {
        id: "r1",
        name: ROLES.TEKNISI,
        permissions: [
          { key: PERMISSIONS.TICKETS_VIEW_ASSIGNED },
          { key: PERMISSIONS.DASHBOARD_VIEW },
        ],
      },
      {
        id: "r2",
        name: ROLES.TEKNISI,
        permissions: [
          { key: PERMISSIONS.TICKETS_VIEW_ASSIGNED },
          { key: PERMISSIONS.DASHBOARD_VIEW },
          { key: PERMISSIONS.INVENTORY_VIEW },
        ],
      },
    ];

    const matrix = buildMenuAccessMatrix(roles);
    const [withoutInventory, withInventory] = matrix.roles;

    assert.ok(!withoutInventory.accessibleHrefs.includes("/dashboard/inventory"));
    assert.ok(withInventory.accessibleHrefs.includes("/dashboard/inventory"));
  });
});

describe("pengaturan menu dinamis per role", () => {
  it("penanda konfigurasi bukan menu leaf dan dikenali sebagai key menu", () => {
    assert.equal(isMenuPermissionKey(MENU_CONFIGURED_PERMISSION_KEY), true);
    assert.equal(isMenuLeafPermissionKey(MENU_CONFIGURED_PERMISSION_KEY), false);
    assert.equal(
      isMenuLeafPermissionKey(getMenuPermissionKey("tickets")),
      true
    );
  });

  it("role tanpa key menu.* memakai menu default dari permission fitur", () => {
    const permissions = ROLE_PERMISSIONS_MAP[ROLES.NOC];
    const user = { roleName: ROLES.NOC, permissions };
    const defaults = getDefaultMenuPermissionKeysForRole(ROLES.NOC, permissions);

    assert.ok(defaults.includes(getMenuPermissionKey("dashboard")));
    assert.ok(!defaults.includes(getMenuPermissionKey("roles")));
    for (const key of defaults) {
      const menuKey = key.slice("menu.".length);
      assert.equal(hasMenuAccess(user, menuKey), true, menuKey);
    }
    assert.equal(hasMenuAccess(user, "roles"), false);
  });

  it("menu nonaktif ditolak meski permission fitur tersedia (penanda saja)", () => {
    const user = {
      roleName: ROLES.NOC,
      permissions: [
        PERMISSIONS.DASHBOARD_VIEW,
        PERMISSIONS.TICKETS_VIEW,
        MENU_CONFIGURED_PERMISSION_KEY,
      ],
    };

    assert.equal(hasMenuAccess(user, "dashboard"), false);
    assert.equal(hasMenuAccess(user, "tickets"), false);
    assert.equal(getAccessibleMenuHrefs(user).size, 0);
    assert.equal(
      canAccessMenuItem(
        { menuKey: "tickets", href: "/dashboard/tickets" },
        user
      ),
      false
    );
  });

  it("hanya menu yang diaktifkan yang tampil untuk role terkustomisasi", () => {
    const permissions = [
      PERMISSIONS.DASHBOARD_VIEW,
      PERMISSIONS.TICKETS_VIEW,
      MENU_CONFIGURED_PERMISSION_KEY,
      getMenuPermissionKey("tickets"),
    ];
    const user = { roleName: ROLES.NOC, permissions };
    const groups = getDashboardNavGroups(user);
    const hrefs = [...getAccessibleMenuHrefs(user)];

    assert.deepEqual(hrefs, ["/dashboard/tickets"]);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].id, "tiket");

    // Permission fitur tidak boleh memunculkan menu yang dinonaktifkan.
    const rolesUser = { roleName: ROLES.NOC, permissions };
    assert.equal(hasMenuAccess(rolesUser, "roles"), false);
  });

  it("SUPER ADMIN selalu memiliki akses penuh ke semua menu", () => {
    const user = { roleName: ROLES.SUPER_ADMIN, permissions: [] };
    assert.equal(hasMenuAccess(user, "roles"), true);
    assert.equal(hasMenuAccess(user, "inventory-categories"), true);
    const menu = MENU_ACCESS_GROUPS.flatMap((group) => group.items).find(
      (item) => item.href === "/dashboard/performance"
    );
    assert.equal(canAccessMenuItem(menu, user), true);
  });

  it("permission bersama dipetakan ke menu spesifik lewat menuKey", () => {
    const shared = getMenuKeysForPermissions(PERMISSIONS.REPORTS_MATERIAL_VIEW);
    assert.deepEqual(sorted(new Set(shared)), [
      "reports-inventory-stock",
      "reports-material",
    ]);
    assert.equal(
      getMenuKeyForPath("/dashboard/reports/material-usage"),
      "reports-material"
    );
    assert.equal(
      getMenuKeyForPath("/dashboard/reports/inventory-stock"),
      "reports-inventory-stock"
    );
    assert.equal(
      getMenuKeyForPath("/dashboard/inventory"),
      "inventory-data"
    );
    assert.equal(
      getMenuKeyForPath("/dashboard/inventory/categories"),
      "inventory-categories"
    );
  });

  it("mengaktifkan menu otomatis memberi permission fitur yang belum dimiliki", () => {
    assert.deepEqual(
      getAutoGrantedPermissionsForMenus(
        [getMenuPermissionKey("reports-material")],
        ROLES.NOC,
        [PERMISSIONS.DASHBOARD_VIEW]
      ),
      [PERMISSIONS.REPORTS_MATERIAL_VIEW]
    );
    // Permission yang sudah dimiliki tidak diberikan ulang.
    assert.deepEqual(
      getAutoGrantedPermissionsForMenus(
        [getMenuPermissionKey("tickets")],
        ROLES.NOC,
        [PERMISSIONS.TICKETS_VIEW]
      ),
      []
    );
    // Pengecualian role (HELPDESK pada Rekap Periode) tanpa permission fitur.
    assert.deepEqual(
      getAutoGrantedPermissionsForMenus(
        [getMenuPermissionKey("reports-recap")],
        ROLES.HELPDESK,
        []
      ),
      []
    );
  });

  it("default menu TEKNISI tidak menyertakan kategori & satuan material", () => {
    const defaults = getDefaultMenuPermissionKeysForRole(
      ROLES.TEKNISI,
      ROLE_PERMISSIONS_MAP[ROLES.TEKNISI]
    );
    assert.ok(defaults.includes(getMenuPermissionKey("inventory-data")));
    assert.ok(defaults.includes(getMenuPermissionKey("inventory-locations")));
    assert.ok(defaults.includes(getMenuPermissionKey("inventory-mutations")));
    assert.ok(!defaults.includes(getMenuPermissionKey("inventory-categories")));
    assert.ok(!defaults.includes(getMenuPermissionKey("inventory-units")));
  });

  it("ringkasan modul dashboard mengikuti menu yang aktif", () => {
    const permissions = [
      PERMISSIONS.USERS_VIEW,
      MENU_CONFIGURED_PERMISSION_KEY,
      getMenuPermissionKey("users"),
    ];
    const enabled = getPermittedModulesOverview({
      roleName: ROLES.DIREKTUR_OPERASIONAL,
      permissions,
    });
    assert.ok(enabled.some((mod) => mod.name === "Manajemen Pengguna"));

    const disabled = getPermittedModulesOverview({
      roleName: ROLES.DIREKTUR_OPERASIONAL,
      permissions: [PERMISSIONS.USERS_VIEW, MENU_CONFIGURED_PERMISSION_KEY],
    });
    assert.ok(!disabled.some((mod) => mod.name === "Manajemen Pengguna"));
  });
});
