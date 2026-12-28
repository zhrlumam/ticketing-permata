import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import { getAuthenticatedUser } from "@/lib/permissions";
import {
  deleteMaintenanceObjectWithAudit,
  updateMaintenanceObjectWithAudit,
} from "@/lib/maintenance-object-service";
import { ROLES } from "@/lib/rbac-constants";
import { updateMaintenanceObjectSchema } from "@/lib/validations/maintenance-object";

async function requireSuperAdminApi() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { success: false, message: "Sesi tidak valid. Silakan login kembali." },
        { status: 401 }
      ),
    };
  }
  if (user.roleName !== ROLES.SUPER_ADMIN) {
    return {
      user: null,
      error: NextResponse.json(
        {
          success: false,
          message: "Akses ditolak. Hanya Super Admin yang dapat mengelola objek pemeliharaan.",
        },
        { status: 403 }
      ),
    };
  }
  return { user, error: null };
}

export async function PATCH(request, context) {
  const { user: actor, error } = await requireSuperAdminApi();
  if (error) {
    return error;
  }

  const { id } = await context.params;
  const { data: body, error: jsonError } = await parseJsonBody(request);
  if (jsonError) {
    return NextResponse.json(
      { success: false, message: jsonError },
      { status: 400 }
    );
  }

  const parsed = updateMaintenanceObjectSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const updated = await updateMaintenanceObjectWithAudit({
      actor,
      objectId: id,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Objek pemeliharaan berhasil diperbarui.",
      data: updated,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui objek pemeliharaan.");
  }
}

export async function DELETE(request, context) {
  const { user: actor, error } = await requireSuperAdminApi();
  if (error) {
    return error;
  }

  const { id } = await context.params;

  try {
    await deleteMaintenanceObjectWithAudit({
      actor,
      objectId: id,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Objek pemeliharaan berhasil dihapus.",
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus objek pemeliharaan.");
  }
}
