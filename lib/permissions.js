import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recordAccessDeniedAudit } from "@/lib/audit";
import {
  canAccessInventoryPath,
  isInventoryReadOnlyRole,
} from "@/lib/inventory-access";
import { PERMISSIONS } from "@/lib/rbac-constants";

async function recordAccessDenied(user, required) {
  await recordAccessDeniedAudit(prisma, { user, required });
}

/**
 * Mengambil data user terautentikasi dari server dan memverifikasi
 * status isActive serta daftar permission terbaru dari database.
 * Password tidak pernah di-select atau dikembalikan.
 */
export async function getAuthenticatedUser() {
  const session = await auth();
  const userId = session?.user?.id;

  if (!userId) {
    return null;
  }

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
    },
  });

  if (!user || !user.isActive) {
    return null;
  }

  const permissions = user.role.permissions.map((rp) => rp.permission.key);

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
    roleName: user.role.name,
    permissions,
  };
}

export function hasPermission(user, permissionKey) {
  if (!user || !Array.isArray(user.permissions)) {
    return false;
  }
  return user.permissions.includes(permissionKey);
}

export function hasAnyPermission(user, permissionKeys) {
  if (!user || !Array.isArray(user.permissions)) {
    return false;
  }
  return permissionKeys.some((key) => user.permissions.includes(key));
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
  const { user, error } = await authorizeApi();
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
  const { user, error } = await authorizeApi();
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
export async function requirePermission(required) {
  const user = await requireAuth();
  const allowed = Array.isArray(required)
    ? hasAnyPermission(user, required)
    : hasPermission(user, required);

  if (!allowed) {
    await recordAccessDenied(user, required);
    redirect("/unauthorized");
  }

  return user;
}

/**
 * Helper halaman modul material/inventory: wajib inventory.view dan
 * mengikuti pembatasan menu per role (TEKNISI hanya Data Material & Gudang).
 */
export async function requireInventorySection(pathname) {
  const user = await requirePermission(PERMISSIONS.INVENTORY_VIEW);
  if (!canAccessInventoryPath(user.roleName, pathname)) {
    await recordAccessDenied(user, `${PERMISSIONS.INVENTORY_VIEW}:${pathname}`);
    redirect("/unauthorized");
  }
  return user;
}

/**
 * Helper API baca modul material/inventory dengan pembatasan menu per role.
 */
export async function authorizeInventorySectionApi(pathname) {
  const { user, error } = await authorizeApi(PERMISSIONS.INVENTORY_VIEW);
  if (error) {
    return { user: null, error };
  }
  if (!canAccessInventoryPath(user.roleName, pathname)) {
    await recordAccessDenied(
      user,
      `${PERMISSIONS.INVENTORY_VIEW}:${pathname}`
    );
    return {
      user: null,
      error: NextResponse.json(
        {
          success: false,
          message: "Anda tidak memiliki akses ke menu material ini.",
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
 */
export async function authorizeInventoryWriteApi(required) {
  const { user, error } = await authorizeApi(required);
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
 */
export async function authorizeApi(required) {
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

  if (required) {
    const allowed = Array.isArray(required)
      ? hasAnyPermission(user, required)
      : hasPermission(user, required);

    if (!allowed) {
      await recordAccessDenied(user, required);
      return {
        user: null,
        error: NextResponse.json(
          {
            success: false,
            message: "Anda tidak memiliki izin untuk mengakses resource ini.",
          },
          { status: 403 }
        ),
      };
    }
  }

  return { user, error: null };
}
