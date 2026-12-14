import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { revalidateReportPages } from "@/lib/report-revalidation";
import { takeTicket } from "@/lib/ticket-service";
import { uuidParamSchema } from "@/lib/validations/user";

export async function POST(request, context) {
  const { user: actor, error } = await authorizeApi(PERMISSIONS.TICKETS_TAKE);
  if (error) {
    return error;
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  try {
    const ticket = await takeTicket({
      actor,
      ticketId: parsedId.data,
      meta: getRequestMeta(request),
    });
    revalidateReportPages();

    return NextResponse.json({
      success: true,
      message: "Tiket berhasil diambil.",
      data: ticket,
    });
  } catch (err) {
    return handleApiError(err, "Gagal mengambil tiket.");
  }
}
