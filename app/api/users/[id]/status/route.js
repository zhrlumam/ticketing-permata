import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { updateUserStatusWithAudit } from "@/lib/user-service";
import {
  updateUserStatusSchema,
  uuidParamSchema,
} from "@/lib/validations/user";

export async function PATCH(request, context) {
  const { user: actor, error } = await authorizeApi(PERMISSIONS.USERS_MANAGE);
  if (error) {
    return error;
  }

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

  const parsedBody = updateUserStatusSchema.safeParse(body);
  if (!parsedBody.success) {
    return validationErrorResponse(parsedBody.error);
  }

  try {
    const updated = await updateUserStatusWithAudit({
      actor,
      userId: parsedId.data,
      isActive: parsedBody.data.isActive,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: updated.isActive
        ? "Akun pengguna berhasil diaktifkan."
        : "Akun pengguna berhasil dinonaktifkan.",
      data: updated,
    });
  } catch (err) {
    return handleApiError(err, "Gagal mengubah status akun pengguna.");
  }
}
