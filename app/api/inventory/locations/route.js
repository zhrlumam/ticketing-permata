import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  createStockLocationWithAudit,
  listStockLocations,
} from "@/lib/inventory-service";
import {
  authorizeInventorySectionApi,
  authorizeInventoryWriteApi,
} from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { createStockLocationSchema } from "@/lib/validations/inventory";

export async function GET(request) {
  const { error } = await authorizeInventorySectionApi(
    "/dashboard/inventory/locations"
  );
  if (error) {
    return error;
  }

  const search = (request.nextUrl.searchParams.get("search") || "").trim().slice(0, 100);

  try {
    const locations = await listStockLocations({ search });
    return NextResponse.json({
      success: true,
      data: locations,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat gudang stock.");
  }
}

export async function POST(request) {
  const { user: actor, error } = await authorizeInventoryWriteApi(
    PERMISSIONS.INVENTORY_MANAGE,
    "inventory-locations"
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

  const parsed = createStockLocationSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const created = await createStockLocationWithAudit({
      actor,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json(
      {
        success: true,
        message: "Gudang stock berhasil ditambahkan.",
        data: created,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menambahkan gudang stock.");
  }
}
