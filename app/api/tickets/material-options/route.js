import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { getTicketMaterialOptions } from "@/lib/ticket-service";

export async function GET(request) {
  const { error } = await authorizeApi(
    [
      PERMISSIONS.INVENTORY_USE_TICKET,
      PERMISSIONS.INVENTORY_VIEW,
    ],
    "tickets"
  );
  if (error) {
    return error;
  }

  const search = (request.nextUrl.searchParams.get("search") || "")
    .trim()
    .slice(0, 100);

  try {
    const data = await getTicketMaterialOptions({ search });
    return NextResponse.json({
      success: true,
      data,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat daftar material inventaris.");
  }
}
