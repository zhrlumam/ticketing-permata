import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  createInventoryMutationWithAudit,
  listInventoryTransactions,
} from "@/lib/inventory-service";
import {
  authorizeInventorySectionApi,
  authorizeInventoryWriteApi,
} from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  createInventoryTransactionSchema,
  inventoryTransactionsQuerySchema,
} from "@/lib/validations/inventory";

export async function GET(request) {
  const { error } = await authorizeInventorySectionApi(
    "/dashboard/inventory/mutations"
  );
  if (error) {
    return error;
  }

  const sp = request.nextUrl.searchParams;
  const parsedQuery = inventoryTransactionsQuerySchema.safeParse({
    search: sp.get("search") ?? undefined,
    type: sp.get("type") ?? undefined,
    itemId: sp.get("itemId") ?? undefined,
    locationId: sp.get("locationId") ?? undefined,
    page: sp.get("page") ?? undefined,
    limit: sp.get("limit") ?? undefined,
  });

  if (!parsedQuery.success) {
    return validationErrorResponse(parsedQuery.error);
  }

  try {
    const result = await listInventoryTransactions(parsedQuery.data);
    return NextResponse.json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat riwayat mutasi stok.");
  }
}

export async function POST(request) {
  const { user: actor, error } = await authorizeInventoryWriteApi(
    PERMISSIONS.INVENTORY_MUTATE,
    "inventory-mutations"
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

  const parsed = createInventoryTransactionSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const created = await createInventoryMutationWithAudit({
      actor,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json(
      {
        success: true,
        message: "Mutasi stok berhasil dicatat.",
        data: created,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal mencatat mutasi stok.");
  }
}
