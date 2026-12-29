import { NextResponse } from "next/server";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { getTicketEvidenceFile } from "@/lib/ticket-evidence-service";
import { uuidParamSchema } from "@/lib/validations/user";

export async function GET(request, context) {
  const { user: actor, error } = await authorizeApi([
    PERMISSIONS.TICKETS_VIEW,
    PERMISSIONS.TICKETS_VIEW_ASSIGNED,
  ]);
  if (error) {
    return error;
  }

  const { id, evidenceId } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  const parsedEvidenceId = uuidParamSchema.safeParse(evidenceId);

  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }
  if (!parsedEvidenceId.success) {
    return validationErrorResponse(parsedEvidenceId.error);
  }

  try {
    const { buffer, mimeType, fileName } = await getTicketEvidenceFile({
      user: actor,
      ticketId: parsedId.data,
      evidenceId: parsedEvidenceId.data,
    });

    const safeFileName = String(fileName || "foto-bukti.jpg").replace(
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
    return handleApiError(err, "Gagal memuat foto bukti.");
  }
}
