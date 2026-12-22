import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import {
  PERMISSION_DEFINITIONS,
  PERMISSIONS,
  ROLES,
  ROLE_PERMISSIONS_MAP,
} from "@/lib/rbac-constants";
import {
  hasMenuAccess,
  canAccessMenuItem,
  MENU_ACCESS_GROUPS,
} from "@/lib/menu-access";
import {
  hasAnyPermission,
  hasPermission,
} from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  listRolesAndPermissions,
  updateRoleMenuPermissionsWithAudit,
  updateRolePermissionsWithAudit,
} from "@/lib/role-service";

test.after(async () => {
  await prisma.$disconnect();
});

test("SUPER ADMIN memiliki seluruh permission fitur secara default", () => {
  const superAdminKeys = ROLE_PERMISSIONS_MAP[ROLES.SUPER_ADMIN];
  for (const definition of PERMISSION_DEFINITIONS) {
    assert.ok(
      superAdminKeys.includes(definition.key),
      `SUPER ADMIN wajib memiliki ${definition.key}`
    );
  }
});

test("pengecekan permission SUPER ADMIN selalu true tanpa bergantung daftar tersimpan", () => {
  const superAdmin = {
    roleName: ROLES.SUPER_ADMIN,
    permissions: [],
  };
  assert.equal(hasPermission(superAdmin, PERMISSIONS.ROLES_MANAGE), true);
  assert.equal(hasPermission(superAdmin, PERMISSIONS.FINANCE_REPORTS_MANAGE), true);
  assert.equal(hasPermission(superAdmin, PERMISSIONS.TICKETS_TAKE), true);
  assert.equal(hasAnyPermission(superAdmin, [PERMISSIONS.TICKETS_COMPLETE]), true);
  assert.equal(hasMenuAccess(superAdmin, "roles"), true);

  for (const item of MENU_ACCESS_GROUPS.flatMap((group) => group.items)) {
    assert.equal(canAccessMenuItem(item, superAdmin), true);
  }
});

test("role SUPER ADMIN tidak dapat diubah permission maupun menunya lewat service", async () => {
  const role = await prisma.role.findUnique({
    where: { name: ROLES.SUPER_ADMIN },
    select: { id: true },
  });
  assert.ok(role, "Role SUPER ADMIN harus ada di database.");

  const actor = {
    id: "test-super-admin",
    roleName: ROLES.SUPER_ADMIN,
    permissions: [],
  };

  await assert.rejects(
    updateRolePermissionsWithAudit({
      actor,
      roleId: role.id,
      permissionKeys: [],
      meta: {},
    }),
    (error) => error.statusCode === 403
  );
  await assert.rejects(
    updateRoleMenuPermissionsWithAudit({
      actor,
      roleId: role.id,
      menuKeys: [],
      meta: {},
    }),
    (error) => error.statusCode === 403
  );

  const { roles, allPermissions } = await listRolesAndPermissions();
  const superAdminRole = roles.find((item) => item.name === ROLES.SUPER_ADMIN);
  assert.ok(superAdminRole);
  const keySet = new Set(superAdminRole.permissions.map((permission) => permission.key));
  for (const permission of allPermissions) {
    assert.ok(keySet.has(permission.key));
  }
});
