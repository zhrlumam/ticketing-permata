import { prisma } from "@/lib/prisma";
import {
  MENU_CONFIGURED_PERMISSION_KEY,
  MENU_PERMISSION_PREFIX,
  getDefaultMenuPermissionKeysForRole,
  getMenuConfiguredPermissionDefinition,
  getMenuPermissionDefinitions,
  isMenuPermissionKey,
} from "@/lib/menu-access";

let syncPromise = null;

async function syncMenuPermissions(db) {
  const definitions = [
    ...getMenuPermissionDefinitions(),
    getMenuConfiguredPermissionDefinition(),
  ];

  return db.$transaction(async (tx) => {
    const existingConfigured = await tx.permission.findUnique({
      where: { key: MENU_CONFIGURED_PERMISSION_KEY },
      select: { id: true },
    });
    const isFirstSync = !existingConfigured;

    for (const definition of definitions) {
      await tx.permission.upsert({
        where: { key: definition.key },
        update: { description: definition.description },
        create: definition,
      });
    }

    if (!isFirstSync) {
      return { backfilled: 0 };
    }

    // Database lama: permission menu belum pernah ada. Berikan menu default
    // yang dihitung dari permission fitur tiap role agar akses sidebar yang
    // sudah berjalan tetap sama setelah fitur pengaturan menu aktif.
    const [roles, menuPermissions] = await Promise.all([
      tx.role.findMany({
        select: {
          id: true,
          name: true,
          permissions: {
            select: { permission: { select: { key: true } } },
          },
        },
      }),
      tx.permission.findMany({
        where: { key: { startsWith: MENU_PERMISSION_PREFIX } },
        select: { id: true, key: true },
      }),
    ]);

    const menuPermissionIdByKey = new Map(
      menuPermissions.map((permission) => [permission.key, permission.id])
    );
    const configuredPermissionId = menuPermissionIdByKey.get(
      MENU_CONFIGURED_PERMISSION_KEY
    );

    const rows = [];
    for (const role of roles) {
      const featureKeys = role.permissions
        .map((rp) => rp.permission.key)
        .filter((key) => !isMenuPermissionKey(key));
      const defaultMenuKeys = getDefaultMenuPermissionKeysForRole(
        role.name,
        featureKeys
      );
      if (configuredPermissionId) {
        rows.push({ roleId: role.id, permissionId: configuredPermissionId });
      }
      for (const key of defaultMenuKeys) {
        const permissionId = menuPermissionIdByKey.get(key);
        if (permissionId) {
          rows.push({ roleId: role.id, permissionId });
        }
      }
    }

    if (rows.length > 0) {
      await tx.rolePermission.createMany({ data: rows, skipDuplicates: true });
    }

    return { backfilled: rows.length };
  });
}

/**
 * Memastikan seluruh permission menu (menu.<key>) terdaftar di database.
 * Pada pemanggilan pertama di database lama, menu default tiap role diisi
 * otomatis beserta penanda konfigurasi menu. Menu baru yang ditambahkan ke
 * NAV_GROUPS setelahnya otomatis terdaftar sebagai permission baru tanpa
 * mengubah assignment menu role lain.
 */
export function ensureMenuPermissions() {
  if (!syncPromise) {
    syncPromise = syncMenuPermissions(prisma).catch((error) => {
      syncPromise = null;
      throw error;
    });
  }
  return syncPromise;
}
