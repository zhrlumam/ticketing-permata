import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { getTicketHandoverOptions } from "@/lib/ticket-service";

export async function GET(request) {
  const { user, error } = await authorizeApi([
    PERMISSIONS.TICKETS_TAKE,
    PERMISSIONS.TICKETS_UPDATE,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED,
  ]);
  if (error) {
    return error;
  }

  const search = (request.nextUrl.searchParams.get("search") || "")
    .trim()
    .slice(0, 100);

  try {
    const data = await getTicketHandoverOptions({
      search,
      actorRoleName: user.roleName,
    });
    return NextResponse.json({
      success: true,
      data,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat daftar petugas.");
  }
}
