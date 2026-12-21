import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { deleteNocReportAttachment } from "@/lib/noc-report-service";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { uuidParamSchema } from "@/lib/validations/user";

export async function DELETE(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.NOC_REPORT_MANAGE
  );
  if (error) return error;

  const { id, attachmentId } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  const parsedAttachmentId = uuidParamSchema.safeParse(attachmentId);

  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }
  if (!parsedAttachmentId.success) {
    return validationErrorResponse(parsedAttachmentId.error);
  }

  try {
    const deleted = await deleteNocReportAttachment({
      actor,
      reportId: parsedId.data,
      attachmentId: parsedAttachmentId.data,
      meta: getRequestMeta(request),
    });
    return NextResponse.json({
      success: true,
      message: "Gambar berhasil dihapus.",
      data: deleted,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus gambar pekerjaan NOC.");
  }
}
