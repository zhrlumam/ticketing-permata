import assert from "node:assert/strict";
import test from "node:test";
import {
  PERMISSIONS,
  ROLES,
  ROLE_PERMISSIONS_MAP,
} from "@/lib/rbac-constants";
import { getDashboardNavGroups } from "@/lib/dashboard-navigation";

const financeDirectorPermissions = ROLE_PERMISSIONS_MAP[ROLES.DIREKTUR_KEUANGAN];

test("DIREKTUR KEUANGAN dapat mengelola master material dan mutasi stok", () => {
  // A. Master Material: lihat, tambah, edit, kategori, safety stock, Serial Number
  //    (tambah/edit/kategori/safety/SN semuanya dilindungi inventory.manage).
  assert.ok(financeDirectorPermissions.includes(PERMISSIONS.INVENTORY_VIEW));
  assert.ok(financeDirectorPermissions.includes(PERMISSIONS.INVENTORY_MANAGE));

  // B. Mutasi Stok: masuk, keluar, penyesuaian, transfer, riwayat.
  assert.ok(financeDirectorPermissions.includes(PERMISSIONS.INVENTORY_MUTATE));

  // C. Laporan: persediaan material, riwayat transaksi stok, export Excel.
  assert.ok(financeDirectorPermissions.includes(PERMISSIONS.REPORTS_MATERIAL_VIEW));
  assert.ok(financeDirectorPermissions.includes(PERMISSIONS.REPORTS_MATERIAL_EXPORT));

  // Hapus master tetap dibatasi SUPER ADMIN secara default.
  assert.ok(!financeDirectorPermissions.includes(PERMISSIONS.INVENTORY_DELETE));
});

test("SUPER ADMIN juga dapat melihat dan mengekspor laporan material", () => {
  const superAdminPermissions = ROLE_PERMISSIONS_MAP[ROLES.SUPER_ADMIN];
  assert.ok(superAdminPermissions.includes(PERMISSIONS.REPORTS_MATERIAL_VIEW));
  assert.ok(superAdminPermissions.includes(PERMISSIONS.REPORTS_MATERIAL_EXPORT));
});

test("sidebar DIREKTUR KEUANGAN menampilkan Inventory dan Laporan Persediaan Material", () => {
  const user = { roleName: ROLES.DIREKTUR_KEUANGAN, permissions: financeDirectorPermissions };
  const hrefs = getDashboardNavGroups(user)
    .flatMap((group) => group.items)
    .map((item) => item.href);

  assert.ok(hrefs.includes("/dashboard/inventory"));
  assert.ok(hrefs.includes("/dashboard/reports/inventory-stock"));
  assert.ok(hrefs.includes("/dashboard/reports/material-usage"));
});
