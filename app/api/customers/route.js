import { NextResponse } from "next/server";
import { getRequestMeta } from "@/lib/audit";
import {
  handleApiError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  createCustomerWithAudit,
  listCustomers,
} from "@/lib/customer-service";
import { authorizeApi } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";
import {
  createCustomerSchema,
  customerListQuerySchema,
} from "@/lib/validations/customer";

export async function GET(request) {
  const { error } = await authorizeApi(PERMISSIONS.CUSTOMERS_VIEW);
  if (error) {
    return error;
  }

  const sp = request.nextUrl.searchParams;
  const parsedQuery = customerListQuerySchema.safeParse({
    search: sp.get("search") ?? undefined,
    page: sp.get("page") ?? undefined,
    limit: sp.get("limit") ?? undefined,
    sortBy: sp.get("sortBy") ?? undefined,
    sortOrder: sp.get("sortOrder") ?? undefined,
    packageStatus: sp.get("packageStatus") ?? undefined,
  });

  if (!parsedQuery.success) {
    return validationErrorResponse(parsedQuery.error);
  }

  try {
    const result = await listCustomers(parsedQuery.data);
    return NextResponse.json({
      success: true,
      data: result.items,
      pagination: result.pagination,
      summary: result.summary,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat data pelanggan.");
  }
}

export async function POST(request) {
  const { user: actor, error } = await authorizeApi(PERMISSIONS.CUSTOMERS_MANAGE);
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

  const parsed = createCustomerSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error);
  }

  try {
    const created = await createCustomerWithAudit({
      actor,
      data: parsed.data,
      meta: getRequestMeta(request),
    });

    return NextResponse.json(
      {
        success: true,
        message: "Pelanggan berhasil ditambahkan.",
        data: created,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err, "Gagal menambahkan data pelanggan.");
  }
}
