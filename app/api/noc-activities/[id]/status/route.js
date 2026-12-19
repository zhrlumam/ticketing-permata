import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import { updateNocActivityStatusWithAudit } from "@/lib/noc-report-service";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { updateNocActivityStatusSchema } from "@/lib/validations/noc-report";
import { uuidParamSchema } from "@/lib/validations/user";

/** Ubah status kegiatan NOC langsung dari tabel, tanpa membuka form edit. */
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

  const parsed = updateNocActivityStatusSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const updated = await updateNocActivityStatusWithAudit({
      actor,
      activityId: parsedId.data,
      data: parsed.data,
      meta: getRequestMeta(request),
    });
    return NextResponse.json({
      success: true,
      message: "Status kegiatan NOC berhasil diperbarui.",
      data: updated,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui status kegiatan NOC.");
  }
}
