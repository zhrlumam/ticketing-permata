import { sendPushNotificationToUsers } from "@/lib/web-push-service";
import { ROLES } from "@/lib/rbac-constants";

/**
 * Ambil daftar ID pengguna aktif berdasarkan nama role utama.
 */
export async function getActiveUserIdsByRole(tx, roleName) {
  const users = await tx.user.findMany({
    where: { isActive: true, role: { name: roleName } },
    select: { id: true },
  });
  return users.map((user) => user.id);
}

/**
 * Ambil daftar ID pengguna aktif berdasarkan beberapa nama role utama.
 */
export async function getActiveUserIdsByRoles(tx, roleNames = []) {
  const uniqueRoles = [...new Set(roleNames)].filter(Boolean);
  if (uniqueRoles.length === 0) return [];
  const users = await tx.user.findMany({
    where: { isActive: true, role: { name: { in: uniqueRoles } } },
    select: { id: true },
  });
  return users.map((user) => user.id);
}

/**
 * Ambil daftar ID pengguna aktif yang memiliki salah satu permission key
 * (melalui role utama atau role tambahan) dan opsional selalu menyertakan SUPER ADMIN.
 */
export async function getActiveUserIdsByPermissions(
  tx,
  permissionKeys = [],
  { includeSuperAdmin = true } = {}
) {
  const uniqueKeys = [...new Set(permissionKeys)].filter(Boolean);
  const orConditions = [];

  if (includeSuperAdmin) {
    orConditions.push({ role: { name: ROLES.SUPER_ADMIN } });
  }
  if (uniqueKeys.length > 0) {
    orConditions.push({
      role: {
        permissions: {
          some: { permission: { key: { in: uniqueKeys } } },
        },
      },
    });
    orConditions.push({
      additionalRoles: {
        some: {
          role: {
            permissions: {
              some: { permission: { key: { in: uniqueKeys } } },
            },
          },
        },
      },
    });
  }

  if (orConditions.length === 0) return [];

  const users = await tx.user.findMany({
    where: {
      isActive: true,
      OR: orConditions,
    },
    select: { id: true },
  });
  return users.map((user) => user.id);
}

export function dispatchQueuedPushes(pushQueue = []) {
  if (!Array.isArray(pushQueue) || pushQueue.length === 0) return;
  for (const event of pushQueue.splice(0)) {
    sendPushNotificationToUsers(event).catch(() => {});
  }
}

/**
 * Simpan notifikasi topbar (dengan deduplikasi) dan opsional kirim Web Push PWA.
 * Bila `pushQueue` diberikan (mis. di dalam transaksi DB), event push diantrikan
 * dan baru dikirim setelah transaksi commit lewat `dispatchQueuedPushes`.
 * Kegagalan Web Push tidak pernah mengganggu penyimpanan notifikasi topbar.
 */
export async function notifyUsers(
  tx,
  userIds,
  {
    ticketId = null,
    title,
    message,
    url = null,
    tag = null,
    sendPush = true,
    deduplicateByMessage = false,
    deduplicateWindowMs = 5 * 60 * 1000,
    pushQueue = null,
  }
) {
  const uniqueIds = [...new Set(userIds)].filter(Boolean);
  if (uniqueIds.length === 0 || !title || !message) {
    return [];
  }

  const newRecipientIds = [];

  for (const userId of uniqueIds) {
    const where = {
      userId,
      ticketId: ticketId || null,
      title,
    };
    if (deduplicateByMessage) {
      where.message = message;
      // Deduplikasi hanya untuk rentang singkat (bukan permanen) agar event
      // keamanan yang benar-benar berulang tetap menghasilkan notifikasi baru.
      where.createdAt = {
        gte: new Date(Date.now() - Math.max(0, deduplicateWindowMs)),
      };
    }

    const existing = await tx.notification.findFirst({
      where,
      select: { id: true },
    });

    if (!existing) {
      await tx.notification.create({
        data: {
          userId,
          ticketId: ticketId || null,
          title,
          message,
        },
      });
      newRecipientIds.push(userId);
    }
  }

  if (sendPush && newRecipientIds.length > 0) {
    const resolvedUrl =
      url || (ticketId ? `/dashboard/tickets/${ticketId}` : "/dashboard");
    const resolvedTag = tag || (ticketId ? `ticket-${ticketId}-${title}` : title);
    const pushEvent = {
      userIds: newRecipientIds,
      title,
      body: message,
      url: resolvedUrl,
      tag: resolvedTag,
    };

    if (Array.isArray(pushQueue)) {
      pushQueue.push(pushEvent);
    } else {
      sendPushNotificationToUsers(pushEvent).catch(() => {});
    }
  }

  return newRecipientIds;
}

/**
 * Membangun ringkasan pendek yang aman untuk isi notifikasi.
 */
export function truncateNotificationText(value, maxLength = 140) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 3)}...`;
}
