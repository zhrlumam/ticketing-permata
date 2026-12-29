import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { setTicketPending } from "@/lib/ticket-pending-service";
import { uuidParamSchema } from "@/lib/validations/user";

export async function POST(request, context) {
  const { user: actor, error } = await authorizeApi([
    PERMISSIONS.TICKETS_VIEW,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED,
  ]);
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
    const ticket = await setTicketPending({
      actor,
      ticketId: parsedId.data,
      reason: body?.reason,
      pendingUntil: body?.pendingUntil,
      meta: getRequestMeta(request),
    });

    revalidatePath("/dashboard/tickets");
    revalidatePath(`/dashboard/tickets/${parsedId.data}`);

    return NextResponse.json({
      success: true,
      message: `Tiket ${ticket.ticketNumber} berhasil di-pending.`,
      data: ticket,
    });
  } catch (err) {
    return handleApiError(err, "Gagal men-pending tiket.");
  }
}
