import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import {
  dispatchQueuedPushes,
  getActiveUserIdsByRole,
  notifyUsers,
} from "@/lib/notification-service";
import {
  PERMISSIONS,
  ROLES,
} from "@/lib/rbac-constants";
import { ServiceError } from "@/lib/service-error";

const ROLE_WITH_PERMISSIONS_SELECT = {
  id: true,
  name: true,
  description: true,
  permissions: {
    select: {
      permission: { select: { key: true } },
    },
  },
};

export const USER_SAFE_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  avatarPath: true,
  avatarMimeType: true,
  isActive: true,
  roleId: true,
  createdAt: true,
  updatedAt: true,
  role: {
    select: {
      id: true,
      name: true,
      description: true,
    },
  },
  additionalRoles: {
    select: {
      role: {
        select: {
          id: true,
          name: true,
          description: true,
        },
      },
    },
  },
};

export function getAvatarUrl(user) {
  if (!user?.avatarPath) return null;
  const version = user.updatedAt
    ? encodeURIComponent(new Date(user.updatedAt).toISOString())
    : "";
  return version ? `/api/me/avatar/file?v=${version}` : "/api/me/avatar/file";
}

/** URL foto profil milik pengguna tertentu (untuk daftar/menu pengguna). */
export function getUserAvatarUrl(user) {
  if (!user?.avatarPath || !user?.id) return null;
  const version = user.updatedAt
    ? encodeURIComponent(new Date(user.updatedAt).toISOString())
    : "";
  return version
    ? `/api/users/${user.id}/avatar?v=${version}`
    : `/api/users/${user.id}/avatar`;
}

function serializeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    avatarUrl: getUserAvatarUrl(user),
    isActive: user.isActive,
    roleId: user.roleId,
    role: user.role,
    additionalRoles: (user.additionalRoles || [])
      .map((entry) => entry.role)
      .filter(Boolean),
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

function additionalRoleSummary(roles = []) {
  return roles.map((role) => ({ id: role.id, name: role.name }));
}

function additionalRolesSignature(roles = []) {
  return additionalRoleSummary(roles)
    .map((role) => `${role.id || ""}:${role.name || ""}`)
    .sort()
    .join(",");
}

function ensurePrimaryRoleAllowed(role) {
  if (role?.name === ROLES.SERPO) {
    throw new ServiceError(
      400,
      "Role SERPO hanya dapat dipasang sebagai role tambahan pada pengguna dengan role utama TEKNISI."
    );
  }
}

async function resolveAdditionalRoles({
  tx,
  actor,
  primaryRole,
  additionalRoleIds,
  currentRoles = [],
}) {
  // Field tidak dikirim oleh klien lama: pertahankan role tambahan yang ada
  // selama role utama tetap TEKNISI; role utama lain tidak boleh membawa SERPO.
  if (!Array.isArray(additionalRoleIds)) {
    return primaryRole.name === ROLES.TEKNISI ? currentRoles : [];
  }

  const requestedIds = [...new Set(additionalRoleIds.filter(Boolean))];
  if (requestedIds.length === 0) return [];

  if (primaryRole.name !== ROLES.TEKNISI) {
    throw new ServiceError(
      400,
      "Role tambahan SERPO hanya dapat dipasang pada pengguna dengan role utama TEKNISI."
    );
  }

  const roles = await tx.role.findMany({
    where: { id: { in: requestedIds } },
    select: ROLE_WITH_PERMISSIONS_SELECT,
  });

  if (roles.length !== requestedIds.length) {
    throw new ServiceError(404, "Role tambahan yang dipilih tidak ditemukan.");
  }

  for (const role of roles) {
    if (role.name !== ROLES.SERPO) {
      throw new ServiceError(
        400,
        "Role tambahan yang diizinkan hanya SERPO."
      );
    }
    ensureCanManageTargetRole(actor, role);
  }

  return roles;
}

function ensureCanManageTargetRole(actor, targetRole) {
  const targetRoleName =
    typeof targetRole === "string" ? targetRole : targetRole?.name;

  if (actor.roleName === ROLES.SUPER_ADMIN) {
    return;
  }

  if (targetRoleName === ROLES.SUPER_ADMIN) {
    throw new ServiceError(
      403,
      "Anda tidak berhak mengelola pengguna atau role SUPER ADMIN."
    );
  }

  const targetPermKeys = Array.isArray(targetRole?.permissions)
    ? targetRole.permissions.map((rp) => rp.permission?.key).filter(Boolean)
    : [];
  const actorPermSet = new Set(actor.permissions || []);
  const restrictedKeys = new Set([
    PERMISSIONS.ROLES_MANAGE,
    PERMISSIONS.USERS_MANAGE,
  ]);

  const hasEscalatedPermission = targetPermKeys.some(
    (key) => restrictedKeys.has(key) && !actorPermSet.has(key)
  );

  if (hasEscalatedPermission) {
    throw new ServiceError(
      403,
      "Anda tidak berhak mengelola role dengan hak akses di luar kewenangan Anda."
    );
  }
}

async function ensureNotLastSuperAdminChange(
  tx,
  targetUser,
  nextIsActive,
  nextRoleName
) {
  if (targetUser.role.name !== ROLES.SUPER_ADMIN) {
    return;
  }

  const isDeactivating = targetUser.isActive && nextIsActive === false;
  const isDemoting = nextRoleName !== ROLES.SUPER_ADMIN;

  if (!isDeactivating && !isDemoting) {
    return;
  }

  if (targetUser.isActive) {
    const activeSuperAdmins = await tx.user.count({
      where: {
        isActive: true,
        role: { name: ROLES.SUPER_ADMIN },
      },
    });

    if (activeSuperAdmins <= 1) {
      throw new ServiceError(
        409,
        "Akun SUPER ADMIN aktif terakhir tidak dapat dinonaktifkan atau diubah rolenya."
      );
    }
  }

  if (isDemoting) {
    const totalSuperAdmins = await tx.user.count({
      where: {
        role: { name: ROLES.SUPER_ADMIN },
      },
    });

    if (totalSuperAdmins <= 1) {
      throw new ServiceError(
        409,
        "Akun SUPER ADMIN terakhir di sistem tidak dapat diubah rolenya."
      );
    }
  }
}

export async function listUsers({ search = "", roleId = "all", status = "all", page = 1, limit = 10 }) {
  const where = {};

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      { phone: { contains: search, mode: "insensitive" } },
    ];
  }

  if (roleId && roleId !== "all") {
    where.roleId = roleId;
  }

  if (status === "active") {
    where.isActive = true;
  } else if (status === "inactive") {
    where.isActive = false;
  }

  const skip = (page - 1) * limit;

  const [users, filteredTotal, totalAll, activeAll, inactiveAll] =
    await prisma.$transaction([
      prisma.user.findMany({
        where,
        select: USER_SAFE_SELECT,
        orderBy: [{ createdAt: "desc" }],
        skip,
        take: limit,
      }),
      prisma.user.count({ where }),
      prisma.user.count(),
      prisma.user.count({ where: { isActive: true } }),
      prisma.user.count({ where: { isActive: false } }),
    ]);

  const totalPages = Math.max(1, Math.ceil(filteredTotal / limit));

  return {
    items: users.map(serializeUser),
    pagination: {
      page,
      limit,
      total: filteredTotal,
      totalPages,
    },
    summary: {
      total: totalAll,
      active: activeAll,
      inactive: inactiveAll,
    },
  };
}

export async function getUserDetailById(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      ...USER_SAFE_SELECT,
      role: {
        select: {
          id: true,
          name: true,
          description: true,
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
      },
      _count: {
        select: {
          createdTickets: true,
          assignments: true,
          auditLogs: true,
        },
      },
      additionalRoles: {
        select: {
          role: {
            select: {
              id: true,
              name: true,
              description: true,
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
          },
        },
      },
    },
  });

  if (!user) {
    return null;
  }

  const auditLogs = await prisma.auditLog.findMany({
    where: {
      entity: "User",
      entityId: userId,
    },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: {
      id: true,
      action: true,
      oldData: true,
      newData: true,
      createdAt: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  });

  let permissions;
  if (user.role.name === ROLES.SUPER_ADMIN) {
    permissions = await prisma.permission.findMany({
      orderBy: { key: "asc" },
      select: { id: true, key: true, description: true },
    });
  } else {
    const permissionMap = new Map();
    for (const rp of user.role.permissions) {
      permissionMap.set(rp.permission.id, rp.permission);
    }
    for (const entry of user.additionalRoles || []) {
      for (const rp of entry.role.permissions || []) {
        permissionMap.set(rp.permission.id, rp.permission);
      }
    }
    permissions = [...permissionMap.values()].sort((a, b) =>
      a.key.localeCompare(b.key)
    );
  }

  return {
    ...serializeUser(user),
    permissions,
    stats: user._count,
    recentAuditLogs: auditLogs.map((log) => ({
      id: log.id,
      action: log.action,
      oldData: log.oldData,
      newData: log.newData,
      createdAt: log.createdAt.toISOString(),
      actor: log.user,
    })),
  };
}

export async function createUserWithAudit({ actor, data, meta }) {
  const passwordHash = await bcrypt.hash(data.password, 12);

  const created = await prisma.$transaction(async (tx) => {
    const role = await tx.role.findUnique({
      where: { id: data.roleId },
      select: ROLE_WITH_PERMISSIONS_SELECT,
    });

    if (!role) {
      throw new ServiceError(404, "Role yang dipilih tidak ditemukan.");
    }

    ensurePrimaryRoleAllowed(role);
    ensureCanManageTargetRole(actor, role);
    const additionalRoles = await resolveAdditionalRoles({
      tx,
      actor,
      primaryRole: role,
      additionalRoleIds: data.additionalRoleIds,
    });

    const existingEmail = await tx.user.findFirst({
      where: {
        email: { equals: data.email, mode: "insensitive" },
      },
      select: { id: true },
    });

    if (existingEmail) {
      throw new ServiceError(
        409,
        "Email tersebut sudah terdaftar pada pengguna lain."
      );
    }

    const user = await tx.user.create({
      data: {
        name: data.name,
        email: data.email,
        phone: data.phone,
        password: passwordHash,
        isActive: data.isActive,
        roleId: role.id,
        ...(additionalRoles.length > 0
          ? {
              additionalRoles: {
                create: additionalRoles.map((additionalRole) => ({
                  roleId: additionalRole.id,
                })),
              },
            }
          : {}),
      },
      select: USER_SAFE_SELECT,
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "USER_CREATED",
      entity: "User",
      entityId: user.id,
      newData: {
        name: user.name,
        email: user.email,
        phone: user.phone,
        roleName: user.role.name,
        additionalRoles: additionalRoleSummary(additionalRoles),
        isActive: user.isActive,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return user;
  });

  return serializeUser(created);
}

export async function updateUserWithAudit({ actor, userId, data, meta }) {
  const pendingPushes = [];
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({
      where: { id: userId },
      select: {
        ...USER_SAFE_SELECT,
        role: {
          select: ROLE_WITH_PERMISSIONS_SELECT,
        },
      },
    });

    if (!existing) {
      throw new ServiceError(404, "Pengguna tidak ditemukan.");
    }

    ensureCanManageTargetRole(actor, existing.role);
    const existingAdditionalRoles = (existing.additionalRoles || [])
      .map((entry) => entry.role)
      .filter(Boolean);

    const emailChanged =
      String(data.email || "").trim().toLowerCase() !==
      String(existing.email || "").trim().toLowerCase();
    if (emailChanged && actor.roleName !== ROLES.SUPER_ADMIN) {
      throw new ServiceError(
        403,
        "Hanya SUPER ADMIN yang dapat mengubah email pengguna."
      );
    }

    const targetRole = await tx.role.findUnique({
      where: { id: data.roleId },
      select: ROLE_WITH_PERMISSIONS_SELECT,
    });

    if (!targetRole) {
      throw new ServiceError(404, "Role yang dipilih tidak ditemukan.");
    }

    ensurePrimaryRoleAllowed(targetRole);

    if (
      actor.roleName !== ROLES.SUPER_ADMIN &&
      existing.id === actor.id &&
      targetRole.id !== existing.roleId
    ) {
      throw new ServiceError(
        403,
        "Anda tidak berhak mengubah role akun Anda sendiri."
      );
    }

    ensureCanManageTargetRole(actor, targetRole);
    const additionalRoles = await resolveAdditionalRoles({
      tx,
      actor,
      primaryRole: targetRole,
      additionalRoleIds: data.additionalRoleIds,
      currentRoles: existingAdditionalRoles,
    });
    await ensureNotLastSuperAdminChange(
      tx,
      existing,
      existing.isActive,
      targetRole.name
    );

    const duplicateEmail = await tx.user.findFirst({
      where: {
        id: { not: userId },
        email: { equals: data.email, mode: "insensitive" },
      },
      select: { id: true },
    });

    if (duplicateEmail) {
      throw new ServiceError(
        409,
        "Email tersebut sudah digunakan oleh pengguna lain."
      );
    }

    await tx.user.update({
      where: { id: userId },
      data: {
        name: data.name,
        email: data.email,
        phone: data.phone,
        roleId: targetRole.id,
      },
    });

    await tx.userAdditionalRole.deleteMany({ where: { userId } });
    if (additionalRoles.length > 0) {
      await tx.userAdditionalRole.createMany({
        data: additionalRoles.map((additionalRole) => ({
          userId,
          roleId: additionalRole.id,
        })),
        skipDuplicates: true,
      });
    }

    const user = await tx.user.findUnique({
      where: { id: userId },
      select: USER_SAFE_SELECT,
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "USER_UPDATED",
      entity: "User",
      entityId: user.id,
      oldData: {
        name: existing.name,
        email: existing.email,
        phone: existing.phone,
        roleId: existing.roleId,
        roleName: existing.role.name,
        additionalRoles: additionalRoleSummary(existingAdditionalRoles),
      },
      newData: {
        name: user.name,
        email: user.email,
        phone: user.phone,
        roleId: user.roleId,
        roleName: user.role.name,
        additionalRoles: additionalRoleSummary(additionalRoles),
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const prevAdditional = additionalRolesSignature(existingAdditionalRoles);
    const nextAdditional = additionalRolesSignature(additionalRoles);
    if (
      existing.roleId !== targetRole.id ||
      prevAdditional !== nextAdditional
    ) {
      const superAdminIds = (
        await getActiveUserIdsByRole(tx, ROLES.SUPER_ADMIN)
      ).filter((id) => id !== actor.id);
      if (superAdminIds.length > 0) {
        await notifyUsers(tx, superAdminIds, {
          title: "Perubahan Role Pengguna",
          message: `Role akun ${user.name} diubah oleh ${actor.name || "Admin"} dari ${existing.role.name} menjadi ${user.role.name}.`,
          url: `/dashboard/users`,
          tag: `security-user-role-${user.id}-${user.role.name}-${Date.now()}`,
          sendPush: true,
          deduplicateByMessage: true,
          pushQueue: pendingPushes,
        });
      }
    }

    return user;
  });

  dispatchQueuedPushes(pendingPushes);
  return serializeUser(updated);
}

export async function updateUserStatusWithAudit({
  actor,
  userId,
  isActive,
  meta,
}) {
  const pendingPushes = [];
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({
      where: { id: userId },
      select: {
        ...USER_SAFE_SELECT,
        role: {
          select: ROLE_WITH_PERMISSIONS_SELECT,
        },
      },
    });

    if (!existing) {
      throw new ServiceError(404, "Pengguna tidak ditemukan.");
    }

    ensureCanManageTargetRole(actor, existing.role);

    if (!isActive && existing.id === actor.id) {
      throw new ServiceError(
        400,
        "Anda tidak dapat menonaktifkan akun Anda sendiri."
      );
    }

    await ensureNotLastSuperAdminChange(
      tx,
      existing,
      isActive,
      existing.role.name
    );

    if (existing.isActive === isActive) {
      return existing;
    }

    const user = await tx.user.update({
      where: { id: userId },
      data: { isActive },
      select: USER_SAFE_SELECT,
    });

    if (!isActive) {
      await tx.pushSubscription.deleteMany({ where: { userId } });
    }

    await recordAuditLog(tx, {
      userId: actor.id,
      action: isActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
      entity: "User",
      entityId: user.id,
      oldData: { isActive: existing.isActive },
      newData: { isActive: user.isActive },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const superAdminIds = (
      await getActiveUserIdsByRole(tx, ROLES.SUPER_ADMIN)
    ).filter((id) => id !== actor.id);
    if (superAdminIds.length > 0) {
      const title = isActive
        ? "Akun Pengguna Diaktifkan"
        : "Akun Pengguna Dinonaktifkan";
      await notifyUsers(tx, superAdminIds, {
        title,
        message: `Akun ${user.name} telah ${isActive ? "diaktifkan kembali" : "dinonaktifkan"} oleh ${actor.name || "Admin"}.`,
        url: `/dashboard/users`,
        tag: `security-user-status-${user.id}-${isActive ? "active" : "inactive"}-${Date.now()}`,
        sendPush: true,
        deduplicateByMessage: true,
        pushQueue: pendingPushes,
      });
    }

    return user;
  });

  dispatchQueuedPushes(pendingPushes);
  return serializeUser(updated);
}

export async function deleteUserWithAudit({ actor, userId, meta }) {
  let avatarPath = null;

  try {
    avatarPath = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { id: userId },
        select: {
          ...USER_SAFE_SELECT,
          avatarPath: true,
          role: {
            select: ROLE_WITH_PERMISSIONS_SELECT,
          },
        },
      });

      if (!existing) {
        throw new ServiceError(404, "Pengguna tidak ditemukan.");
      }

      ensureCanManageTargetRole(actor, existing.role);

      if (existing.id === actor.id) {
        throw new ServiceError(
          400,
          "Anda tidak dapat menghapus akun Anda sendiri."
        );
      }

      if (existing.role.name === ROLES.SUPER_ADMIN) {
        const totalSuperAdmins = await tx.user.count({
          where: { role: { name: ROLES.SUPER_ADMIN } },
        });
        if (totalSuperAdmins <= 1) {
          throw new ServiceError(
            409,
            "Akun SUPER ADMIN terakhir di sistem tidak dapat dihapus."
          );
        }
      }

      await tx.user.delete({ where: { id: userId } });

      await recordAuditLog(tx, {
        userId: actor.id,
        action: "USER_DELETED",
        entity: "User",
        entityId: existing.id,
        oldData: {
          name: existing.name,
          email: existing.email,
          phone: existing.phone,
          roleId: existing.roleId,
          roleName: existing.role.name,
          isActive: existing.isActive,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return existing.avatarPath || null;
    });
  } catch (err) {
    const errorMessage = String(err?.message || "");
    const isForeignKeyError =
      err?.code === "P2003" ||
      /foreign key constraint|violates restrict/i.test(errorMessage);
    if (isForeignKeyError) {
      throw new ServiceError(
        409,
        "Pengguna tidak dapat dihapus karena masih memiliki data terkait (tiket, penugasan, atau riwayat lain). Nonaktifkan akun sebagai gantinya."
      );
    }
    throw err;
  }

  if (avatarPath) {
    await unlink(resolveAvatarAbsolutePath(avatarPath)).catch(() => {});
  }

  return { id: userId };
}

export async function resetUserPasswordWithAudit({
  actor,
  userId,
  password,
  meta,
}) {
  const passwordHash = await bcrypt.hash(password, 12);

  await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: {
          select: ROLE_WITH_PERMISSIONS_SELECT,
        },
      },
    });

    if (!existing) {
      throw new ServiceError(404, "Pengguna tidak ditemukan.");
    }

    ensureCanManageTargetRole(actor, existing.role);

    await tx.user.update({
      where: { id: userId },
      data: { password: passwordHash },
    });

    await recordAuditLog(tx, {
      userId: actor.id,
      action: "USER_PASSWORD_RESET",
      entity: "User",
      entityId: existing.id,
      newData: {
        email: existing.email,
        resetBy: actor.email,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  });
}

export async function changeOwnPasswordWithAudit({
  actorId,
  currentPassword,
  newPassword,
  meta,
}) {
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: actorId },
      select: {
        id: true,
        email: true,
        password: true,
        isActive: true,
      },
    });

    if (!user || !user.isActive) {
      throw new ServiceError(404, "Akun pengguna tidak ditemukan atau nonaktif.");
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      throw new ServiceError(400, "Password saat ini tidak sesuai.");
    }

    const nextHash = await bcrypt.hash(newPassword, 12);

    await tx.user.update({
      where: { id: actorId },
      data: { password: nextHash },
    });

    await recordAuditLog(tx, {
      userId: actorId,
      action: "USER_SELF_PASSWORD_CHANGED",
      entity: "User",
      entityId: actorId,
      newData: {
        email: user.email,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  });
}

export async function updateOwnProfileWithAudit({ actorId, data, meta }) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({
      where: { id: actorId },
      select: {
        ...USER_SAFE_SELECT,
        role: {
          select: { id: true, name: true },
        },
      },
    });

    if (!existing || !existing.isActive) {
      throw new ServiceError(404, "Akun pengguna tidak ditemukan atau nonaktif.");
    }

    // Email tidak pernah diubah dari profil sendiri; hanya profil name/phone.
    const user = await tx.user.update({
      where: { id: actorId },
      data: {
        name: data.name,
        phone: data.phone,
      },
      select: USER_SAFE_SELECT,
    });

    await recordAuditLog(tx, {
      userId: actorId,
      action: "USER_PROFILE_UPDATED",
      entity: "User",
      entityId: actorId,
      oldData: {
        name: existing.name,
        phone: existing.phone,
      },
      newData: {
        name: user.name,
        phone: user.phone,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return user;
  });

  return serializeUser(updated);
}

export const MAX_AVATAR_SIZE = 2 * 1024 * 1024;

const AVATAR_MIME_EXTENSIONS = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const AVATAR_STORAGE_ROOT = path.join(process.cwd(), "storage");

function resolveAvatarAbsolutePath(storagePath) {
  const absolute = path.join(AVATAR_STORAGE_ROOT, storagePath);
  if (!absolute.startsWith(AVATAR_STORAGE_ROOT)) {
    throw new ServiceError(400, "Path penyimpanan foto profil tidak valid.");
  }
  return absolute;
}

async function saveAvatarForUser({ targetUserId, auditUserId, file, meta }) {
  const mimeType = String(file?.mimeType || "").toLowerCase();
  const extension = AVATAR_MIME_EXTENSIONS[mimeType];

  if (!extension) {
    throw new ServiceError(
      400,
      "Format foto profil tidak didukung. Gunakan JPG, PNG, atau WebP."
    );
  }

  const buffer = file?.buffer;
  if (!buffer || buffer.length === 0) {
    throw new ServiceError(400, "Foto profil tidak boleh kosong.");
  }
  if (buffer.length > MAX_AVATAR_SIZE) {
    throw new ServiceError(400, "Ukuran foto profil maksimal 2 MB.");
  }

  const existing = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, isActive: true, avatarPath: true },
  });

  if (!existing || !existing.isActive) {
    throw new ServiceError(404, "Akun pengguna tidak ditemukan atau nonaktif.");
  }

  const storagePath = path.join("avatars", `${targetUserId}${extension}`);
  const absolutePath = resolveAvatarAbsolutePath(storagePath);

  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, buffer);

  let updated;
  try {
    updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: targetUserId },
        data: { avatarPath: storagePath, avatarMimeType: mimeType },
        select: USER_SAFE_SELECT,
      });

      await recordAuditLog(tx, {
        userId: auditUserId,
        action: "USER_AVATAR_UPDATED",
        entity: "User",
        entityId: targetUserId,
        newData: {
          avatarMimeType: mimeType,
          fileSize: buffer.length,
        },
        ipAddress: meta?.ipAddress || null,
        userAgent: meta?.userAgent || null,
      });

      return user;
    });
  } catch (error) {
    await unlink(absolutePath).catch(() => {});
    throw error;
  }

  if (existing.avatarPath && existing.avatarPath !== storagePath) {
    await unlink(resolveAvatarAbsolutePath(existing.avatarPath)).catch(() => {});
  }

  return serializeUser(updated);
}

export async function saveOwnAvatar({ actorId, file, meta }) {
  return saveAvatarForUser({
    targetUserId: actorId,
    auditUserId: actorId,
    file,
    meta,
  });
}

async function assertCanManageUserAvatar(actor, targetUserId) {
  if (!actor?.permissions?.includes(PERMISSIONS.USERS_MANAGE)) {
    throw new ServiceError(403, "Anda tidak memiliki izin mengelola foto profil pengguna.");
  }

  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: {
      id: true,
      isActive: true,
      role: {
        select: {
          id: true,
          name: true,
          permissions: {
            select: { permission: { select: { key: true } } },
          },
        },
      },
    },
  });

  if (!target) {
    throw new ServiceError(404, "Pengguna tidak ditemukan.");
  }

  ensureCanManageTargetRole(actor, target.role);
  return target;
}

export async function saveUserAvatarByAdmin({ actor, targetUserId, file, meta }) {
  await assertCanManageUserAvatar(actor, targetUserId);
  return saveAvatarForUser({
    targetUserId,
    auditUserId: actor.id,
    file,
    meta,
  });
}

async function removeAvatarForUser({ targetUserId, auditUserId, meta }) {
  const existing = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, isActive: true, avatarPath: true, avatarMimeType: true },
  });

  if (!existing || !existing.isActive) {
    throw new ServiceError(404, "Akun pengguna tidak ditemukan atau nonaktif.");
  }

  if (!existing.avatarPath) {
    return null;
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: targetUserId },
      data: { avatarPath: null, avatarMimeType: null },
      select: USER_SAFE_SELECT,
    });

    await recordAuditLog(tx, {
      userId: auditUserId,
      action: "USER_AVATAR_REMOVED",
      entity: "User",
      entityId: targetUserId,
      oldData: {
        avatarMimeType: existing.avatarMimeType,
      },
      ipAddress: meta?.ipAddress || null,
      userAgent: meta?.userAgent || null,
    });

    return user;
  });

  await unlink(resolveAvatarAbsolutePath(existing.avatarPath)).catch(() => {});

  return serializeUser(updated);
}

export async function removeOwnAvatar({ actorId, meta }) {
  return removeAvatarForUser({
    targetUserId: actorId,
    auditUserId: actorId,
    meta,
  });
}

export async function removeUserAvatarByAdmin({ actor, targetUserId, meta }) {
  await assertCanManageUserAvatar(actor, targetUserId);
  return removeAvatarForUser({
    targetUserId,
    auditUserId: actor.id,
    meta,
  });
}

export async function getOwnAvatarFile({ userId }) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarPath: true, avatarMimeType: true },
  });

  if (!user?.avatarPath) {
    throw new ServiceError(404, "Foto profil tidak ditemukan.");
  }

  let buffer;
  try {
    buffer = await readFile(resolveAvatarAbsolutePath(user.avatarPath));
  } catch {
    throw new ServiceError(404, "File foto profil tidak ditemukan di server.");
  }

  return {
    buffer,
    mimeType: user.avatarMimeType || "image/jpeg",
  };
}

/** File foto profil milik pengguna tertentu (untuk endpoint avatar per pengguna). */
export async function getUserAvatarFile({ userId }) {
  return getOwnAvatarFile({ userId });
}
