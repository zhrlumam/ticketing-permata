import {
  ROLE_DEFINITIONS,
  PERMISSION_DEFINITIONS,
  ROLE_PERMISSIONS_MAP,
} from "../../lib/rbac-constants.js";
import {
  MENU_CONFIGURED_PERMISSION_KEY,
  getDefaultMenuPermissionKeysForRole,
  getMenuConfiguredPermissionDefinition,
  getMenuPermissionDefinitions,
} from "../../lib/menu-access.js";

export async function seedRbac(prisma) {
  const roleRecords = new Map();
  for (const roleDef of ROLE_DEFINITIONS) {
    const role = await prisma.role.upsert({
      where: { name: roleDef.name },
      update: { description: roleDef.description },
      create: {
        name: roleDef.name,
        description: roleDef.description,
      },
    });
    roleRecords.set(role.name, role);
  }

  const permissionRecords = new Map();
  for (const permDef of PERMISSION_DEFINITIONS) {
    const permission = await prisma.permission.upsert({
      where: { key: permDef.key },
      update: { description: permDef.description },
      create: {
        key: permDef.key,
        description: permDef.description,
      },
    });
    permissionRecords.set(permission.key, permission);
  }

  // Permission menu (menu.<key>) disiapkan di seed agar fresh install langsung
  // memiliki konfigurasi sidebar default. Role yang sudah punya pengaturan menu
  // tidak ditimpa saat seed ulang.
  const menuPermissionDefinitions = [
    ...getMenuPermissionDefinitions(),
    getMenuConfiguredPermissionDefinition(),
  ];
  const menuPermissionRecords = new Map();
  for (const menuDef of menuPermissionDefinitions) {
    const permission = await prisma.permission.upsert({
      where: { key: menuDef.key },
      update: { description: menuDef.description },
      create: {
        key: menuDef.key,
        description: menuDef.description,
      },
    });
    menuPermissionRecords.set(permission.key, permission);
  }

  const configuredMenuPermissionId =
    menuPermissionRecords.get(MENU_CONFIGURED_PERMISSION_KEY)?.id || null;
  const allMenuPermissionIds = [...menuPermissionRecords.values()].map(
    (permission) => permission.id
  );

  for (const [roleName, permissionKeys] of Object.entries(
    ROLE_PERMISSIONS_MAP
  )) {
    const role = roleRecords.get(roleName);
    if (!role) continue;

    const desiredPermissionIds = permissionKeys
      .map((key) => permissionRecords.get(key)?.id)
      .filter(Boolean);

    await prisma.$transaction(async (tx) => {
      const existingMenuAssignmentCount = await tx.rolePermission.count({
        where: {
          roleId: role.id,
          permission: { key: { startsWith: "menu." } },
        },
      });

      const keepPermissionIds = [
        ...desiredPermissionIds,
        ...allMenuPermissionIds,
      ];

      await tx.rolePermission.deleteMany({
        where: {
          roleId: role.id,
          ...(keepPermissionIds.length > 0
            ? { permissionId: { notIn: keepPermissionIds } }
            : {}),
        },
      });

      if (desiredPermissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: desiredPermissionIds.map((permissionId) => ({
            roleId: role.id,
            permissionId,
          })),
          skipDuplicates: true,
        });
      }

      if (existingMenuAssignmentCount === 0) {
        const defaultMenuKeys = getDefaultMenuPermissionKeysForRole(
          roleName,
          permissionKeys
        );
        const defaultMenuRows = [
          configuredMenuPermissionId,
          ...defaultMenuKeys.map((key) => menuPermissionRecords.get(key)?.id),
        ]
          .filter(Boolean)
          .map((permissionId) => ({
            roleId: role.id,
            permissionId,
          }));

        if (defaultMenuRows.length > 0) {
          await tx.rolePermission.createMany({
            data: defaultMenuRows,
            skipDuplicates: true,
          });
        }
      }
    });
  }

  return {
    roles: roleRecords.size,
    permissions: permissionRecords.size,
    menuPermissions: menuPermissionDefinitions.length,
  };
}
