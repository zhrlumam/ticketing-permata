import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { deleteTicketInstallationActivity } from "@/lib/ticket-installation-activity-service";
import { uuidParamSchema } from "@/lib/validations/user";

export async function DELETE(request, context) {
  const { user: actor, error } = await authorizeApi([
    PERMISSIONS.TICKETS_VIEW,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED,
  ]);
  if (error) {
    return error;
  }

  const { id, activityId } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  const parsedActivityId = uuidParamSchema.safeParse(activityId);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }
  if (!parsedActivityId.success) {
    return validationErrorResponse(parsedActivityId.error);
  }

  try {
    const deleted = await deleteTicketInstallationActivity({
      actor,
      ticketId: parsedId.data,
      activityId: parsedActivityId.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Aktivitas Instalasi berhasil dihapus.",
      data: deleted,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus Aktivitas Instalasi.");
  }
}
