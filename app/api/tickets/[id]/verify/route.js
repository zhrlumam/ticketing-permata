import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { revalidateReportPages } from "@/lib/report-revalidation";
import { verifyTicket } from "@/lib/ticket-service";
import { verifyTicketSchema } from "@/lib/validations/ticket";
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

  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsedBody = verifyTicketSchema.safeParse(body ?? {});
  if (!parsedBody.success) {
    return validationErrorResponse(parsedBody.error);
  }

  try {
    const ticket = await verifyTicket({
      actor,
      ticketId: parsedId.data,
      note: parsedBody.data.note,
      meta: getRequestMeta(request),
    });
    revalidateReportPages();
    revalidatePath(`/dashboard/tickets/${parsedId.data}`);

    return NextResponse.json({
      success: true,
      message: "Tiket berhasil diverifikasi dan dinyatakan selesai.",
      data: ticket,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memverifikasi tiket.");
  }
}
