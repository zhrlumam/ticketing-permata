import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { resetUserPasswordWithAudit } from "@/lib/user-service";
import {
  resetUserPasswordSchema,
  uuidParamSchema,
} from "@/lib/validations/user";

export async function POST(request, context) {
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

  const parsedBody = resetUserPasswordSchema.safeParse(body);
  if (!parsedBody.success) {
    return validationErrorResponse(parsedBody.error);
  }

  try {
    await resetUserPasswordWithAudit({
      actor,
      userId: parsedId.data,
      password: parsedBody.data.password,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Password pengguna berhasil direset.",
    });
  } catch (err) {
    return handleApiError(err, "Gagal mereset password pengguna.");
  }
}
