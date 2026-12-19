import assert from "node:assert/strict";
import test from "node:test";
import {
  PERMISSIONS,
  ROLES,
  ROLE_PERMISSIONS_MAP,
} from "@/lib/rbac-constants";
import { getHeadTechnicianAttention } from "@/lib/dashboard-data";

test("role KEPALA_TEKNISI memiliki izin baca saja", () => {
  const perms = ROLE_PERMISSIONS_MAP[ROLES.KEPALA_TEKNISI];
  for (const key of [
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.TICKETS_VIEW,
    PERMISSIONS.TECHNICIANS_VIEW,
    PERMISSIONS.TECHNICIANS_PERFORMANCE_VIEW,
    PERMISSIONS.NETWORK_MAP_VIEW,
    PERMISSIONS.NOTIFICATIONS_VIEW,
  ]) {
    assert.ok(perms.includes(key), `${key} harus dimiliki KEPALA_TEKNISI`);
  }
});

test("role KEPALA_TEKNISI tidak memiliki izin mutasi", () => {
  const forbidden = [
    PERMISSIONS.TICKETS_CREATE,
    PERMISSIONS.TICKETS_UPDATE,
    PERMISSIONS.TICKETS_ASSIGN,
    PERMISSIONS.TICKETS_TAKE,
    PERMISSIONS.TICKETS_COMPLETE,
    PERMISSIONS.CUSTOMERS_MANAGE,
    PERMISSIONS.INVENTORY_USE_TICKET,
    PERMISSIONS.INVENTORY_MANAGE,
    PERMISSIONS.INVENTORY_MUTATE,
    PERMISSIONS.INVENTORY_DELETE,
    PERMISSIONS.NETWORK_MAP_MANAGE,
  ];
  for (const key of forbidden) {
    assert.ok(
      !ROLE_PERMISSIONS_MAP[ROLES.KEPALA_TEKNISI].includes(key),
      `${key} tidak boleh untuk KEPALA_TEKNISI`
    );
  }
});

test("getHeadTechnicianAttention menolak tanpa izin tickets.view", async () => {
  const user = { id: "user-no-permissions", permissions: [] };
  assert.equal(await getHeadTechnicianAttention(user), null);
});
