import { NextResponse } from "next/server";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { getNocReportAttachmentFile } from "@/lib/noc-report-service";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { uuidParamSchema } from "@/lib/validations/user";

export async function GET(request, context) {
  const { user, error } = await authorizeApi(PERMISSIONS.NOC_REPORT_VIEW);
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
    const { buffer, mimeType, fileName } = await getNocReportAttachmentFile({
      user,
      reportId: parsedId.data,
      attachmentId: parsedAttachmentId.data,
    });

    const safeFileName = String(fileName || "gambar.jpg").replace(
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
    return handleApiError(err, "Gagal memuat gambar pekerjaan NOC.");
  }
}
