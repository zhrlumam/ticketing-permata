import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { changeOwnPasswordWithAudit } from "@/lib/user-service";
import { changeOwnPasswordSchema } from "@/lib/validations/user";

export async function PATCH(request) {
  const { user: actor, error } = await authorizeApi();
  if (error) {
    return error;
  }

  const { data: body, error: jsonError } = await parseJsonBody(request);
  if (jsonError) {
    return NextResponse.json(
      { success: false, message: jsonError },
      { status: 400 }
    );
  }

  const parsedBody = changeOwnPasswordSchema.safeParse(body);
  if (!parsedBody.success) {
    return validationErrorResponse(parsedBody.error);
  }

  try {
    await changeOwnPasswordWithAudit({
      actorId: actor.id,
      currentPassword: parsedBody.data.currentPassword,
      newPassword: parsedBody.data.newPassword,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Password Anda berhasil diperbarui.",
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui password.");
  }
}
