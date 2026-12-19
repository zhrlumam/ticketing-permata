import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  createMaterialUnitWithAudit,
  listMaterialUnits,
} from "@/lib/inventory-service";
import {
  authorizeInventorySectionApi,
  authorizeInventoryWriteApi,
} from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { createMaterialUnitSchema } from "@/lib/validations/material-unit";

export async function GET(request) {
  const { error } = await authorizeInventorySectionApi(
    "/dashboard/inventory/units"
  );
  if (error) {
    return error;
  }

  const search = (request.nextUrl.searchParams.get("search") || "")
    .trim()
    .slice(0, 100);

  try {
    const units = await listMaterialUnits({ search });
    return NextResponse.json({
      success: true,
      data: units,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat satuan material.");
  }
}

export async function POST(request) {
  const { user: actor, error } = await authorizeInventoryWriteApi(
    PERMISSIONS.INVENTORY_MANAGE,
    "inventory-units"
  );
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

  const parsed = createMaterialUnitSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const created = await createMaterialUnitWithAudit({
      actor,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json(
      {
        success: true,
        message: "Satuan material berhasil ditambahkan.",
        data: created,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menambahkan satuan material.");
  }
}
