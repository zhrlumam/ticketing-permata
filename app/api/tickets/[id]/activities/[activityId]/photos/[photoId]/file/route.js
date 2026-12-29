import { NextResponse } from "next/server";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { getTicketWorkActivityPhotoFile } from "@/lib/ticket-work-activity-service";
import { uuidParamSchema } from "@/lib/validations/user";

export async function GET(_request, context) {
  const { user, error } = await authorizeApi([
    PERMISSIONS.TICKETS_VIEW,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED,
  ]);
  if (error) {
    return error;
  }

  const { id, activityId, photoId } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }
  const parsedActivityId = uuidParamSchema.safeParse(activityId);
  if (!parsedActivityId.success) {
    return validationErrorResponse(parsedActivityId.error);
  }

  try {
    const file = await getTicketWorkActivityPhotoFile({
      user,
      ticketId: parsedId.data,
      activityId: parsedActivityId.data,
      photoId: String(photoId || ""),
    });

    return new NextResponse(file.buffer, {
      status: 200,
      headers: {
        "Content-Type": file.mimeType,
        "Content-Disposition": `inline; filename="${encodeURIComponent(file.fileName)}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat foto aktivitas pengerjaan.");
  }
}
