import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import {
  FINANCE_DIRECTOR_ONLY_PERMISSIONS,
  ROLES,
  SUPER_ADMIN_REQUIRED_PERMISSIONS,
} from "@/lib/rbac-constants";
import { ServiceError } from "@/lib/service-error";

const ROLE_DISPLAY_ORDER = [
  ROLES.SUPER_ADMIN,
  ROLES.DIREKTUR_KEUANGAN,
  ROLES.DIREKTUR_OPERASIONAL,
  ROLES.HELPDESK,
  ROLES.NOC,
  ROLES.TEKNISI,
];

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
  const [roles, allPermissions] = await Promise.all([
    prisma.role.findMany({
      select: {
        id: true,
        name: true,
        description: true,
        _count: {
          select: { users: true },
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
    userCount: role._count.users,
    permissions: role.permissions.map((rp) => rp.permission),
  }));

  return {
    roles: sortedRoles,
    allPermissions,
  };
}

export async function updateRolePermissionsWithAudit({
  actor,
  roleId,
  permissionKeys,
  meta,
}) {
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

    if (
      role.name === ROLES.SUPER_ADMIN &&
      actor.roleName !== ROLES.SUPER_ADMIN
    ) {
      throw new ServiceError(
        403,
        "Anda tidak berhak mengubah permission role SUPER ADMIN."
      );
    }

    const dbPermissions = await tx.permission.findMany({
      where: {
        key: { in: permissionKeys },
      },
      select: {
        id: true,
        key: true,
        description: true,
      },
    });

    if (dbPermissions.length !== permissionKeys.length) {
      const foundSet = new Set(dbPermissions.map((p) => p.key));
      const unknown = permissionKeys.filter((k) => !foundSet.has(k));
      throw new ServiceError(
        400,
        `Permission tidak dikenali: ${unknown.join(", ")}`
      );
    }

    // Aturan DESIGN.md: Arsip keuangan hanya dapat dikelola DIREKTUR KEUANGAN.
    // SUPER ADMIN tidak otomatis mendapatkan akses arsip keuangan.
    if (role.name !== ROLES.DIREKTUR_KEUANGAN) {
      const disallowedFinance = permissionKeys.filter((key) =>
        FINANCE_DIRECTOR_ONLY_PERMISSIONS.includes(key)
      );
      if (disallowedFinance.length > 0) {
        throw new ServiceError(
          403,
          "Permission arsip keuangan hanya boleh dimiliki oleh role DIREKTUR KEUANGAN sesuai aturan sistem."
        );
      }
    }

    // Pastikan SUPER ADMIN tidak kehilangan permission inti sistem agar tidak terkunci.
    if (role.name === ROLES.SUPER_ADMIN) {
      const requestedSet = new Set(permissionKeys);
      const missingCore = SUPER_ADMIN_REQUIRED_PERMISSIONS.filter(
        (key) => !requestedSet.has(key)
      );
      if (missingCore.length > 0) {
        throw new ServiceError(
          400,
          `Permission inti SUPER ADMIN tidak dapat dihapus: ${missingCore.join(", ")}`
        );
      }
    }

    const currentKeys = role.permissions
      .map((rp) => rp.permission.key)
      .sort();
    const nextKeys = [...permissionKeys].sort();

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

    const isUnchanged =
      currentKeys.length === nextKeys.length &&
      currentKeys.every((key, index) => key === nextKeys[index]);

    if (!isUnchanged) {
      const desiredIds = dbPermissions.map((p) => p.id);

      await tx.rolePermission.deleteMany({
        where: {
          roleId: role.id,
          permissionId: { notIn: desiredIds },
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
        _count: { select: { users: true } },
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

    return {
      id: refreshed.id,
      name: refreshed.name,
      description: refreshed.description,
      userCount: refreshed._count.users,
      permissions: refreshed.permissions.map((rp) => rp.permission),
    };
  });
}
