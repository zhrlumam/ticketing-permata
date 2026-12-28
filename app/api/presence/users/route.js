import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { listOnlineUsersSnapshot } from "@/lib/online-presence-service";
import { getAuthenticatedUser } from "@/lib/permissions";
import { ROLES } from "@/lib/rbac-constants";

export async function GET(request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { success: false, message: "Sesi tidak valid." },
      { status: 401 }
    );
  }

  if (user.roleName !== ROLES.SUPER_ADMIN) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Akses ditolak. Hanya Super Admin yang dapat melihat daftar pengguna online.",
      },
      { status: 403 }
    );
  }

  const search = request.nextUrl.searchParams.get("search") || "";
  const role = request.nextUrl.searchParams.get("role") || "";
  const status = request.nextUrl.searchParams.get("status") || "";

  try {
    const snapshot = await listOnlineUsersSnapshot({ search, role, status });
    return NextResponse.json({
      success: true,
      data: snapshot,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat daftar pengguna online.");
  }
}
