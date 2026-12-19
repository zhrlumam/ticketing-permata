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
  deleteServicePackageWithAudit,
  updateServicePackageWithAudit,
} from "@/lib/service-catalog";
import { updateServicePackageSchema } from "@/lib/validations/service";
import { uuidParamSchema } from "@/lib/validations/user";

export async function PATCH(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.SERVICES_MANAGE,
    "packages"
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

  const parsed = updateServicePackageSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const updated = await updateServicePackageWithAudit({
      actor,
      packageId: parsedId.data,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Paket internet berhasil diperbarui.",
      data: updated,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui paket internet.");
  }
}

export async function DELETE(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.SERVICES_MANAGE,
    "packages"
  );
  if (error) {
    return error;
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return validationErrorResponse(parsedId.error);
  }

  try {
    const deleted = await deleteServicePackageWithAudit({
      actor,
      packageId: parsedId.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: `Paket internet "${deleted.name}" berhasil dihapus.`,
      data: deleted,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus paket internet.");
  }
}
