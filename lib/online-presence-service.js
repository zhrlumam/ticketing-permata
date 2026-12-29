import { prisma } from "@/lib/prisma";
import {
  ONLINE_TIMEOUT_MS,
  sanitizeActivePath,
  sanitizePresenceClientId,
  serializeUserPresence,
} from "@/lib/online-presence";

const USER_PRESENCE_SELECT = {
  id: true,
  isOnline: true,
  lastLoginAt: true,
  lastSeenAt: true,
  activePath: true,
};

async function syncUserPresenceFromSessions(tx, userId, now = new Date()) {
  const cutoff = new Date(now.getTime() - ONLINE_TIMEOUT_MS);
  await tx.userPresenceSession.deleteMany({
    where: { userId, lastSeenAt: { lt: cutoff } },
  });
  const activeSessions = await tx.userPresenceSession.findMany({
    where: { userId, lastSeenAt: { gte: cutoff } },
    orderBy: [{ lastSeenAt: "desc" }, { updatedAt: "desc" }],
    select: { activePath: true, lastSeenAt: true },
  });

  if (activeSessions.length > 0) {
    return tx.user.update({
      where: { id: userId },
      data: {
        isOnline: true,
        lastSeenAt: activeSessions[0].lastSeenAt,
        activePath: activeSessions[0].activePath || null,
      },
      select: USER_PRESENCE_SELECT,
    });
  }

  return tx.user.update({
    where: { id: userId },
    data: {
      isOnline: false,
      activePath: null,
    },
    select: USER_PRESENCE_SELECT,
  });
}

export async function recordUserHeartbeat({
  userId,
  activePath = null,
  clientId = null,
}) {
  if (!userId) return null;
  const now = new Date();
  const safePath = sanitizeActivePath(activePath);
  const safeClientId = sanitizePresenceClientId(clientId);

  return prisma.$transaction(async (tx) => {
    if (safeClientId) {
      await tx.userPresenceSession.upsert({
        where: { userId_clientId: { userId, clientId: safeClientId } },
        update: { activePath: safePath, lastSeenAt: now },
        create: {
          userId,
          clientId: safeClientId,
          activePath: safePath,
          lastSeenAt: now,
        },
      });
      const cutoff = new Date(now.getTime() - ONLINE_TIMEOUT_MS);
      await tx.userPresenceSession.deleteMany({
        where: {
          userId,
          lastSeenAt: { lt: cutoff },
          clientId: { not: safeClientId },
        },
      });
    }

    return tx.user.update({
      where: { id: userId },
      data: {
        isOnline: true,
        lastSeenAt: now,
        activePath: safePath,
      },
      select: USER_PRESENCE_SELECT,
    });
  });
}

export async function markUserOffline({ userId, clientId = null }) {
  if (!userId) return null;
  const now = new Date();
  const safeClientId = sanitizePresenceClientId(clientId);

  return prisma.$transaction(async (tx) => {
    if (safeClientId) {
      await tx.userPresenceSession.deleteMany({
        where: { userId, clientId: safeClientId },
      });
    }
    // Bila masih ada perangkat/browser lain yang aktif, status pengguna tetap
    // ONLINE mengikuti sesi tersebut. Bila tidak ada, pengguna menjadi OFFLINE.
    return syncUserPresenceFromSessions(tx, userId, now);
  });
}

export async function markUserLogin({ userId }) {
  if (!userId) return null;
  const now = new Date();

  return prisma.user.update({
    where: { id: userId },
    data: {
      isOnline: true,
      lastLoginAt: now,
      lastSeenAt: now,
      activePath: "/dashboard",
    },
    select: USER_PRESENCE_SELECT,
  });
}

/**
 * Mengambil snapshot status online/offline seluruh pengguna aktif.
 * Tidak pernah mengembalikan password, email, token, atau session ID.
 */
export async function listOnlineUsersSnapshot({
  search = "",
  role = "",
  status = "",
} = {}) {
  const now = Date.now();
  const where = { isActive: true };

  const normalizedSearch = String(search || "").trim().toLowerCase();
  const normalizedRole = String(role || "").trim();
  const normalizedStatus = String(status || "").trim().toUpperCase();

  const rawUsers = await prisma.user.findMany({
    where,
    select: {
      id: true,
      name: true,
      isOnline: true,
      lastLoginAt: true,
      lastSeenAt: true,
      activePath: true,
      role: {
        select: { name: true },
      },
    },
    orderBy: [{ name: "asc" }],
  });

  const allSerialized = rawUsers.map((u) => serializeUserPresence(u, now));

  const rolesSet = new Set();
  let onlineCount = 0;
  let offlineCount = 0;

  for (const user of allSerialized) {
    if (user.roleName && user.roleName !== "-") {
      rolesSet.add(user.roleName);
    }
    if (user.isOnline) {
      onlineCount += 1;
    } else {
      offlineCount += 1;
    }
  }

  const filtered = allSerialized
    .filter((user) => {
      if (normalizedSearch && !user.name.toLowerCase().includes(normalizedSearch)) {
        return false;
      }
      if (normalizedRole && normalizedRole !== "ALL" && user.roleName !== normalizedRole) {
        return false;
      }
      if (normalizedStatus === "ONLINE" && !user.isOnline) {
        return false;
      }
      if (normalizedStatus === "OFFLINE" && user.isOnline) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      const aTime = a.lastSeenAt ? new Date(a.lastSeenAt).getTime() : 0;
      const bTime = b.lastSeenAt ? new Date(b.lastSeenAt).getTime() : 0;
      return bTime - aTime;
    });

  return {
    summary: {
      total: allSerialized.length,
      online: onlineCount,
      offline: offlineCount,
    },
    roles: [...rolesSet].sort((a, b) => a.localeCompare(b)),
    users: filtered,
    fetchedAt: new Date(now).toISOString(),
  };
}
