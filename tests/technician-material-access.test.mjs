import assert from "node:assert/strict";
import test from "node:test";
import { getDashboardNavGroups } from "@/lib/dashboard-navigation";
import {
  canAccessInventoryPath,
  canUseInventoryWritePermission,
  isInventoryReadOnlyRole,
  TECHNICIAN_INVENTORY_PATHS,
} from "@/lib/inventory-access";
import {
  PERMISSIONS,
  ROLES,
  ROLE_PERMISSIONS_MAP,
} from "@/lib/rbac-constants";

function navUser(roleName, permissions) {
  return { id: "test-user", name: "Test", roleName, permissions };
}

test("role TEKNISI memiliki akses baca material tanpa izin tulis/mutasi", () => {
  const permissions = ROLE_PERMISSIONS_MAP[ROLES.TEKNISI];
  assert.ok(permissions.includes(PERMISSIONS.INVENTORY_VIEW));
  assert.ok(permissions.includes(PERMISSIONS.INVENTORY_USE_TICKET));
  assert.equal(permissions.includes(PERMISSIONS.INVENTORY_MANAGE), false);
  assert.equal(permissions.includes(PERMISSIONS.INVENTORY_DELETE), false);
  assert.equal(permissions.includes(PERMISSIONS.INVENTORY_MUTATE), false);
});

test("sidebar TEKNISI menampilkan Material dengan Data Material, Gudang Stock, dan Mutasi", () => {
  const groups = getDashboardNavGroups(
    navUser(ROLES.TEKNISI, ROLE_PERMISSIONS_MAP[ROLES.TEKNISI])
  );
  const materialGroup = groups.find((group) => group.id === "inventory");

  assert.ok(materialGroup, "Grup Material harus tampil untuk TEKNISI.");
  assert.equal(materialGroup.label, "Material");

  const material = materialGroup.items[0];
  assert.equal(material.title, "Material");
  assert.deepEqual(
    material.children.map((child) => child.href),
    [...TECHNICIAN_INVENTORY_PATHS]
  );
  assert.deepEqual(
    material.children.map((child) => child.title),
    ["Data Material & Stok", "Gudang Stock", "Mutasi & Riwayat"]
  );
});

test("TEKNISI hanya boleh membuka tiga jalur material", () => {
  assert.equal(isInventoryReadOnlyRole(ROLES.TEKNISI), true);
  assert.equal(isInventoryReadOnlyRole(ROLES.DIREKTUR_KEUANGAN), false);

  assert.equal(
    canAccessInventoryPath(ROLES.TEKNISI, "/dashboard/inventory"),
    true
  );
  assert.equal(
    canAccessInventoryPath(ROLES.TEKNISI, "/dashboard/inventory/locations"),
    true
  );
  assert.equal(
    canAccessInventoryPath(ROLES.TEKNISI, "/dashboard/inventory/locations/"),
    true
  );
  assert.equal(
    canAccessInventoryPath(ROLES.TEKNISI, "/dashboard/inventory/categories"),
    false
  );
  assert.equal(
    canAccessInventoryPath(ROLES.TEKNISI, "/dashboard/inventory/units"),
    false
  );
  assert.equal(
    canAccessInventoryPath(ROLES.TEKNISI, "/dashboard/inventory/mutations"),
    true
  );

  // Role lain tetap mengikuti permission inventory.view.
  assert.equal(
    canAccessInventoryPath(ROLES.DIREKTUR_KEUANGAN, "/dashboard/inventory/mutations"),
    true
  );
  assert.equal(
    canAccessInventoryPath(ROLES.SUPER_ADMIN, "/dashboard/inventory/units"),
    true
  );
});

test("izin tulis material selalu ditolak untuk TEKNISI", () => {
  assert.equal(canUseInventoryWritePermission(ROLES.TEKNISI, true), false);
  assert.equal(canUseInventoryWritePermission(ROLES.TEKNISI, false), false);
  assert.equal(canUseInventoryWritePermission(ROLES.SUPER_ADMIN, true), true);
  assert.equal(
    canUseInventoryWritePermission(ROLES.DIREKTUR_KEUANGAN, false),
    false
  );
});
