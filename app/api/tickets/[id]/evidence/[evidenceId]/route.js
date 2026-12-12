import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { deleteTicketEvidence } from "@/lib/ticket-evidence-service";
import { uuidParamSchema } from "@/lib/validations/user";

export async function DELETE(request, context) {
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
    const deleted = await deleteTicketEvidence({
      actor,
      ticketId: parsedId.data,
      evidenceId: parsedEvidenceId.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Foto bukti berhasil dihapus.",
      data: deleted,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus foto bukti.");
  }
}
