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
  getMenuPermissionKey,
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
  assert.equal(hasPermission(superAdmin, PERMISSIONS.NETWORK_MAP_MANAGE), true);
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

test("menambah permission fitur otomatis mengaktifkan menu terkait pada role terkonfigurasi", async () => {
  const runId = `TEST-AUTO-MENU-${Date.now()}`;
  // Pastikan permission menu sudah tersinkron ke database.
  await listRolesAndPermissions();

  const [configuredPermission, superAdminRole] = await Promise.all([
    prisma.permission.findUnique({
      where: { key: "menu.__configured" },
      select: { id: true },
    }),
    prisma.role.findUnique({
      where: { name: ROLES.SUPER_ADMIN },
      select: { id: true },
    }),
  ]);
  assert.ok(configuredPermission, "Permission menu.__configured harus ada.");
  assert.ok(superAdminRole, "Role SUPER ADMIN harus ada.");

  let actor = await prisma.user.findFirst({
    where: { role: { name: ROLES.SUPER_ADMIN }, isActive: true },
    select: { id: true, name: true },
  });
  const createdActor = !actor;
  if (!actor) {
    actor = await prisma.user.create({
      data: {
        name: `${runId}-ACTOR`,
        email: `${runId.toLowerCase()}-actor@test.local`,
        password: "not-used-in-test",
        isActive: true,
        roleId: superAdminRole.id,
      },
      select: { id: true, name: true },
    });
  }

  const configuredRole = await prisma.role.create({
    data: { name: `${runId}-CONFIGURED`, description: "Test auto menu" },
    select: { id: true, name: true },
  });
  const plainRole = await prisma.role.create({
    data: { name: `${runId}-PLAIN`, description: "Test tanpa konfigurasi menu" },
    select: { id: true, name: true },
  });

  const superAdminActor = {
    id: actor.id,
    name: actor.name || "Super Admin",
    roleName: ROLES.SUPER_ADMIN,
    permissions: [],
  };

  try {
    await prisma.rolePermission.create({
      data: {
        roleId: configuredRole.id,
        permissionId: configuredPermission.id,
      },
    });

    const updatedConfigured = await updateRolePermissionsWithAudit({
      actor: superAdminActor,
      roleId: configuredRole.id,
      permissionKeys: [PERMISSIONS.TICKETS_VIEW],
      meta: {},
    });
    const configuredKeys = updatedConfigured.permissions.map(
      (permission) => permission.key
    );
    assert.ok(configuredKeys.includes(PERMISSIONS.TICKETS_VIEW));
    assert.ok(
      configuredKeys.includes(getMenuPermissionKey("tickets")),
      "Role terkonfigurasi harus otomatis mendapat menu.tickets"
    );
    assert.equal(
      hasMenuAccess(
        { roleName: configuredRole.name, permissions: configuredKeys },
        "tickets"
      ),
      true
    );

    // Role yang belum punya konfigurasi menu tetap memakai fallback default
    // dan tidak dipaksa mendapat key menu.* eksplisit.
    const updatedPlain = await updateRolePermissionsWithAudit({
      actor: superAdminActor,
      roleId: plainRole.id,
      permissionKeys: [PERMISSIONS.TICKETS_VIEW],
      meta: {},
    });
    const plainKeys = updatedPlain.permissions.map(
      (permission) => permission.key
    );
    assert.ok(plainKeys.includes(PERMISSIONS.TICKETS_VIEW));
    assert.equal(plainKeys.includes(getMenuPermissionKey("tickets")), false);
    assert.equal(
      hasMenuAccess(
        { roleName: plainRole.name, permissions: plainKeys },
        "tickets"
      ),
      true
    );
  } finally {
    await prisma.notification.deleteMany({
      where: {
        title: "Perubahan Permission Role",
        message: {
          contains: configuredRole.name,
        },
      },
    });
    await prisma.notification.deleteMany({
      where: {
        title: "Perubahan Permission Role",
        message: {
          contains: plainRole.name,
        },
      },
    });
    await prisma.auditLog.deleteMany({
      where: {
        entityId: { in: [configuredRole.id, plainRole.id] },
      },
    });
    await prisma.role.deleteMany({
      where: { id: { in: [configuredRole.id, plainRole.id] } },
    });
    if (createdActor) {
      await prisma.auditLog.deleteMany({ where: { userId: actor.id } });
      await prisma.user.deleteMany({ where: { id: actor.id } });
    }
  }
});
