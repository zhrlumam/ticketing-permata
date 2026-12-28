// Helper murni untuk validasi dan format payload Web Push (aman di client & server).

export function sanitizeNotificationUrl(input) {
  if (typeof input !== "string") return "/dashboard";
  const trimmed = input.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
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

  if (!endpoint || !endpoint.startsWith("https://")) {
    return {
      valid: false,
      message: "Endpoint push subscription tidak valid (wajib HTTPS).",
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
