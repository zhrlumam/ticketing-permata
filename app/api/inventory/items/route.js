import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  createInventoryItemWithAudit,
  listInventoryItems,
} from "@/lib/inventory-service";
import {
  authorizeInventorySectionApi,
  authorizeInventoryWriteApi,
} from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import { revalidateReportPages } from "@/lib/report-revalidation";
import {
  createInventoryItemSchema,
  inventoryItemsQuerySchema,
} from "@/lib/validations/inventory";

export async function GET(request) {
  const { error } = await authorizeInventorySectionApi(
    "/dashboard/inventory"
  );
  if (error) {
    return error;
  }

  const sp = request.nextUrl.searchParams;
  const parsedQuery = inventoryItemsQuerySchema.safeParse({
    search: sp.get("search") ?? undefined,
    categoryId: sp.get("categoryId") ?? undefined,
    locationId: sp.get("locationId") ?? undefined,
    status: sp.get("status") ?? undefined,
    lowStock: sp.get("lowStock") ?? undefined,
    page: sp.get("page") ?? undefined,
    limit: sp.get("limit") ?? undefined,
  });

  if (!parsedQuery.success) {
    return validationErrorResponse(parsedQuery.error);
  }

  try {
    const result = await listInventoryItems(parsedQuery.data);
    return NextResponse.json({
      success: true,
      data: result.items,
      pagination: result.pagination,
      summary: result.summary,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat data material.");
  }
}

export async function POST(request) {
  const { user: actor, error } = await authorizeInventoryWriteApi(
    PERMISSIONS.INVENTORY_MANAGE,
    "inventory-data"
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

  const parsed = createInventoryItemSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const created = await createInventoryItemWithAudit({
      actor,
      data: parsed.data,
      meta: getRequestMeta(request),
    });
    revalidateReportPages();

    return NextResponse.json(
      {
        success: true,
        message: "Material berhasil ditambahkan.",
        data: created,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menambahkan material.");
  }
}
