// Konstanta dan helper murni untuk status online pengguna (aman di client & server).

export const HEARTBEAT_INTERVAL_MS = 30_000;
export const ONLINE_TIMEOUT_MS = 90_000;
export const ONLINE_POLL_INTERVAL_MS = 30_000;

const PRESENCE_CLIENT_STORAGE_KEY = "permata-presence-client-id";

/**
 * ID stabil per browser/perangkat untuk membedakan sesi presence.
 * Semua tab pada browser yang sama berbagi ID; perangkat lain punya ID sendiri.
 */
export function getOrCreatePresenceClientId() {
  if (typeof window === "undefined") return null;
  try {
    const existing = window.localStorage.getItem(PRESENCE_CLIENT_STORAGE_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    window.localStorage.setItem(PRESENCE_CLIENT_STORAGE_KEY, generated);
    return generated;
  } catch {
    return null;
  }
}

export function sanitizePresenceClientId(input) {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 120) return null;
  if (!/^[A-Za-z0-9._:-]+$/.test(trimmed)) return null;
  return trimmed;
}

/**
 * Membersihkan path halaman aktif agar aman disimpan dan ditampilkan:
 * hanya path relatif yang diawali `/` tanpa query string/hash.
 */
export function sanitizeActivePath(input) {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  const [pathOnly] = trimmed.split(/[?#]/);
  if (!pathOnly) return null;
  return pathOnly.slice(0, 160);
}

/**
 * Pengguna dianggap ONLINE jika flag `isOnline` bernilai true DAN
 * `lastSeenAt` diterima maksimal 90 detik sebelum `now`.
 */
export function isUserOnline(user, now = Date.now()) {
  if (!user || user.isOnline !== true || !user.lastSeenAt) {
    return false;
  }
  const lastSeenMs =
    user.lastSeenAt instanceof Date
      ? user.lastSeenAt.getTime()
      : new Date(user.lastSeenAt).getTime();
  if (!Number.isFinite(lastSeenMs)) {
    return false;
  }
  const elapsed = now - lastSeenMs;
  return elapsed >= 0 && elapsed <= ONLINE_TIMEOUT_MS;
}

export function serializeUserPresence(user, now = Date.now()) {
  const online = isUserOnline(user, now);
  return {
    id: user.id,
    name: user.name,
    roleName: user.role?.name || user.roleName || "-",
    isOnline: online,
    status: online ? "ONLINE" : "OFFLINE",
    lastLoginAt: user.lastLoginAt
      ? new Date(user.lastLoginAt).toISOString()
      : null,
    lastSeenAt: user.lastSeenAt
      ? new Date(user.lastSeenAt).toISOString()
      : null,
    activePath: online ? sanitizeActivePath(user.activePath) : null,
  };
}
