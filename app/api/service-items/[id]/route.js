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
  deleteServiceItemWithAudit,
  updateServiceItemWithAudit,
} from "@/lib/service-item-service";
import { updateServiceItemSchema } from "@/lib/validations/service-item";
import { uuidParamSchema } from "@/lib/validations/user";

export async function PATCH(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.SERVICES_MANAGE,
    "services"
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

  const parsed = updateServiceItemSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const updated = await updateServiceItemWithAudit({
      actor,
      serviceItemId: parsedId.data,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Layanan berhasil diperbarui.",
      data: updated,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui layanan.");
  }
}

export async function DELETE(request, context) {
  const { user: actor, error } = await authorizeApi(
    PERMISSIONS.SERVICES_MANAGE,
    "services"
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
    const deleted = await deleteServiceItemWithAudit({
      actor,
      serviceItemId: parsedId.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Layanan berhasil dihapus.",
      data: deleted,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus layanan.");
  }
}
