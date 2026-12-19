import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  deleteMaterialUnitWithAudit,
  updateMaterialUnitWithAudit,
} from "@/lib/inventory-service";
import { authorizeInventoryWriteApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { updateMaterialUnitSchema } from "@/lib/validations/material-unit";
import { uuidParamSchema } from "@/lib/validations/user";

export async function PATCH(request, context) {
  const { user: actor, error } = await authorizeInventoryWriteApi(
    PERMISSIONS.INVENTORY_MANAGE,
    "inventory-units"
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

  const parsed = updateMaterialUnitSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const updated = await updateMaterialUnitWithAudit({
      actor,
      unitId: parsedId.data,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Satuan material berhasil diperbarui.",
      data: updated,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui satuan material.");
  }
}

export async function DELETE(request, context) {
  const { user: actor, error } = await authorizeInventoryWriteApi(
    PERMISSIONS.INVENTORY_DELETE,
    "inventory-units"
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
    const deleted = await deleteMaterialUnitWithAudit({
      actor,
      unitId: parsedId.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json({
      success: true,
      message: "Satuan material berhasil dihapus.",
      data: deleted,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus satuan material.");
  }
}
