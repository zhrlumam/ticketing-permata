import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError, parseJsonBody, validationErrorResponse } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { revalidateReportPages } from "@/lib/report-revalidation";
import { cancelTicketWithAudit } from "@/lib/ticket-cancel-service";
import { uuidParamSchema } from "@/lib/validations/user";

export async function POST(request, context) {
  const { user: actor, error } = await authorizeApi(
    [PERMISSIONS.TICKETS_VERIFY, PERMISSIONS.TICKETS_UPDATE],
    "tickets"
  );
  if (error) {
    return error;
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  const { data: body, error: jsonError } = await parseJsonBody(request);
  if (jsonError) {
    return NextResponse.json(
      { success: false, message: jsonError },
      { status: 400 }
    );
  }

  try {
    const cancelled = await cancelTicketWithAudit({
      actor,
      ticketId: parsedId.data,
      reason: body?.reason,
      meta: getRequestMeta(request),
    });
    revalidateReportPages();
    revalidatePath(`/dashboard/tickets/${parsedId.data}`);

    return NextResponse.json({
      success: true,
      message: `Tiket ${cancelled.ticketNumber} berhasil dibatalkan.`,
      data: cancelled,
    });
  } catch (err) {
    return handleApiError(err, "Gagal membatalkan tiket.");
  }
}
