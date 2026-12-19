import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  deleteStockLocationWithAudit,
  updateStockLocationWithAudit,
} from "@/lib/inventory-service";
import { authorizeInventoryWriteApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { updateStockLocationSchema } from "@/lib/validations/inventory";
import { uuidParamSchema } from "@/lib/validations/user";

export async function PATCH(request, context) {
  const { user: actor, error } = await authorizeInventoryWriteApi(
    PERMISSIONS.INVENTORY_MANAGE,
    "inventory-locations"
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

  const parsed = updateStockLocationSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const updated = await updateStockLocationWithAudit({
      actor,
      locationId: parsedId.data,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Gudang stock berhasil diperbarui.",
      data: updated,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui gudang stock.");
  }
}

export async function DELETE(request, context) {
  const { user: actor, error } = await authorizeInventoryWriteApi(
    PERMISSIONS.INVENTORY_DELETE,
    "inventory-locations"
  );
  if (error) return error;

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) return validationErrorResponse(parsedId.error);

  try {
    const deleted = await deleteStockLocationWithAudit({
      actor,
      locationId: parsedId.data,
      meta: getRequestMeta(request),
    });
    return NextResponse.json({
      success: true,
      message: "Gudang stock berhasil dihapus.",
      data: deleted,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus gudang stock.");
  }
}
