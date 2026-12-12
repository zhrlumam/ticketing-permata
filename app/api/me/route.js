import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { updateOwnProfileWithAudit } from "@/lib/user-service";
import { updateOwnProfileSchema } from "@/lib/validations/user";

export async function GET() {
  const { user, error } = await authorizeApi();
  if (error) {
    return error;
  }

  return NextResponse.json({
    success: true,
    data: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      avatarUrl: user.avatarUrl || null,
      isActive: user.isActive,
      role: user.roleName,
      permissions: user.permissions,
    },
  });
}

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

  const parsedBody = updateOwnProfileSchema.safeParse(body);
  if (!parsedBody.success) {
    return validationErrorResponse(parsedBody.error);
  }

  try {
    const updated = await updateOwnProfileWithAudit({
      actorId: actor.id,
      data: parsedBody.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Profil Anda berhasil diperbarui.",
      data: updated,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui profil.");
  }
}
