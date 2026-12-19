import { ROLES } from "@/lib/rbac-constants";

export const TECHNICIAN_INVENTORY_PATHS = Object.freeze([
  "/dashboard/inventory",
  "/dashboard/inventory/locations",
  "/dashboard/inventory/mutations",
]);

function normalizePathname(pathname) {
  if (typeof pathname !== "string") return "";
  const [pathOnly] = pathname.split(/[?#]/);
  if (!pathOnly) return "";
  return pathOnly.length > 1 && pathOnly.endsWith("/")
    ? pathOnly.slice(0, -1)
    : pathOnly;
}

export function isInventoryReadOnlyRole(roleName) {
  return roleName === ROLES.TEKNISI;
}

/**
 * Aturan tampilan lama untuk role TEKNISI (dipertahankan untuk kompatibilitas).
 * Akses menu inventory dinamis mengikuti pengaturan menu per role.
 */
export function canAccessInventoryPath(roleName, pathname) {
  if (!isInventoryReadOnlyRole(roleName)) {
    return true;
  }
  return TECHNICIAN_INVENTORY_PATHS.includes(normalizePathname(pathname));
}

/**
 * Role TEKNISI bersifat read-only pada inventory, termasuk bila permission
 * tulis ditambahkan lewat pengaturan Role & Permission. Akses menu inventory
 * yang tampil/dapat dibuka diatur lewat pengaturan menu per role.
 */
export function canUseInventoryWritePermission(roleName, permissionGranted) {
  if (isInventoryReadOnlyRole(roleName)) {
    return false;
  }
  return Boolean(permissionGranted);
}
