import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { updateRolePermissionsWithAudit } from "@/lib/role-service";
import { updateRolePermissionsSchema } from "@/lib/validations/role";
import { uuidParamSchema } from "@/lib/validations/user";

export async function PUT(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.ROLES_MANAGE,
    "roles"
  );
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

  const parsedBody = updateRolePermissionsSchema.safeParse(body);
  if (!parsedBody.success) {
    return validationErrorResponse(parsedBody.error);
  }

  try {
    const updatedRole = await updateRolePermissionsWithAudit({
      actor,
      roleId: parsedId.data,
      permissionKeys: parsedBody.data.permissionKeys,
      meta: getRequestMeta(request),
    });

    // Perubahan role memengaruhi sidebar/akses semua pengguna role tersebut.
    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/roles");

    return NextResponse.json({
      success: true,
      message: `Permission untuk role ${updatedRole.name} berhasil disimpan.`,
      data: updatedRole,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui permission role.");
  }
}
