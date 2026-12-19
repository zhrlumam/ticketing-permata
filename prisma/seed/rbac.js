import {
  ROLE_DEFINITIONS,
  PERMISSION_DEFINITIONS,
  ROLE_PERMISSIONS_MAP,
} from "../../lib/rbac-constants.js";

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

  for (const [roleName, permissionKeys] of Object.entries(
    ROLE_PERMISSIONS_MAP
  )) {
    const role = roleRecords.get(roleName);
    if (!role) continue;

    const desiredPermissionIds = permissionKeys
      .map((key) => permissionRecords.get(key)?.id)
      .filter(Boolean);

    await prisma.$transaction(async (tx) => {
      // Permission menu (menu.*) dikelola lewat pengaturan menu per role;
      // seed RBAC tidak boleh menghapus konfigurasi menu yang sudah tersimpan.
      const menuPermissions = await tx.permission.findMany({
        where: { key: { startsWith: "menu." } },
        select: { id: true },
      });
      const keepPermissionIds = [
        ...desiredPermissionIds,
        ...menuPermissions.map((permission) => permission.id),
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
    });
  }

  return {
    roles: roleRecords.size,
    permissions: permissionRecords.size,
  };
}
