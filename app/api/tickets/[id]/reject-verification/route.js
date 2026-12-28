import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { revalidatePath } from "next/cache";
import { revalidateReportPages } from "@/lib/report-revalidation";
import { rejectTicketVerification } from "@/lib/ticket-service";
import { rejectTicketVerificationSchema } from "@/lib/validations/ticket";
import { uuidParamSchema } from "@/lib/validations/user";

export async function POST(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.TICKETS_VERIFY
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

  const parsedBody = rejectTicketVerificationSchema.safeParse(body);
  if (!parsedBody.success) {
    return validationErrorResponse(parsedBody.error);
  }

  try {
    const ticket = await rejectTicketVerification({
      actor,
      ticketId: parsedId.data,
      reason: parsedBody.data.reason,
      meta: getRequestMeta(request),
    });
    revalidateReportPages();
    revalidatePath(`/dashboard/tickets/${parsedId.data}`);

    return NextResponse.json({
      success: true,
      message: "Verifikasi tiket ditolak dan dikembalikan ke status Verifikasi Ditolak.",
      data: ticket,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menolak verifikasi tiket.");
  }
}
