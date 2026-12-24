import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { searchTicketCustomerOptions } from "@/lib/customer-service";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";

export async function GET(request) {
  const { error } = await authorizeApi([
    PERMISSIONS.TICKETS_CREATE,
    PERMISSIONS.TICKETS_CREATE_TERMINATION,
    PERMISSIONS.TICKETS_CREATE_INSTALLATION,
    PERMISSIONS.TICKETS_UPDATE,
  ]);
  if (error) {
    return error;
  }

  const search = (request.nextUrl.searchParams.get("search") || "").trim().slice(0, 100);
  const rawCustomerId = (request.nextUrl.searchParams.get("customerId") || "").trim();

  let customerId = "";
  if (rawCustomerId) {
    const parsed = z.uuid().safeParse(rawCustomerId);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }
    customerId = parsed.data;
  }

  try {
    const data = await searchTicketCustomerOptions({
      search,
      customerId,
      limit: 50,
    });
    return NextResponse.json({
      success: true,
      data,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat daftar pelanggan untuk tiket.");
  }
}
