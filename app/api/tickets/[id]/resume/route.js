import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { resumeTicket } from "@/lib/ticket-pending-service";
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

  try {
    const ticket = await resumeTicket({
      actor,
      ticketId: parsedId.data,
      meta: getRequestMeta(request),
    });

    revalidatePath("/dashboard/tickets");
    revalidatePath(`/dashboard/tickets/${parsedId.data}`);

    return NextResponse.json({
      success: true,
      message: `Tiket ${ticket.ticketNumber} dilanjutkan.`,
      data: ticket,
    });
  } catch (err) {
    return handleApiError(err, "Gagal melanjutkan tiket pending.");
  }
}
