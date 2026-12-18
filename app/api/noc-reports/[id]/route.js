import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  deleteNocReportWithAudit,
  updateNocReportWithAudit,
} from "@/lib/noc-report-service";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { updateNocReportSchema } from "@/lib/validations/noc-report";
import { uuidParamSchema } from "@/lib/validations/user";

export async function PATCH(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.NOC_REPORT_MANAGE
  );
  if (error) return error;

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

  const parsed = updateNocReportSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const updated = await updateNocReportWithAudit({
      actor,
      reportId: parsedId.data,
      data: parsed.data,
      meta: getRequestMeta(request),
    });
    return NextResponse.json({
      success: true,
      message: "Catatan NOC berhasil diperbarui.",
      data: updated,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui catatan NOC.");
  }
}

export async function DELETE(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.NOC_REPORT_MANAGE
  );
  if (error) return error;

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  try {
    const deleted = await deleteNocReportWithAudit({
      actor,
      reportId: parsedId.data,
      meta: getRequestMeta(request),
    });
    return NextResponse.json({
      success: true,
      message: "Catatan NOC berhasil dihapus.",
      data: deleted,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus catatan NOC.");
  }
}
