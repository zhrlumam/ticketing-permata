import { sendNotification, setVapidDetails } from "web-push";
import { prisma } from "@/lib/prisma";
import { buildPushPayload } from "@/lib/push-notification";

let vapidConfigured = false;

export function getVapidPublicKey() {
  return (
    process.env.VAPID_PUBLIC_KEY ||
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
    ""
  ).trim();
}

function getVapidPrivateKey() {
  return (process.env.VAPID_PRIVATE_KEY || "").trim();
}

function getVapidSubject() {
  return (
    process.env.VAPID_SUBJECT || "mailto:admin@permataops.local"
  ).trim();
}

export function isWebPushConfigured() {
  return Boolean(getVapidPublicKey() && getVapidPrivateKey());
}

function ensureVapidConfigured() {
  if (!isWebPushConfigured()) return false;
  if (!vapidConfigured) {
    setVapidDetails(
      getVapidSubject(),
      getVapidPublicKey(),
      getVapidPrivateKey()
    );
    vapidConfigured = true;
  }
  return true;
}

export async function savePushSubscription({
  userId,
  endpoint,
  p256dh,
  auth,
  userAgent = null,
  deviceName = null,
}) {
  return prisma.pushSubscription.upsert({
    where: { endpoint },
    update: {
      userId,
      p256dh,
      auth,
      userAgent: userAgent ? String(userAgent).slice(0, 400) : null,
      deviceName,
    },
    create: {
      userId,
      endpoint,
      p256dh,
      auth,
      userAgent: userAgent ? String(userAgent).slice(0, 400) : null,
      deviceName,
    },
    select: {
      id: true,
      deviceName: true,
      createdAt: true,
    },
  });
}

export async function removePushSubscription({ userId, endpoint }) {
  return prisma.pushSubscription.deleteMany({
    where: {
      userId,
      endpoint,
    },
  });
}

export async function countUserPushSubscriptions(userId) {
  return prisma.pushSubscription.count({
    where: { userId },
  });
}

/**
 * Mengirim push notification ke daftar userId (otomatis deduplikasi).
 * Subscription yang sudah tidak valid/kedaluwarsa (HTTP 404/410) langsung dihapus.
 * Tidak pernah melempar error ke caller agar alur tiket utama tetap berjalan.
 */
export async function sendPushNotificationToUsers({
  userIds,
  title,
  body,
  url,
  tag,
}) {
  if (!ensureVapidConfigured()) {
    return { skipped: true, reason: "vapid_not_configured", sent: 0, failed: 0 };
  }

  const uniqueUserIds = [
    ...new Set((Array.isArray(userIds) ? userIds : []).filter(Boolean)),
  ];
  if (uniqueUserIds.length === 0) {
    return { skipped: true, reason: "no_recipients", sent: 0, failed: 0 };
  }

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId: { in: uniqueUserIds } },
    select: {
      id: true,
      endpoint: true,
      p256dh: true,
      auth: true,
    },
  });

  if (subscriptions.length === 0) {
    return { skipped: true, reason: "no_subscriptions", sent: 0, failed: 0 };
  }

  const payloadString = JSON.stringify(
    buildPushPayload({ title, body, url, tag })
  );

  let sent = 0;
  let failed = 0;
  const expiredIds = [];

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payloadString
        );
        sent += 1;
      } catch (err) {
        failed += 1;
        const statusCode = err?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
        } else {
          console.error(
            "Gagal mengirim Web Push:",
            statusCode || err?.message || err
          );
        }
      }
    })
  );

  if (expiredIds.length > 0) {
    await prisma.pushSubscription
      .deleteMany({ where: { id: { in: expiredIds } } })
      .catch(() => {});
  }

  return { skipped: false, sent, failed, removed: expiredIds.length };
}
