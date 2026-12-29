import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  deleteUserWithAudit,
  getUserDetailById,
  updateUserWithAudit,
} from "@/lib/user-service";
import { updateUserSchema, uuidParamSchema } from "@/lib/validations/user";

export async function GET(_request, context) {
  const { error } = await authorizeApi(PERMISSIONS.USERS_VIEW);
  if (error) {
    return error;
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  try {
    const detail = await getUserDetailById(parsedId.data);
    if (!detail) {
      return NextResponse.json(
        { success: false, message: "Pengguna tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: detail,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat detail pengguna.");
  }
}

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

  const parsedBody = updateUserSchema.safeParse(body);
  if (!parsedBody.success) {
    return validationErrorResponse(parsedBody.error);
  }

  try {
    const updated = await updateUserWithAudit({
      actor,
      userId: parsedId.data,
      data: parsedBody.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Data pengguna berhasil diperbarui.",
      data: updated,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui data pengguna.");
  }
}

export async function DELETE(request, context) {
  const { user: actor, error } = await authorizeApi(PERMISSIONS.USERS_MANAGE);
  if (error) {
    return error;
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  try {
    const deleted = await deleteUserWithAudit({
      actor,
      userId: parsedId.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Pengguna berhasil dihapus.",
      data: deleted,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus pengguna.");
  }
}
