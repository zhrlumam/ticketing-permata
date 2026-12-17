import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import { handleApiError, validationErrorResponse } from "@/lib/api-response";
import { deleteNetworkPointWithAudit } from "@/lib/network-point-service";
import { authorizeNetworkMapManageApi } from "@/lib/permissions";
import { uuidParamSchema } from "@/lib/validations/user";

export async function DELETE(request, context) {
  const { user: actor, error } = await authorizeNetworkMapManageApi();
  if (error) return error;

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  try {
    const deleted = await deleteNetworkPointWithAudit({
      actor,
      pointId: parsedId.data,
      meta: getRequestMeta(request),
    });
    return NextResponse.json({
      success: true,
      message: "Titik berhasil dihapus.",
      data: deleted,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus titik.");
  }
}
