import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recordAccessDeniedAudit } from "@/lib/audit";
import { isInventoryReadOnlyRole } from "@/lib/inventory-access";
import { ensureMenuPermissions } from "@/lib/menu-permissions";
import {
  getMenuKeyForPath,
  getMenuKeysForPermissions,
  hasMenuAccess,
} from "@/lib/menu-access";
import { PERMISSIONS, ROLES } from "@/lib/rbac-constants";

async function recordAccessDenied(user, required) {
  await recordAccessDeniedAudit(prisma, { user, required });
}

/**
 * Mengambil data user terautentikasi dari server dan memverifikasi
 * status isActive serta daftar permission terbaru dari database.
 * Password tidak pernah di-select atau dikembalikan.
 */
export async function getAuthenticatedUser() {
  // auth() memicu inisialisasi CSRF Auth.js yang memakai crypto.getRandomValues().
  // Dengan cacheComponents, panggilan ini harus berjalan setelah request time
  // (await io()) agar tidak dianggap unstable saat prerender/prefetch.
  await io();

  const session = await auth();
  const userId = session?.user?.id;

  if (!userId) {
    return null;
  }

  await ensureMenuPermissions();

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      avatarPath: true,
      avatarMimeType: true,
      isActive: true,
      roleId: true,
      updatedAt: true,
      role: {
        select: {
          id: true,
          name: true,
          permissions: {
            select: {
              permission: {
                select: {
                  key: true,
                },
              },
            },
          },
        },
      },
      additionalRoles: {
        select: {
          role: {
            select: {
              id: true,
              name: true,
              permissions: {
                select: {
                  permission: {
                    select: {
                      key: true,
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

  if (!user || !user.isActive) {
    return null;
  }

  const roleName = user.role.name;
  const additionalRoles = (user.additionalRoles || [])
    .map((entry) => entry.role)
    .filter(Boolean);
  let permissions;

  if (roleName === ROLES.SUPER_ADMIN) {
    const allPermissions = await prisma.permission.findMany({
      select: { key: true },
    });
    permissions = allPermissions.map((permission) => permission.key);
  } else {
    // Permission role tambahan (mis. SERPO) digabung dengan role utama.
    const permissionSet = new Set(
      user.role.permissions.map((rp) => rp.permission.key)
    );
    for (const additionalRole of additionalRoles) {
      for (const rp of additionalRole.permissions || []) {
        permissionSet.add(rp.permission.key);
      }
    }
    permissions = [...permissionSet];
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    avatarPath: user.avatarPath || null,
    avatarUrl: user.avatarPath
      ? `/api/me/avatar/file?v=${encodeURIComponent(user.updatedAt.toISOString())}`
      : null,
    isActive: user.isActive,
    roleId: user.roleId,
    roleName,
    additionalRoles: additionalRoles.map((role) => ({
      id: role.id,
      name: role.name,
    })),
    permissions,
  };
}

export function hasPermission(user, permissionKey) {
  if (!user || !permissionKey) {
    return false;
  }
  if (user.roleName === ROLES.SUPER_ADMIN) {
    return true;
  }
  if (!Array.isArray(user.permissions)) {
    return false;
  }
  return user.permissions.includes(permissionKey);
}

export function hasAnyPermission(user, permissionKeys) {
  if (!user || !Array.isArray(permissionKeys) || permissionKeys.length === 0) {
    return false;
  }
  if (user.roleName === ROLES.SUPER_ADMIN) {
    return true;
  }
  if (!Array.isArray(user.permissions)) {
    return false;
  }
  return permissionKeys.some((key) => user.permissions.includes(key));
}

/** Apakah user memiliki role tambahan tertentu (mis. ROLES.SERPO). */
export function hasAdditionalRole(user, roleName) {
  if (!user || !roleName || !Array.isArray(user.additionalRoles)) {
    return false;
  }
  return user.additionalRoles.some((entry) => {
    const name = typeof entry === "string" ? entry : entry?.name;
    return name === roleName;
  });
}

/**
 * Apakah pengguna adalah Teknisi dengan role tambahan SERPO.
 * Role utama tetap TEKNISI; SERPO tidak menggantikan role utama.
 * Izin membuat tiap jenis tiket diperiksa terpisah lewat
 * canTechnicianCreateTicketType.
 */
export function isSerpoTechnician(user) {
  return Boolean(
    user &&
      user.roleName === ROLES.TEKNISI &&
      hasAdditionalRole(user, ROLES.SERPO)
  );
}

/**
 * Teknisi ber-SERPO hanya dapat membuat tiket TERMINASI dan/atau INSTALASI
 * sesuai permission yang dimilikinya.
 */
export function canTechnicianCreateTicketType(user, ticketType) {
  if (!isSerpoTechnician(user)) return false;
  if (ticketType === "TERMINASI") {
    return hasPermission(user, PERMISSIONS.TICKETS_CREATE_TERMINATION);
  }
  if (ticketType === "INSTALASI") {
    return hasPermission(user, PERMISSIONS.TICKETS_CREATE_INSTALLATION);
  }
  return false;
}

export function getTechnicianCreatableTicketTypes(user) {
  return ["INSTALASI", "TERMINASI"].filter((ticketType) =>
    canTechnicianCreateTicketType(user, ticketType)
  );
}

/**
 * Izin koreksi tiket yang sudah DONE (tutup buku).
 * Default hanya dimiliki HELPDESK; SUPER ADMIN selalu memiliki semua izin.
 */
export function canCorrectClosedTicket(user) {
  return hasPermission(user, PERMISSIONS.TICKETS_UPDATE_DONE);
}

/**
 * Menentukan apakah menu untuk permission tertentu aktif untuk role user.
 * Bila menuKey diberikan, menu itulah yang diperiksa. Tanpa menuKey, hanya
 * permission yang dipetakan ke tepat satu menu yang otomatis diperiksa.
 */
export function canUseMenuForPermission(user, required, menuKey) {
  if (user?.roleName === "SUPER ADMIN") return true;

  const menuKeys = menuKey
    ? Array.isArray(menuKey)
      ? menuKey
      : [menuKey]
    : getMenuKeysForPermissions(required);

  if (menuKeys.length === 0) return true;
  return menuKeys.some((key) => hasMenuAccess(user, key));
}

/**
 * Sementara hanya SUPER ADMIN yang boleh membuka fitur tertentu
 * (mis. peta jaringan). Zaman/role lain menyusul lewat permission.
 */
export async function requireSuperAdminRole() {
  const user = await requireAuth();
  if (user.roleName !== "SUPER ADMIN") {
    await recordAccessDenied(user, "SUPER ADMIN");
    redirect("/unauthorized");
  }
  return user;
}

/** Varian API dari requireSuperAdminRole (peta jaringan sementara hanya SUPER ADMIN). */
export async function authorizeSuperAdminApi() {
  const { user, error } = await authorizeApi();
  if (error) return { user: null, error };
  if (user.roleName !== "SUPER ADMIN") {
    return {
      user: null,
      error: NextResponse.json(
        {
          success: false,
          message: "Halaman peta jaringan sementara hanya untuk SUPER ADMIN.",
        },
        { status: 403 }
      ),
    };
  }
  return { user, error: null };
}

/** API peta jaringan: lihat saja (SUPER ADMIN & KEPALA TEKNISI). */
export async function authorizeNetworkMapViewApi() {
  const { user, error } = await authorizeApi(null, "network-map");
  if (error) return { user: null, error };
  if (!hasPermission(user, PERMISSIONS.NETWORK_MAP_VIEW)) {
    await recordAccessDenied(user, PERMISSIONS.NETWORK_MAP_VIEW);
    return {
      user: null,
      error: NextResponse.json(
        { success: false, message: "Anda tidak memiliki izin untuk melihat peta jaringan." },
        { status: 403 }
      ),
    };
  }
  return { user, error: null };
}

/** API peta jaringan: kelola (upload/gambar/tambah titik/hapus) — SUPER ADMIN saja secara default. */
export async function authorizeNetworkMapManageApi() {
  const { user, error } = await authorizeApi(null, "network-map");
  if (error) return { user: null, error };
  if (!hasPermission(user, PERMISSIONS.NETWORK_MAP_MANAGE)) {
    await recordAccessDenied(user, PERMISSIONS.NETWORK_MAP_MANAGE);
    return {
      user: null,
      error: NextResponse.json(
        { success: false, message: "Anda tidak memiliki izin untuk mengelola peta jaringan." },
        { status: 403 }
      ),
    };
  }
  return { user, error: null };
}

/**
 * Helper otentikasi untuk Server Components / Halaman.
 */
export async function requireAuth() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

/**
 * Helper otorisasi untuk Server Components / Halaman.
 * Menerima satu key permission atau array permission (salah satu terpenuhi).
 */
export async function requirePermission(required, menuKey) {
  const user = await requireAuth();
  const allowed = Array.isArray(required)
    ? hasAnyPermission(user, required)
    : hasPermission(user, required);

  if (!allowed || !canUseMenuForPermission(user, required, menuKey)) {
    await recordAccessDenied(
      user,
      menuKey ? `${required}:${menuKey}` : required
    );
    redirect("/unauthorized");
  }

  return user;
}

/**
 * Helper halaman modul material/inventory: wajib inventory.view dan menu
 * inventory terkait path tersebut aktif untuk role user.
 */
export async function requireInventorySection(pathname) {
  const menuKey = getMenuKeyForPath(pathname);
  const user = await requirePermission(PERMISSIONS.INVENTORY_VIEW, menuKey);
  if (!menuKey) {
    await recordAccessDenied(user, `${PERMISSIONS.INVENTORY_VIEW}:${pathname}`);
    redirect("/unauthorized");
  }
  return user;
}

/**
 * Helper API baca modul material/inventory dengan pembatasan menu per role.
 */
export async function authorizeInventorySectionApi(pathname) {
  const menuKey = getMenuKeyForPath(pathname);
  const { user, error } = await authorizeApi(
    PERMISSIONS.INVENTORY_VIEW,
    menuKey
  );
  if (error) {
    return { user: null, error };
  }
  if (!menuKey) {
    await recordAccessDenied(
      user,
      `${PERMISSIONS.INVENTORY_VIEW}:${pathname}`
    );
    return {
      user: null,
      error: NextResponse.json(
        {
          success: false,
          message: "Menu material tidak dikenali.",
        },
        { status: 403 }
      ),
    };
  }
  return { user, error: null };
}

/**
 * Helper API tulis modul material/inventory. Role TEKNISI selalu ditolak
 * meskipun permission tulis diberikan, sesuai ketentuan read-only.
 * `menuKey` membatasi API ke menu inventory pemiliknya (mis. kategori).
 */
export async function authorizeInventoryWriteApi(required, menuKey) {
  const { user, error } = await authorizeApi(required, menuKey);
  if (error) {
    return { user: null, error };
  }
  if (isInventoryReadOnlyRole(user.roleName)) {
    await recordAccessDenied(user, required);
    return {
      user: null,
      error: NextResponse.json(
        {
          success: false,
          message:
            "Role TEKNISI hanya dapat melihat data material dan gudang stock (read-only).",
        },
        { status: 403 }
      ),
    };
  }
  return { user, error: null };
}

/**
 * Helper otentikasi dan otorisasi untuk API Route Handlers dan Server Actions.
 * `menuKey` memastikan menu terkait aktif untuk role user (fitur pengaturan
 * menu per role). Tanpa `menuKey`, menu diperiksa otomatis bila permission
 * yang diminta hanya dipakai satu menu.
 */
export async function authorizeApi(required, menuKey) {
  const user = await getAuthenticatedUser();

  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        {
          success: false,
          message: "Autentikasi diperlukan.",
        },
        { status: 401 }
      ),
    };
  }

  const featureAllowed = required
    ? Array.isArray(required)
      ? hasAnyPermission(user, required)
      : hasPermission(user, required)
    : true;

  const menuAllowed = canUseMenuForPermission(user, required, menuKey);

  if (!featureAllowed || !menuAllowed) {
    await recordAccessDenied(
      user,
      menuKey ? `${required}:${menuKey}` : required || menuKey
    );
    return {
      user: null,
      error: NextResponse.json(
        {
          success: false,
          message: !menuAllowed
            ? "Menu ini tidak diaktifkan untuk role Anda."
            : "Anda tidak memiliki izin untuk mengakses resource ini.",
        },
        { status: 403 }
      ),
    };
  }

  return { user, error: null };
}
