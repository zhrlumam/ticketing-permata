// Helper murni untuk validasi dan format payload Web Push (aman di client & server).

const ALLOWED_PUSH_ENDPOINT_HOSTS = [
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
];

const ALLOWED_PUSH_ENDPOINT_SUFFIXES = [
  ".notify.windows.com",
  ".push.apple.com",
];

export function isAllowedPushEndpoint(endpoint) {
  if (typeof endpoint !== "string" || !endpoint.trim()) return false;
  let url;
  try {
    url = new URL(endpoint.trim());
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;

  const host = url.hostname.toLowerCase();
  if (ALLOWED_PUSH_ENDPOINT_HOSTS.includes(host)) return true;
  return ALLOWED_PUSH_ENDPOINT_SUFFIXES.some(
    (suffix) => host.endsWith(suffix) && host.length > suffix.length
  );
}

export function sanitizeNotificationUrl(input) {
  if (typeof input !== "string") return "/dashboard";
  const trimmed = input.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001f]/.test(trimmed)
  ) {
    return "/dashboard";
  }
  return trimmed.slice(0, 240);
}

export function validatePushSubscriptionPayload(body) {
  if (!body || typeof body !== "object") {
    return { valid: false, message: "Payload subscription tidak valid." };
  }
  const endpoint =
    typeof body.endpoint === "string" ? body.endpoint.trim() : "";
  const p256dh =
    typeof body.keys?.p256dh === "string" ? body.keys.p256dh.trim() : "";
  const auth = typeof body.keys?.auth === "string" ? body.keys.auth.trim() : "";

  if (!endpoint || !isAllowedPushEndpoint(endpoint)) {
    return {
      valid: false,
      message:
        "Endpoint push subscription tidak valid atau layanan push tidak didukung.",
    };
  }
  if (!p256dh || !auth) {
    return {
      valid: false,
      message: "Kunci enkripsi subscription (p256dh / auth) wajib ada.",
    };
  }

  return {
    valid: true,
    data: {
      endpoint: endpoint.slice(0, 2000),
      p256dh: p256dh.slice(0, 500),
      auth: auth.slice(0, 200),
      deviceName:
        typeof body.deviceName === "string"
          ? body.deviceName.trim().slice(0, 120) || null
          : null,
    },
  };
}

export function buildPushPayload({ title, body, url, tag }) {
  return {
    title: String(title || "PermataOps").slice(0, 120),
    body: String(body || "Ada pembaruan baru di PermataOps.").slice(0, 240),
    url: sanitizeNotificationUrl(url),
    tag: tag ? String(tag).slice(0, 120) : undefined,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
  };
}
