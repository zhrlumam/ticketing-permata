import assert from "node:assert/strict";
import test from "node:test";
import { getDashboardNavGroups } from "@/lib/dashboard-navigation";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";

function navUser(roleName, permissions) {
  return { id: "test-user", name: "Test", roleName, permissions };
}

test("menu NOC dikelompokkan dalam grup NOC untuk SUPER ADMIN", () => {
  const groups = getDashboardNavGroups(
    navUser(ROLES.SUPER_ADMIN, [
      PERMISSIONS.DASHBOARD_VIEW,
      PERMISSIONS.TICKETS_VIEW,
      PERMISSIONS.TECHNICIANS_PERFORMANCE_VIEW,
      PERMISSIONS.NOC_PERFORMANCE_VIEW,
      PERMISSIONS.NOC_REPORT_VIEW,
    ])
  );

  const tiket = groups.find((g) => g.id === "tiket");
  const noc = groups.find((g) => g.id === "noc");

  assert.ok(tiket, "Grup Tiket harus ada.");
  assert.ok(noc, "Grup NOC harus ada.");
  assert.equal(noc.label, "NOC");

  const tiketHrefs = tiket.items.map((item) => item.href);
  assert.equal(tiketHrefs.includes("/dashboard/noc-performance"), false);
  assert.equal(tiketHrefs.includes("/dashboard/noc-form"), false);

  const nocHrefs = noc.items.map((item) => item.href);
  assert.ok(nocHrefs.includes("/dashboard/noc-performance"));
  assert.ok(nocHrefs.includes("/dashboard/noc-form"));

  // Grup NOC berada setelah Tiket dan sebelum Pelanggan & Wilayah.
  const ids = groups.map((g) => g.id);
  assert.ok(ids.indexOf("noc") > ids.indexOf("tiket"));
  assert.ok(
    ids.indexOf("pelanggan") === -1 || ids.indexOf("noc") < ids.indexOf("pelanggan")
  );
});

test("menu NOC role NOC tetap hanya menampilkan menu yang diizinkan", () => {
  const groups = getDashboardNavGroups(
    navUser(ROLES.NOC, [
      PERMISSIONS.DASHBOARD_VIEW,
      PERMISSIONS.TICKETS_VIEW,
      PERMISSIONS.NOC_REPORT_VIEW,
    ])
  );

  const tiket = groups.find((g) => g.id === "tiket");
  const noc = groups.find((g) => g.id === "noc");

  assert.ok(tiket);
  assert.ok(noc);
  assert.deepEqual(
    tiket.items.map((item) => item.href),
    ["/dashboard/tickets"]
  );
  assert.deepEqual(
    noc.items.map((item) => item.href),
    ["/dashboard/noc-form"]
  );
  assert.equal(
    noc.items.some((item) => item.href === "/dashboard/noc-performance"),
    false,
    "Role NOC tidak memiliki permission Performa NOC."
  );
});

test("grup NOC tidak tampil untuk role tanpa menu NOC", () => {
  const groups = getDashboardNavGroups(
    navUser(ROLES.TEKNISI, [
      PERMISSIONS.DASHBOARD_VIEW,
      PERMISSIONS.TICKETS_VIEW_ASSIGNED,
    ])
  );
  assert.equal(groups.some((g) => g.id === "noc"), false);
});
