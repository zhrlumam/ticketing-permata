import assert from "node:assert/strict";
import test from "node:test";
import { getDashboardNavGroups } from "@/lib/dashboard-navigation";
import { canUseInventoryWritePermission } from "@/lib/inventory-access";
import {
  PERMISSIONS,
  ROLES,
  ROLE_PERMISSIONS_MAP,
} from "@/lib/rbac-constants";

function navUser(roleName, permissions) {
  return { id: "test-user", name: "Test", roleName, permissions };
}

test("role DIREKTUR KEUANGAN memiliki akses manajemen material dan mutasi stok", () => {
  const permissions = ROLE_PERMISSIONS_MAP[ROLES.DIREKTUR_KEUANGAN];

  assert.ok(permissions.includes(PERMISSIONS.INVENTORY_VIEW));
  assert.ok(permissions.includes(PERMISSIONS.INVENTORY_MANAGE));
  assert.ok(permissions.includes(PERMISSIONS.INVENTORY_MUTATE));
  // Hapus material/kategori/satuan/gudang tetap tidak diberikan.
  assert.equal(permissions.includes(PERMISSIONS.INVENTORY_DELETE), false);

  assert.equal(
    canUseInventoryWritePermission(
      ROLES.DIREKTUR_KEUANGAN,
      permissions.includes(PERMISSIONS.INVENTORY_MANAGE)
    ),
    true
  );
  assert.equal(
    canUseInventoryWritePermission(
      ROLES.DIREKTUR_KEUANGAN,
      permissions.includes(PERMISSIONS.INVENTORY_MUTATE)
    ),
    true
  );
});

test("sidebar DIREKTUR KEUANGAN menampilkan seluruh menu material dan laporan", () => {
  const groups = getDashboardNavGroups(
    navUser(ROLES.DIREKTUR_KEUANGAN, ROLE_PERMISSIONS_MAP[ROLES.DIREKTUR_KEUANGAN])
  );

  const inventoryGroup = groups.find((group) => group.id === "inventory");
  assert.ok(inventoryGroup, "Grup Inventory harus tampil untuk DIREKTUR KEUANGAN.");
  assert.equal(inventoryGroup.label, "Inventory");

  const childHrefs = inventoryGroup.items[0].children.map((child) => child.href);
  assert.deepEqual(childHrefs, [
    "/dashboard/inventory",
    "/dashboard/inventory/categories",
    "/dashboard/inventory/units",
    "/dashboard/inventory/locations",
    "/dashboard/inventory/mutations",
  ]);

  const laporanGroup = groups.find((group) => group.id === "laporan");
  assert.ok(laporanGroup, "Grup Laporan harus tampil untuk DIREKTUR KEUANGAN.");
  const laporanTitles = laporanGroup.items.map((item) => item.title);
  assert.ok(
    laporanTitles.includes("Laporan Persediaan Material"),
    "Laporan Persediaan Material harus tersedia di sidebar."
  );
  assert.ok(laporanTitles.includes("Laporan Material"));
  assert.ok(laporanTitles.includes("Laporan Operasional"));
});

test("role tanpa permission laporan material tidak melihat Laporan Persediaan Material", () => {
  const groups = getDashboardNavGroups(
    navUser(ROLES.DIREKTUR_OPERASIONAL, ROLE_PERMISSIONS_MAP[ROLES.DIREKTUR_OPERASIONAL])
  );

  const laporanGroup = groups.find((group) => group.id === "laporan");
  const titles = laporanGroup ? laporanGroup.items.map((item) => item.title) : [];
  assert.ok(!titles.includes("Laporan Persediaan Material"));
});
