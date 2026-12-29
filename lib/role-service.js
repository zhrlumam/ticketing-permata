import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import {
  dispatchQueuedPushes,
  getActiveUserIdsByRole,
  notifyUsers,
} from "@/lib/notification-service";
import {
  getAutoGrantedPermissionsForMenus,
  getMenuKeysForPermission,
  getMenuPermissionDefinitions,
  getMenuPermissionKey,
  getMenuRequiredPermissions,
  isMenuLeafPermissionKey,
  isMenuPermissionKey,
  MENU_CONFIGURED_PERMISSION_KEY,
} from "@/lib/menu-access";
import { ensureMenuPermissions } from "@/lib/menu-permissions";
import { ROLES } from "@/lib/rbac-constants";
import { ServiceError } from "@/lib/service-error";

const ROLE_DISPLAY_ORDER = [
  ROLES.SUPER_ADMIN,
  ROLES.DIREKTUR_KEUANGAN,
  ROLES.DIREKTUR_OPERASIONAL,
  ROLES.HELPDESK,
  ROLES.NOC,
  ROLES.TEKNISI,
  ROLES.SERPO,
];

function roleUserCount(role) {
  const counts = role?._count || {};
  return (counts.users || 0) + (counts.additionalUsers || 0);
}

function sortRoles(roles) {
  return [...roles].sort((a, b) => {
    const indexA = ROLE_DISPLAY_ORDER.indexOf(a.name);
    const indexB = ROLE_DISPLAY_ORDER.indexOf(b.name);
    if (indexA === -1 && indexB === -1) return a.name.localeCompare(b.name);
    if (indexA === -1) return 1;
    if (indexB === -1) return -1;
    return indexA - indexB;
  });
}

export async function listRolesAndPermissions() {
  // Pastikan permission menu (menu.<key>) tersedia di database. Menu baru
  // otomatis masuk daftar pengaturan tanpa perlu mengubah seed/rbac manual.
  await ensureMenuPermissions();

  const [roles, allPermissions] = await Promise.all([
    prisma.role.findMany({
      select: {
        id: true,
        name: true,
        description: true,
        _count: {
          select: { users: true, additionalUsers: true },
        },
        permissions: {
          orderBy: {
            permission: { key: "asc" },
          },
          select: {
            permission: {
              select: {
                id: true,
                key: true,
                description: true,
              },
            },
          },
        },
      },
    }),
    prisma.permission.findMany({
      orderBy: { key: "asc" },
      select: {
        id: true,
        key: true,
        description: true,
      },
    }),
  ]);

  const sortedRoles = sortRoles(roles).map((role) => ({
    id: role.id,
    name: role.name,
    description: role.description,
    userCount: roleUserCount(role),
    // SUPER ADMIN selalu memiliki akses penuh, tidak bergantung RolePermission.
    permissions:
      role.name === ROLES.SUPER_ADMIN
        ? allPermissions
        : role.permissions.map((rp) => rp.permission),
  }));

  return {
    roles: sortedRoles,
    // Permission menu diatur pada panel Pengaturan Menu, bukan editor
    // permission fitur.
    allPermissions: allPermissions.filter(
      (permission) => !isMenuPermissionKey(permission.key)
    ),
  };
}

function toUpdatedRole(refreshed) {
  return {
    id: refreshed.id,
    name: refreshed.name,
    description: refreshed.description,
    userCount: roleUserCount(refreshed),
    permissions: refreshed.permissions.map((rp) => rp.permission),
  };
}

export async function updateRolePermissionsWithAudit({
  actor,
  roleId,
  permissionKeys,
  meta,
}) {
  // Permission menu (menu.*) hanya diatur lewat updateRoleMenuPermissionsWithAudit
  // dan tidak boleh terhapus saat editor permission fitur menyimpan perubahan.
  const featurePermissionKeys = [
    ...new Set(permissionKeys.filter((key) => !isMenuPermissionKey(key))),
  ];

  const pendingPushes = [];
  const updatedRole = await prisma.$transaction(async (tx) => {
    const role = await tx.role.findUnique({
      where: { id: roleId },
      select: {
        id: true,
        name: true,
        description: true,
        permissions: {
          select: {
            permissionId: true,
            permission: {
              select: {
                id: true,
                key: true,
              },
            },
          },
        },
      },
    });

    if (!role) {
      throw new ServiceError(404, "Role tidak ditemukan.");
    }

    if (role.name === ROLES.SUPER_ADMIN) {
      throw new ServiceError(
        403,
        "Permission role SUPER ADMIN tidak dapat diubah. SUPER ADMIN selalu memiliki akses penuh ke semua fitur dan menu."
      );
    }

    const dbPermissions = await tx.permission.findMany({
      where: {
        key: { in: featurePermissionKeys },
      },
      select: {
        id: true,
        key: true,
        description: true,
      },
    });

    if (dbPermissions.length !== featurePermissionKeys.length) {
      const foundSet = new Set(dbPermissions.map((p) => p.key));
      const unknown = featurePermissionKeys.filter((k) => !foundSet.has(k));
      throw new ServiceError(
        400,
        `Permission tidak dikenali: ${unknown.join(", ")}`
      );
    }

    const currentAllKeys = role.permissions.map((rp) => rp.permission.key);
    const currentKeys = currentAllKeys
      .filter((key) => !isMenuPermissionKey(key))
      .sort();
    const nextKeys = [...featurePermissionKeys].sort();
    const existingMenuPermissionIds = role.permissions
      .filter((rp) => isMenuPermissionKey(rp.permission.key))
      .map((rp) => rp.permissionId);

    // Sinkronisasi dua arah: bila role sudah memiliki pengaturan menu
    // tersimpan dan admin menambahkan permission fitur baru, menu terkait
    // otomatis diaktifkan agar akses halaman langsung berlaku. Untuk role
    // yang belum punya konfigurasi menu, fallback menu default dari
    // permission fitur sudah menangani akses tersebut.
    const hadMenuConfiguration = currentAllKeys.some(isMenuPermissionKey);
    const addedFeatureKeys = nextKeys.filter(
      (key) => !currentKeys.includes(key)
    );
    const autoMenuKeys = hadMenuConfiguration
      ? [
          ...new Set(
            addedFeatureKeys.flatMap((key) =>
              getMenuKeysForPermission(key).map((menuKey) =>
                getMenuPermissionKey(menuKey)
              )
            )
          ),
        ].filter((key) => !currentAllKeys.includes(key))
      : [];

    // Non-SUPER ADMIN dengan permission roles.manage hanya boleh mengatur permission yang dimilikinya.
    if (actor.roleName !== ROLES.SUPER_ADMIN) {
      const actorPermSet = new Set(actor.permissions || []);
      const currentSet = new Set(currentKeys);
      const nextSet = new Set(nextKeys);

      const added = nextKeys.filter((k) => !currentSet.has(k));
      const removed = currentKeys.filter((k) => !nextSet.has(k));
      const unauthorizedChanges = [...added, ...removed].filter(
        (k) => !actorPermSet.has(k)
      );

      if (unauthorizedChanges.length > 0) {
        throw new ServiceError(
          403,
          "Anda tidak berhak mengubah permission yang tidak Anda miliki."
        );
      }
    }

    const autoMenuPermissions =
      autoMenuKeys.length > 0
        ? await tx.permission.findMany({
            where: { key: { in: autoMenuKeys } },
            select: { id: true, key: true },
          })
        : [];

    const isUnchanged =
      currentKeys.length === nextKeys.length &&
      currentKeys.every((key, index) => key === nextKeys[index]) &&
      autoMenuPermissions.length === 0;

    if (!isUnchanged) {
      const desiredIds = [
        ...dbPermissions.map((p) => p.id),
        ...autoMenuPermissions.map((p) => p.id),
      ];
      const keepIds = [
        ...new Set([...desiredIds, ...existingMenuPermissionIds]),
      ];

      await tx.rolePermission.deleteMany({
        where: {
          roleId: role.id,
          permissionId: { notIn: keepIds },
        },
      });

      if (desiredIds.length > 0) {
        await tx.rolePermission.createMany({
          data: desiredIds.map((permissionId) => ({
            roleId: role.id,
            permissionId,
          })),
          skipDuplicates: true,
        });
      }

      await recordAuditLog(tx, {
        userId: actor.id,
        action: "ROLE_PERMISSIONS_UPDATED",
        entity: "Role",
        entityId: role.id,
        oldData: {
          roleName: role.name,
          permissions: currentKeys,
        },
        newData: {
          roleName: role.name,
          permissions: nextKeys,
          ...(autoMenuPermissions.length > 0
            ? {
                autoGrantedMenus: autoMenuPermissions.map(
                  (permission) => permission.key
                ),
              }
            : {}),
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      const superAdminIds = (
        await getActiveUserIdsByRole(tx, ROLES.SUPER_ADMIN)
      ).filter((id) => id !== actor.id);
      if (superAdminIds.length > 0) {
        const added = nextKeys.filter((k) => !currentKeys.includes(k));
        const removed = currentKeys.filter((k) => !nextKeys.includes(k));
        await notifyUsers(tx, superAdminIds, {
          title: "Perubahan Permission Role",
          message: `Permission role ${role.name} diperbarui oleh ${actor.name || "Admin"} (+${added.length} / -${removed.length}).`,
          url: `/dashboard/roles`,
          tag: `security-role-perm-${role.id}-${Date.now()}`,
          sendPush: true,
          deduplicateByMessage: true,
          pushQueue: pendingPushes,
        });
      }
    }

    const refreshed = await tx.role.findUnique({
      where: { id: role.id },
      select: {
        id: true,
        name: true,
        description: true,
        _count: { select: { users: true, additionalUsers: true } },
        permissions: {
          orderBy: { permission: { key: "asc" } },
          select: {
            permission: {
              select: {
                id: true,
                key: true,
                description: true,
              },
            },
          },
        },
      },
    });

    return toUpdatedRole(refreshed);
  });

  dispatchQueuedPushes(pendingPushes);
  return updatedRole;
}

export async function updateRoleMenuPermissionsWithAudit({
  actor,
  roleId,
  menuKeys,
  meta,
}) {
  await ensureMenuPermissions();

  return prisma.$transaction(async (tx) => {
    const role = await tx.role.findUnique({
      where: { id: roleId },
      select: {
        id: true,
        name: true,
        description: true,
        permissions: {
          select: {
            permissionId: true,
            permission: {
              select: {
                id: true,
                key: true,
              },
            },
          },
        },
      },
    });

    if (!role) {
      throw new ServiceError(404, "Role tidak ditemukan.");
    }

    if (role.name === ROLES.SUPER_ADMIN) {
      throw new ServiceError(
        403,
        "Pengaturan menu role SUPER ADMIN tidak dapat diubah. SUPER ADMIN selalu memiliki akses penuh ke semua menu."
      );
    }

    const knownMenuKeys = new Set(
      getMenuPermissionDefinitions().map((definition) => definition.key)
    );
    const nextMenuKeys = [...new Set(menuKeys)].sort();
    const unknownMenuKeys = nextMenuKeys.filter(
      (key) => !knownMenuKeys.has(key)
    );
    if (unknownMenuKeys.length > 0) {
      throw new ServiceError(
        400,
        `Menu tidak dikenali: ${unknownMenuKeys.join(", ")}`
      );
    }

    const currentAllKeys = role.permissions.map((rp) => rp.permission.key);
    const currentMenuKeys = currentAllKeys
      .filter(isMenuLeafPermissionKey)
      .sort();
    const hadMenuConfiguration = currentAllKeys.includes(
      MENU_CONFIGURED_PERMISSION_KEY
    );

    // Mengaktifkan menu juga memberikan permission fitur yang dibutuhkan
    // menu tersebut bila role belum memilikinya, agar menu langsung dapat
    // dibuka. Permission fitur yang sudah ada tidak dicabut saat menu off.
    const autoGrantKeys = getAutoGrantedPermissionsForMenus(
      nextMenuKeys,
      role.name,
      currentAllKeys
    );

    if (actor.roleName !== ROLES.SUPER_ADMIN) {
      const actorPermSet = new Set(actor.permissions || []);
      const notOwned = autoGrantKeys.filter((key) => !actorPermSet.has(key));
      if (notOwned.length > 0) {
        throw new ServiceError(
          403,
          "Anda tidak berhak memberikan menu yang membutuhkan permission yang tidak Anda miliki."
        );
      }

      const changedMenuKeys = [
        ...new Set([...currentMenuKeys, ...nextMenuKeys]),
      ].filter(
        (key) =>
          currentMenuKeys.includes(key) !== nextMenuKeys.includes(key)
      );
      for (const menuKey of changedMenuKeys) {
        const requiredPermissions = getMenuRequiredPermissions(menuKey);
        if (
          requiredPermissions.length > 0 &&
          !requiredPermissions.some((key) => actorPermSet.has(key))
        ) {
          throw new ServiceError(
            403,
            "Anda tidak berhak mengubah menu yang membutuhkan permission yang tidak Anda miliki."
          );
        }
      }
    }

    const neededKeys = [...new Set([...nextMenuKeys, ...autoGrantKeys])];
    const dbPermissions =
      neededKeys.length > 0
        ? await tx.permission.findMany({
            where: { key: { in: neededKeys } },
            select: { id: true, key: true },
          })
        : [];
    const configuredPermissionId = await tx.permission
      .findUnique({
        where: { key: MENU_CONFIGURED_PERMISSION_KEY },
        select: { id: true },
      })
      .then((permission) => permission?.id || null);
    const permissionIdByKey = new Map(
      dbPermissions.map((permission) => [permission.key, permission.id])
    );
    const desiredMenuIds = nextMenuKeys
      .map((key) => permissionIdByKey.get(key))
      .filter(Boolean);
    const autoGrantIds = autoGrantKeys
      .map((key) => permissionIdByKey.get(key))
      .filter(Boolean);

    const currentFeaturePermissionIds = role.permissions
      .filter((rp) => !isMenuPermissionKey(rp.permission.key))
      .map((rp) => rp.permissionId);
    const configuredIds = configuredPermissionId ? [configuredPermissionId] : [];
    const keepIds = [
      ...new Set([
        ...currentFeaturePermissionIds,
        ...configuredIds,
        ...desiredMenuIds,
        ...autoGrantIds,
      ]),
    ];

    await tx.rolePermission.deleteMany({
      where: {
        roleId: role.id,
        ...(keepIds.length > 0 ? { permissionId: { notIn: keepIds } } : {}),
      },
    });

    const rows = [...configuredIds, ...desiredMenuIds, ...autoGrantIds].map(
      (permissionId) => ({
        roleId: role.id,
        permissionId,
      })
    );
    if (rows.length > 0) {
      await tx.rolePermission.createMany({
        data: rows,
        skipDuplicates: true,
      });
    }

    const isMenuUnchanged =
      currentMenuKeys.length === nextMenuKeys.length &&
      currentMenuKeys.every((key, index) => key === nextMenuKeys[index]);

    if (
      !hadMenuConfiguration ||
      !isMenuUnchanged ||
      autoGrantKeys.length > 0
    ) {
      await recordAuditLog(tx, {
        userId: actor.id,
        action: "ROLE_MENUS_UPDATED",
        entity: "Role",
        entityId: role.id,
        oldData: {
          roleName: role.name,
          menuKeys: currentMenuKeys,
        },
        newData: {
          roleName: role.name,
          menuKeys: nextMenuKeys,
          grantedPermissions: autoGrantKeys.sort(),
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    }

    const refreshed = await tx.role.findUnique({
      where: { id: role.id },
      select: {
        id: true,
        name: true,
        description: true,
        _count: { select: { users: true, additionalUsers: true } },
        permissions: {
          orderBy: { permission: { key: "asc" } },
          select: {
            permission: {
              select: {
                id: true,
                key: true,
                description: true,
              },
            },
          },
        },
      },
    });

    return toUpdatedRole(refreshed);
  });
}
