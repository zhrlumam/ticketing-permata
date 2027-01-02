import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { getTicketSalesNameOptions } from "@/lib/ticket-service";

export async function GET() {
  const { error } = await authorizeApi(
    [
      PERMISSIONS.TICKETS_CREATE,
      PERMISSIONS.TICKETS_CREATE_INSTALLATION,
      PERMISSIONS.TICKETS_CREATE_TERMINATION,
      PERMISSIONS.TICKETS_UPDATE,
      PERMISSIONS.TICKETS_VIEW,
    ],
    "tickets"
  );
  if (error) {
    return error;
  }

  try {
    const data = await getTicketSalesNameOptions();
    return NextResponse.json({
      success: true,
      data,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat daftar nama sales.");
  }
}
