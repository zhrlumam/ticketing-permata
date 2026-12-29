import { NextResponse } from "next/server";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { getTicketInstallationActivityFile } from "@/lib/ticket-installation-activity-service";
import { uuidParamSchema } from "@/lib/validations/user";

export async function GET(_request, context) {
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
    const { buffer, mimeType, fileName } =
      await getTicketInstallationActivityFile({
        user: actor,
        ticketId: parsedId.data,
        activityId: parsedActivityId.data,
      });
    const safeFileName = String(fileName || "foto-aktivitas.jpg").replace(
      /["\r\n]/g,
      ""
    );

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": `inline; filename="${safeFileName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat foto aktivitas Instalasi.");
  }
}
